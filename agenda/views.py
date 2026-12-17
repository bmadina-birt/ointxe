from datetime import date, timedelta
from itertools import groupby
from operator import attrgetter

from django.conf import settings
from django.contrib.auth.decorators import permission_required
from django.db.models import Max, Prefetch, Q
from django.http import Http404
from django.shortcuts import get_object_or_404, redirect, render
from django.utils import timezone
from django.views.decorators.cache import never_cache
from django.views.decorators.http import require_http_methods

from .forms import UploadActaForm
from .importers.acta import MAX_PDF_BYTES, ActaError
from .models import Competition, Entry, Fixture, ScoreSheet, Team
from .scoresheets import import_scoresheet


def this_monday(day):
    return day - timedelta(days=day.weekday())


def fixtures():
    return Fixture.objects.select_related("stage__competition", "home_team", "away_team").filter(
        stage__competition__season=settings.ACTIVE_SEASON
    )


def competition_outlook(entry):
    if not entry.position or not entry.played or not entry.stage.code.startswith("gis-29-618-168-"):
        return ""
    group = entry.stage.code.rsplit("-", 1)[-1]
    sizes = {"1": 8, "2": 8, "3": 9, "4": 9}
    if group not in sizes or entry.played < sizes[group]:
        return ""
    if entry.position <= 2:
        promotion = fixtures().filter(
            Q(home_team=entry.team) | Q(away_team=entry.team),
            stage__code="gis-29-618-168-5", status=Fixture.Status.FINAL,
        ).first()
        if promotion and promotion.has_score and promotion.home_score != promotion.away_score:
            won = (promotion.home_score > promotion.away_score) == (promotion.home_team_id == entry.team_id)
            if won:
                return "Ganó la eliminatoria de acceso y se clasifica para Rendimiento Plata."
            return "Tras la eliminatoria de acceso, le corresponde la segunda fase A-1."
        paired_group = {"1": "2", "2": "1", "3": "4", "4": "3"}[group]
        rival_rank = 3 - entry.position
        return f"Cruce de acceso a Plata contra el {rival_rank}.º del grupo {paired_group}."
    next_group = ("A-1", "A-2", "A-3", "A-4")[min((entry.position - 3 + 1) // 2, 3)]
    return f"Le corresponde la segunda fase {next_group} según la clasificación."


def group_days(matches):
    return [(day, list(rows)) for day, rows in groupby(matches, key=attrgetter("date"))]


def week_context(start, current, matches, teams, last_sync):
    return {
        "start": start, "end": start + timedelta(days=6),
        "previous": start - timedelta(days=7), "next": start + timedelta(days=7),
        "current": current, "heading": "Este fin de semana" if start == current else "Agenda semanal",
        "days": group_days(matches), "teams": teams,
        "match_count": len(matches), "final_count": sum(row.status == Fixture.Status.FINAL for row in matches),
        "last_sync": last_sync, "season": settings.ACTIVE_SEASON,
    }


@never_cache
def weekend(request):
    today = timezone.localdate()
    current = this_monday(today)
    try:
        given_date = date.fromisoformat(request.GET.get("semana", ""))
        start = this_monday(given_date)
    except ValueError:
        start = current
    if not 2000 <= start.year <= 2100:
        start = current
    end = start + timedelta(days=6)
    matches = fixtures().filter(date__range=(start, end))
    teams = list(Team.objects.filter(season=settings.ACTIVE_SEASON))
    team_code = request.GET.get("equipo", "")
    selected_team = next((team for team in teams if team.code == team_code), None)
    if selected_team:
        matches = matches.filter(Q(home_team=selected_team) | Q(away_team=selected_team))
    side = request.GET.get("lado", "")
    if side == "local":
        matches = matches.filter(home_team=selected_team) if selected_team else matches.filter(home_team__isnull=False)
    if side == "visitante":
        matches = matches.filter(away_team=selected_team) if selected_team else matches.filter(away_team__isnull=False)
    rows = list(matches)
    last_sync = fixtures().aggregate(value=Max("synced_at"))["value"]
    return render(request, "agenda/weekend.html", {
        **week_context(start, current, rows, teams, last_sync),
        "selected_team": selected_team, "selected_side": side,
    })


@never_cache
def teams(request):
    entries = Entry.objects.select_related("stage__competition")
    teams = Team.objects.filter(season=settings.ACTIVE_SEASON).prefetch_related(
        Prefetch("entries", queryset=entries)
    )
    return render(request, "agenda/teams.html", {"teams": teams, "season": settings.ACTIVE_SEASON})


@never_cache
def team_detail(request, code):
    team = get_object_or_404(Team, code=code)
    entries = list(team.entries.select_related("stage__competition"))
    for entry in entries:
        entry.outlook = competition_outlook(entry)
    matches = fixtures().filter(Q(home_team=team) | Q(away_team=team))
    today = timezone.localdate()
    return render(request, "agenda/team.html", {
        "team": team, "entries": entries,
        "upcoming": list(matches.exclude(status=Fixture.Status.FINAL).filter(date__gte=today)[:8]),
        "results": list(matches.filter(status=Fixture.Status.FINAL).order_by("-date", "-time")[:8]),
    })


@never_cache
def competition_detail(request, code):
    comp = get_object_or_404(Competition, code=code)
    stages = [
        {"stage": stage, "entries": stage.entries.all(), "source_url": stage.source_url}
        for stage in comp.stages.prefetch_related("entries__team")
    ]
    return render(request, "agenda/competition.html", {
        "competition": comp, "stages": stages, "rules_url": comp.rules_url,
    })


@never_cache
def fixture_detail(request, pk):
    fixture = get_object_or_404(fixtures(), pk=pk)
    can_view = request.user.has_perms(("agenda.view_scoresheet", "agenda.view_playerline"))
    can_upload = request.user.has_perms(("agenda.add_scoresheet", "agenda.add_playerline"))
    sheet = ScoreSheet.objects.filter(fixture=fixture).first() if can_view else None
    lines = sorted(
        sheet.players.all(), key=lambda line: (line.side != "home", int(line.number))
    ) if sheet else []
    return render(request, "agenda/fixture.html", {
        "fixture": fixture, "sheet": sheet, "lines": lines, "can_view": can_view, "can_upload": can_upload,
        "week": this_monday(fixture.date), "show_internal": fixture.is_pilot and fixture.status == Fixture.Status.FINAL,
    })


@never_cache
@permission_required(("agenda.add_scoresheet", "agenda.add_playerline"), raise_exception=True)
@require_http_methods(["GET", "POST"])
def upload_acta(request, pk):
    fixture = get_object_or_404(fixtures(), pk=pk)
    if not fixture.is_pilot or fixture.status != Fixture.Status.FINAL:
        raise Http404
    form = UploadActaForm(request.POST or None, request.FILES or None)
    if request.method == "POST" and form.is_valid():
        try:
            import_scoresheet(fixture, form.cleaned_data["pdf"].read(MAX_PDF_BYTES + 1))
        except ActaError as error:
            form.add_error("pdf", str(error))
        else:
            return redirect("agenda:fixture", pk=fixture.pk)
    return render(request, "agenda/upload.html", {"fixture": fixture, "form": form})
