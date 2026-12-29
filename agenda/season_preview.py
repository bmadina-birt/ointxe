"""Inventario privado de la campaña siguiente. No modifica la base de datos vigente."""
from collections import defaultdict
from datetime import date
import os
import re
import sys
import time

import httpx

from .importers.gisaski import Gisaski
from .importers.calendar_client import CalendarClient


URL = "https://ointxe.pages.dev/api/pretemporada"


def scan(source, candidate, seconds=660):
    start = time.monotonic()
    year = int(candidate["season"][:4])
    season = candidate["id"]
    refs = candidate["refs"]
    if (len(set(refs.values())) != 5 or not all(
        re.fullmatch(r"[0-9]{1,7}", value) for value in [season, *refs.values()]
    )):
        raise ValueError("Referencias incompletas")
    teams = defaultdict(dict)
    games = set()
    for ref in refs.values():
        for group in source.groups(season, ref):
            if time.monotonic() - start > seconds:
                raise TimeoutError("Se conserva la pasada anterior")
            for game in source.matches(group):
                day = date.fromisoformat(game["date"])
                if not date(year, 7, 1) <= day < date(year + 1, 8, 1):
                    raise ValueError("Partido de otra temporada")
                for side in ("home", "away"):
                    key = game[side + "_key"]
                    if not key:
                        continue
                    if not re.fullmatch(rf"{season}-{ref}-[0-9]{{1,9}}", key):
                        raise ValueError("Identidad ajena al grupo")
                    games.add(game["external_id"])
                    stage = group.category + "-" + group.group
                    team = teams[key].setdefault(stage, {
                        "id": key, "stage": stage, "name": game[side + "_name"],
                        "category": group.category_name, "first": day.isoformat(), "games": set(),
                    })
                    team["first"] = min(team["first"], day.isoformat())
                    team["games"].add(game["external_id"])
    entries = [team | {"games": len(team["games"])}
               for groups in teams.values() for team in groups.values()]
    return {"season": candidate["season"], "id": season, "games": len(games), "entries": entries}


def post(api, data):
    url = httpx.URL(os.environ["ACTIONS_ID_TOKEN_REQUEST_URL"]).copy_set_param("audience", "ointxe-season")
    token = api.get(url, headers={
        "Authorization": "Bearer " + os.environ["ACTIONS_ID_TOKEN_REQUEST_TOKEN"],
    }).raise_for_status().json()["value"]
    return api.post(URL, json=data, headers={"Authorization": "Bearer " + token}).raise_for_status().json()


def run():
    with httpx.Client(timeout=18, follow_redirects=False, trust_env=False) as api:
        plan = post(api, {"action": "check"})
        if not plan.get("candidate"):
            print("No hay una nueva campaña disponible para inventariar.")
            return
        with CalendarClient(timeout=12, follow_redirects=False, trust_env=False,
                            headers={"User-Agent": "OintxeAgenda/0.1"}) as client:
            snapshot = scan(Gisaski(client), plan["candidate"])
        result = post(api, {"action": "save", "preview": snapshot})
        if not result.get("ok"):
            raise ValueError("No se pudo guardar la vista previa")
        print(f"Pretemporada. {result['teams']} equipos y {result['games']} partidos. Sin publicar.")


if __name__ == "__main__":
    try:
        run()
    except Exception:
        print("::warning::No se ha podido completar el inventario de pretemporada. Se conserva el anterior.")
        sys.exit(1)
