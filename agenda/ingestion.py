import json
from datetime import date, datetime, time
from pathlib import Path

from django.db import models, transaction
from django.utils.text import slugify

from .importers import feb
from .importers.gisaski import Group
from .models import Competition, Entry, Fixture, Provider, Stage, Team, TeamIdentity


DATA_DIR = Path(__file__).resolve().parent / "data"
SYSTEMS_URL = "https://www.gisaski.eus/site/contenido/media/sistemas-de-juego-2026-2027-4.pdf"
PILOT = "29-618-87"
GIS_LF2 = "29-621-16"
GIS_LF2_CUP = "29-620-112"
FORMATS = json.loads((DATA_DIR / "formats.json").read_text(encoding="utf-8"))


def gis_stage_code(group):
    return f"gis-{group.season}-{group.reference}-{group.category}-{group.group}"


def phase(group):
    label = group.group_name
    key = slugify(label)
    if group.reference == "619":
        return "Jornada de escuelas", label, Stage.Kind.LEAGUE
    if group.category == "181":
        return "Euskal Kopa", "", Stage.Kind.CUP
    if group.category == "167" and key.startswith("acceso-rp"):
        return "Copa de acceso a Plata", f"Cuadro {label.split()[-1]}", Stage.Kind.CUP
    if "copa" in key:
        return "Copa", "", Stage.Kind.CUP
    if any(word in key for word in ("acceso", "ascenso", "promo")):
        return label, "", Stage.Kind.PROMOTION
    if any(word in key for word in ("final", "play-in", "play-out")):
        return label, "", Stage.Kind.FINAL
    if group.reference == "618" and label in {"ORO", "PLATA"}:
        return "Primera fase", label.capitalize(), Stage.Kind.LEAGUE
    if label.startswith("G-"):
        return "Primera fase", f"Grupo {label[2:]}", Stage.Kind.LEAGUE
    if label.startswith("Grupo-"):
        return "Liga regular", label.replace("-", " ", 1), Stage.Kind.LEAGUE
    if label.startswith("A-") and label[2:].isdecimal():
        return "Segunda fase", label, Stage.Kind.LEAGUE
    if label.startswith("B-") and label[2:].isdecimal():
        return "Tercera fase", label, Stage.Kind.LEAGUE
    return "Liga regular", label, Stage.Kind.LEAGUE


def competition(season, key, name, organizer):
    spec = FORMATS.get(key, {})
    year = season.split("/")[0]
    source_url = spec.get("rules_url", "")
    if spec.get("page"):
        source_url = f"{SYSTEMS_URL}#page={spec['page']}"
    return Competition.objects.get_or_create(
        code=f"{year}-{key}",
        defaults={
            "season": season, "name": spec.get("name", name), "organizer": organizer,
            "rules_url": source_url, "rules": spec.get("rules", []),
            "cup": spec.get("cup", Competition.Cup.UNKNOWN),
        },
    )[0]


def gis_stage(season, group):
    organizer = {"620": Provider.BASKETBASKO, "621": Provider.FEB}.get(group.reference, Provider.GISASKI)
    comp = competition(season, f"{group.reference}-{group.category}", group.category_name, organizer)
    name, group_name, kind = phase(group)
    return Stage.objects.get_or_create(
        code=gis_stage_code(group),
        defaults={
            "competition": comp, "name": name, "group": group_name, "kind": kind,
            "source_url": group.source_url,
        },
    )[0]


def feb_stage(season):
    comp = competition(season, "feb", "Liga Femenina 2", Provider.FEB)
    return Stage.objects.get_or_create(
        code=f"{season.split('/')[0]}-feb-lf2-b",
        defaults={
            "competition": comp, "name": "Liga regular", "group": "Grupo B", "source_url": feb.TEAM_URL,
        },
    )[0]


def team_label(key, stage):
    labels = {
        PILOT: "Cadete femenino · Oro",
        "29-618-747": "Cadete femenino · Participación G4",
        "29-618-748": "Cadete femenino · Participación G1",
        "29-618-776": "Infantil femenino · Rendimiento Oro",
        "29-618-777": "Infantil masculino · Rendimiento Oro",
        "29-618-811": "Infantil femenino · Haundi",
        "29-618-813": "Infantil femenino · Haundi",
    }
    return labels.get(key, stage.competition.name.split(" · Gipuzkoa")[0])


