import json
import os
from pathlib import Path
from urllib.parse import urlsplit

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.utils import timezone

from agenda.ingestion import FORMATS, SYSTEMS_URL
from agenda.management.commands.exportar_agenda import official_link
from agenda.models import Competition, Entry, Fixture, Stage, Team, TeamIdentity
from agenda.views import competition_outlook, fixtures


def public_table(stage, identities):
    rows = []
    for row in stage.standings:
        entry = {key: row.get(key) for key in ("position", "name", "played", "won", "lost", "for", "against", "points")}
        entry["club"] = identities.get(row["identity"])
        if stage.competition.code.endswith("-feb") and row.get("totals"):
            keys = ("games", "points", "rebounds", "assists", "steals", "turnovers", "blocks", "rating", "two", "three", "free")
            entry["totals"] = {key: row["totals"][key] for key in keys}
        url = row.get("badge", "")
        parsed = urlsplit(url)
        if parsed.scheme == "https" and (
            (parsed.netloc == "www.afedegi.com" and parsed.path.startswith("/baloncesto/GDA/images/Fotosclubes/"))
            or (parsed.netloc == "imagenes.feb.es" and parsed.path.lower() == "/imagen.aspx")
        ):
            entry["badge"] = url
        rows.append(entry)
    return rows


def public_status(match):
    # Solo se exporta la etiqueta, nunca el texto libre del aviso ni las observaciones.
    if match.status == Fixture.Status.CANCELLED and "suspendido" in match.notice.casefold():
        return "suspended"
    return match.status


def public_season():
    season = settings.ACTIVE_SEASON
    teams = {
        team.code: {"name": team.name, "category": team.category, "entries": [], "pilot": team.pilot}
        for team in Team.objects.filter(season=season)
    }
    identities = dict(TeamIdentity.objects.filter(team__season=season).values_list("external_id", "team__code"))
    stages = {}
    for stage in Stage.objects.filter(competition__season=season).select_related("competition"):
        stages[stage.code] = {
            "competition": stage.competition.code, "name": stage.label, "kind": stage.kind,
            "url": official_link(stage.source_url), "table": public_table(stage, identities),
            "updated": stage.standings_at.isoformat() if stage.standings_at else None,
        }
    for entry in Entry.objects.filter(team__season=season, stage__competition__season=season).select_related("team", "stage"):
        teams[entry.team.code]["entries"].append({
            "stage": entry.stage.code, "position": entry.position, "played": entry.played,
            "outlook": competition_outlook(entry),
        })
    competitions = {}
    for comp in Competition.objects.filter(season=season):
        key = comp.code.split("-", 1)[1]
        spec = FORMATS.get(key, {})
        rules_url = f"{SYSTEMS_URL}#page={spec['page']}" if spec.get("page") else comp.rules_url
        competitions[comp.code] = {
            "name": comp.name, "organizer": comp.get_organizer_display(),
            "rules": spec.get("rules", comp.rules), "url": official_link(rules_url, rules=True), "cup": comp.cup,
        }
    games = []
    latest = None
    for match in fixtures().defer("acta_issue", "acta_url"):
        if match.synced_at and (not latest or match.synced_at > latest):
            latest = match.synced_at
        games.append({
            "id": f"{match.provider}-{match.external_id}", "stage": match.stage.code,
            "day": match.date.isoformat(), "hour": match.time.strftime("%H:%M") if match.time else "",
            "home": match.home_name, "away": match.away_name,
            "homeId": match.home_team.code if match.home_team else "",
            "awayId": match.away_team.code if match.away_team else "",
            "score": [match.home_score, match.away_score] if match.has_score else None,
            "venue": match.venue, "town": match.town, "round": match.round_label, "status": public_status(match),
            "source": official_link(match.statistics_url) if match.statistics_url else "",
        })
    if not games or not latest:
        raise CommandError("Primero carga una temporada con partidos.")
    return {
        "version": 1, "season": season, "updated": timezone.localtime(latest).isoformat(timespec="seconds"),
        "teams": teams, "competitions": competitions, "stages": stages, "games": games,
    }


class Command(BaseCommand):
    help = "Exporta el calendario, las clasificaciones y los resultados colectivos para la app."

    def add_arguments(self, parser):
        parser.add_argument("--salida", type=Path, default=settings.BASE_DIR / "app" / "public" / "temporada.json")

    def handle(self, *args, **options):
        data = public_season()
        target = options["salida"]
        target.parent.mkdir(parents=True, exist_ok=True)
        # Una caída del servicio auxiliar no debe interrumpir la publicación de la agenda.
        if os.getenv("GITHUB_ACTIONS") == "true" and os.getenv("GITHUB_JOB") == "calendario":
            try:
                from agenda.importers.fixture_check import audit
                data["_review"] = audit(data["games"], self.stdout.write)
            except Exception:
                data["_review"] = None
                self.stdout.write("::warning::Contraste de Basketbasko incompleto. Se conserva la agenda de origen.")
            try:
                from agenda.importers.friendlies import discover
                data["_friendlies"] = discover(data, self.stdout.write)
            except Exception:
                self.stdout.write("::warning::Sin lectura de amistosos. Se conserva la última publicada.")
        target.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
        self.stdout.write(f"{len(data['games'])} partidos y {len(data['teams'])} equipos exportados.")
