"""Partidos sueltos publicados en Jornada actual, al margen de las ligas de Gisaski."""

import re
from collections import Counter
from datetime import datetime, timedelta
from time import monotonic
from zoneinfo import ZoneInfo

import httpx
from bs4 import BeautifulSoup

from .acta import comparable_name as key
from .gisaski import BASE, Gisaski, html_text, local_date, local_time, score_for, split_venue

WEEK_URL = f"{BASE}/es/competicion/jornada-actual/"
MARK = re.compile(r"\(\s*(?:amistoso|lagunartekoa)\s*\)", re.I)
ALIASES = {"mondargonunibertsitatea": "mondragonunibertsitatea"}
MAX_GROUPS = 6


def gender(label):
    match = re.search(r"\b(fem|mas)", label, re.I)
    return match[1].lower() if match else ""


def identify(data, name, label, venue, town):
    # Sin escudo ni ficha en el grupo 0. No usar coincidencias parciales de patrocinador.
    token = ALIASES.get(key(name), key(name))
    candidates = {
        code: team["category"] for code, team in data["teams"].items()
        if key(team["name"]) == token and (not gender(label) or gender(label) == gender(team["category"]))
    }
    # En una selección la categoría es la del rival y puede jugar contra un sénior.
    if not key(label).startswith("seleccion"):
        for level in ("senior", "jun", "cad", "inf", "mini", "ben"):
            if key(label).startswith(level):
                candidates = {c: x for c, x in candidates.items() if level in key(x)}
                break
    if len(candidates) == 1:
        return next(iter(candidates)), False
    if candidates and venue and town and token != "ointxe":
        # Solo deshacer un empate si una única plantilla juega habitualmente en esa pista.
        counts = Counter(
            g["homeId"] for g in data["games"] if g["homeId"] in candidates
            and key(g["venue"]) == key(venue) and key(g["town"]) == key(town)
        )
        if len(counts) == 1 and max(counts.values()) >= 2:
            return next(iter(counts)), True
    return None, False


def parse_row(row, data, sunday, category, label):
    cells = row.find_all("td", recursive=False)
    names = [html_text(row.select_one(f".{side} .equipo")) for side in ("left", "right")]
    if not all(names) or len(cells) < 4:
        raise ValueError("Formato de jornada desconocido")
    if not any(MARK.search(n) for n in names):
        return None
    names = [MARK.sub("", n).strip(" -") for n in names]
    day, hour = local_date(html_text(cells[1])), local_time(html_text(cells[2]))
    venue, town = split_venue(html_text(cells[3]))
    match = re.fullmatch(r"reg_(\d+)", row.get("id", ""))
    if not match or not day or not 0 <= (sunday - day).days < 7 or not all(names):
        raise ValueError("Partido incompleto")
    teams, inferred = zip(*(identify(data, n, label, venue, town) for n in names))
    if bool(teams[0]) == bool(teams[1]):
        return None
    home = bool(teams[0])
    team, opponent = teams[0] or teams[1], names[1 if home else 0]
    if any(g["day"] == day.isoformat() and team in (g["homeId"], g["awayId"])
           and key(opponent) in (key(g["home"]), key(g["away"])) for g in data["games"]):
        return None
    # Nunca copiar las columnas de árbitros, licencias, actas ni el HTML.
    game = {
        "key": match[1], "category": category, "label": label,
        "day": day.isoformat(), "hour": hour.strftime("%H:%M") if hour else "",
        "team": team, "inferred": any(inferred), "atHome": home, "opponent": opponent, "venue": venue, "town": town,
    }
    # Gisaski presenta el tanteo en orden local/visitante, también cuando Ointxe viaja.
    score = score_for(row)
    if all(n is not None and 0 <= n <= 999 for n in score) and any(score):
        game["score"] = list(score)
    return game


def discover(data, log=print, *, today=None, widget=None):
    today = today or datetime.now(ZoneInfo("Europe/Madrid")).date()
    seasons = {s.split("-")[1] for s in data["stages"] if re.match(r"^gis-\d+-618-", s)}
    if len(seasons) != 1:
        return {}
    season = seasons.pop()
    result = {}
    deadline = monotonic() + 40
    with httpx.Client(timeout=7, follow_redirects=True) as client:
        gis = widget or Gisaski(client)
        # Recuperar también resultados del fin de semana que se publican el lunes.
        for offset in (0, 7, -7):
            sunday = today + timedelta(days=6 - today.weekday() + offset)
            week = sunday.isoformat()
            params = dict(template="jornada", verjornada="1", f_temporada=season, f_referencia="618",
                          f_jornada=week, f_ultjornada=week, f_tipojornada="1")
            if monotonic() > deadline:
                break
            try:
                html = gis._request(**params, link=WEEK_URL, f_categoria="", f_grupo="")
                groups = BeautifulSoup(html, "html.parser").select(".agrupacion[data-categoria][data-grupo]")
                if not groups or any(g.get("data-jornada") != week or g.get("data-temporada") != season
                                     or g.get("data-referencia") != "618" for g in groups):
                    raise ValueError("Índice de jornada incompleto")
                extras = {g["data-categoria"]: g for g in groups if g["data-grupo"] == "0"}
                games = {}
                complete = len(extras) <= MAX_GROUPS
                ordered = sorted(extras.items(), key=lambda item: "selección" not in html_text(item[1]).lower())
                for category, group in ordered[:MAX_GROUPS]:
                    label = html_text(group.select_one(".competi")).partition(" - ")[0]
                    if not category.isdigit() or not label or monotonic() > deadline:
                        complete = False
                        continue
                    card = group.select_one("[data-templatename]")
                    template = card.get("data-templatename") if card else ""
                    if template not in {"jornada-prox", "jornada-ult"}:
                        complete = False
                        continue
                    try:
                        detail = gis._request(**params, f_categoria=category, f_grupo="0", templateName=template)
                        rows = BeautifulSoup(detail, "html.parser").select("tbody tr")
                        if not rows:
                            complete = False
                        for row in rows:
                            game = parse_row(row, data, sunday, category, label)
                            if game:
                                if game["day"] > today.isoformat():
                                    game.pop("score", None)
                                games[game["key"]] = game
                    except (httpx.HTTPError, ValueError):
                        complete = False
                result[week] = {"complete": complete, "games": list(games.values())}
                log(f"Amistosos Gisaski {week}: {len(games)}" + ("" if complete else " (lectura parcial)"))
            except (httpx.HTTPError, ValueError):
                log(f"::warning::Sin jornada complementaria para {week}. Se conservan los amistosos.")
    return result