def get_team(key, name, season, stage, provider):
    if not key:
        return None
    identity = TeamIdentity.objects.select_related("team").filter(provider=provider, external_id=key).first()
    if identity:
        return identity.team
    if provider == Provider.FEB or key in (GIS_LF2, GIS_LF2_CUP):
        team_key, label = f"smartlog-lf2-{season[:4]}", "Liga Femenina 2"
    elif key == PILOT:
        team_key, label = f"jma-ointxe-oro-{season[:4]}", team_label(key, stage)
    else:
        team_key, label = f"{provider}-{key}", team_label(key, stage)
    team = Team.objects.get_or_create(
        code=team_key,
        defaults={"season": season, "name": name, "category": label, "pilot": key == PILOT},
    )[0]
    TeamIdentity.objects.get_or_create(provider=provider, external_id=key, defaults={"team": team})
    return team


def save_fixture(season, stage, provider, row, observed_at):
    home = get_team(row.get("home_key"), row["home_name"], season, stage, provider)
    away = get_team(row.get("away_key"), row["away_name"], season, stage, provider)
    if not (home or away):
        raise ValueError("El partido no tiene un equipo de Ointxe identificado.")
    for team in {home, away} - {None}:
        Entry.objects.get_or_create(team=team, stage=stage)
    values = {
        "stage": stage, "date": date.fromisoformat(row["date"]),
        "time": time.fromisoformat(row["time"]) if row.get("time") else None,
        "home_team": home, "away_team": away, "synced_at": observed_at,
        **{field: row.get(field, "") for field in (
            "round_label", "venue", "town", "home_name", "away_name", "status",
            "notice", "source_url", "statistics_url", "acta_url",
        )},
        "home_score": row.get("home_score"), "away_score": row.get("away_score"),
    }
    fixture, created = Fixture.objects.select_for_update().get_or_create(
        provider=provider, external_id=row["external_id"], defaults=values,
    )
    if not created and (fixture.synced_at is None or fixture.synced_at <= observed_at):
        if fixture.status == Fixture.Status.FINAL and values["status"] in {
            Fixture.Status.PENDING, Fixture.Status.SCHEDULED,
        }:
            for field in ("status", "home_score", "away_score", "date", "time", "venue", "town", "acta_url"):
                values.pop(field, None)
        if provider == Provider.FEB:
            for field in ("venue", "town", "time"):
                if not values[field] and getattr(fixture, field):
                    values.pop(field)
        elif not values.get("acta_url") and fixture.acta_url:
            values.pop("acta_url", None)
        for key, value in values.items():
            setattr(fixture, key, value)
        fixture.save(update_fields=values.keys())
    return fixture


@transaction.atomic
def save_gis_group(season, group, rows, standings, observed_at):
    if not rows or (group.reference == "621" and group.category == "37"):
        return 0  # LF2 se carga una sola vez, desde la FEB.
    stage = gis_stage(season, group)
    table = [dict(values, identity=key) for key, values in standings.items() if values.get("name")]
    if table:
        Stage.objects.filter(pk=stage.pk).filter(
            models.Q(standings_at__isnull=True) | models.Q(standings_at__lte=observed_at.date())
        ).update(standings=table, standings_at=observed_at.date())
    for row in rows:
        save_fixture(season, stage, Provider.GISASKI, row, observed_at)
    for entry in stage.entries.select_related("team"):
        identity = entry.team.identities.filter(
            provider=Provider.GISASKI, external_id__startswith=f"{group.season}-{group.reference}-",
        ).first()
        if identity and identity.external_id in standings:
            update = standings[identity.external_id]
            Entry.objects.filter(pk=entry.pk).filter(
                models.Q(standing_at__isnull=True) | models.Q(standing_at__lte=observed_at.date())
            ).update(position=update["position"], played=update["played"], standing_at=observed_at.date())
    return len(rows)


@transaction.atomic
def save_feb(season, rows, observed_at):
    if not rows:
        return 0
    stage = feb_stage(season)
    for row in rows:
        save_fixture(season, stage, Provider.FEB, row, observed_at)
    return len(rows)


def load_snapshot(path):
    bundle = json.loads(path.read_text(encoding="utf-8"))
    observed_at = datetime.fromisoformat(bundle["observed_at"])
    season = bundle["season"]
    total = sum(
        save_gis_group(season, Group(**entry["group"]), entry["rows"], entry["standings"], observed_at)
        for entry in bundle["gisaski"]
    )
    return total + save_feb(season, bundle["feb"], observed_at)
