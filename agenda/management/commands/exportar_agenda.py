from collections import defaultdict
from datetime import timedelta
from pathlib import Path
from shutil import copyfile
from tempfile import TemporaryDirectory
from types import SimpleNamespace
from urllib.parse import unquote, urlsplit

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.db.models import Prefetch, Q
from django.template.loader import render_to_string
from django.urls import reverse
from django.utils import timezone

from agenda.models import Competition, Entry, Fixture, Stage, Team
from agenda.views import competition_outlook, fixtures, this_monday, week_context


ASSETS_DIR = Path(__file__).resolve().parents[2] / "static" / "agenda"
OFFICIAL_DOMAINS = {
    "gisaski.eus", "www.gisaski.eus", "basketbasko.com", "www.basketbasko.com",
    "feb.es", "www.feb.es", "baloncestoenvivo.feb.es",
}


def official_link(url, *, rules=False):
    try:
        parsed = urlsplit(url)
    except ValueError:
        return ""
    if parsed.scheme != "https" or parsed.netloc.lower() not in OFFICIAL_DOMAINS:
        return ""
    if not rules and ".pdf" in unquote(parsed.path).casefold():
        return ""
    return url


def public_match(match):
    fields = (
        "pk", "stage", "round_label", "date", "time", "venue", "town", "home_name", "away_name",
        "home_team", "away_team", "home_score", "away_score", "has_score", "status",
    )
    return SimpleNamespace(
        **{field: getattr(match, field) for field in fields},
        get_status_display=match.get_status_display(),
        get_provider_display=match.get_provider_display(),
        source_url=official_link(match.source_url),
        statistics_url=official_link(match.statistics_url),
    )


def write_page(root, route, template, navigation, context):
    page = root / route.strip("/") / "index.html"
    page.parent.mkdir(parents=True, exist_ok=True)
    html = render_to_string(f"agenda/{template}.html", {
        **context, "public_export": True, "public_navigation": navigation,
    })
    page.write_text(html, encoding="utf-8")


def export_pages(output):
    season = settings.ACTIVE_SEASON
    entries = Entry.objects.filter(stage__competition__season=season).select_related("stage__competition")
    teams = list(Team.objects.filter(season=season).prefetch_related(Prefetch("entries", queryset=entries)))
    fixtures_in_season = fixtures().filter(Q(home_team__season=season) | Q(away_team__season=season))
    records = list(fixtures_in_season.defer("acta_url", "acta_issue", "notice"))
    if not records:
        raise CommandError(f"Carga los partidos de la temporada {season} antes de exportar.")

    weeks, team_matches = defaultdict(list), defaultdict(list)
    for record in records:
        match = public_match(record)
        weeks[this_monday(match.date)].append(match)
        for team in (match.home_team, match.away_team):
            if team is not None:
                team_matches[team.pk].append(match)
        write_page(output, reverse("agenda:fixture", args=[match.pk]), "fixture", "fixture", {
            "fixture": match, "week": this_monday(match.date),
        })

    today = timezone.localdate()
    current = this_monday(today)
    first_week = min(current, min(weeks))
    last_week = max(current, max(weeks))
    last_sync = max((record.synced_at for record in records if record.synced_at), default=None)
    next_week = timedelta(days=7)
    start = first_week
    while start <= last_week:
        context = week_context(start, current, weeks.get(start, []), teams, last_sync)
        if start == first_week:
            context["previous"] = None
        if start == last_week:
            context["next"] = None
        write_page(output, f"/semanas/{start.isoformat()}/", "weekend", "week", context)
        if start == current:
            write_page(output, reverse("agenda:weekend"), "weekend", "week", context)
        start += next_week

    write_page(output, reverse("agenda:teams"), "teams", "teams", {"teams": teams, "season": season})
    for team in teams:
        team_entries = team.entries.all()
        for entry in team_entries:
            entry.outlook = competition_outlook(entry)
        upcoming = [
            match for match in team_matches[team.pk] if match.date >= today and match.status != Fixture.Status.FINAL
        ]
        results = [match for match in reversed(team_matches[team.pk]) if match.status == Fixture.Status.FINAL]
        write_page(output, reverse("agenda:team", args=[team.code]), "team", "teams", {
            "team": team, "entries": team_entries, "upcoming": upcoming[:8], "results": results[:8],
        })

    stage_entries = Entry.objects.filter(team__season=season).select_related("team")
    stages = Stage.objects.prefetch_related(Prefetch("entries", queryset=stage_entries))
    competitions = Competition.objects.filter(season=season).prefetch_related(Prefetch("stages", queryset=stages))
    for competition in competitions:
        stage_cards = [
            {"stage": stage, "entries": stage.entries.all(), "source_url": official_link(stage.source_url)}
            for stage in competition.stages.all()
        ]
        write_page(output, reverse("agenda:competition", args=[competition.code]), "competition", "teams", {
            "competition": competition, "stages": stage_cards,
            "rules_url": official_link(competition.rules_url, rules=True),
        })

    public_assets = output / "static" / "agenda"
    public_assets.mkdir(parents=True)
    for filename in ("styles.css", "week_filters.js"):
        copyfile(ASSETS_DIR / filename, public_assets / filename)
    return len(records)


class Command(BaseCommand):
    help = "Genera las páginas estáticas de la agenda pública para Cloudflare."

    def add_arguments(self, parser):
        parser.add_argument("--salida", type=Path, default=settings.BASE_DIR / "dist")

    def handle(self, *args, **options):
        destination = options["salida"].resolve()
        if destination.exists():
            raise CommandError("Indica con --salida una carpeta nueva para generar la agenda completa.")
        destination.parent.mkdir(parents=True, exist_ok=True)
        with TemporaryDirectory(dir=destination.parent) as temp_dir:
            output = Path(temp_dir) / "agenda"
            total = export_pages(output)
            output.rename(destination)
        self.stdout.write(self.style.SUCCESS(f"Agenda publicada en disco con {total} partidos."))
