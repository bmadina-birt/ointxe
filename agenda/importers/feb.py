import re
from urllib.parse import urlencode, urljoin

from bs4 import BeautifulSoup

from .gisaski import html_text, local_date, local_time, match_status, query_id


BASE = "https://baloncestoenvivo.feb.es"
LF2_TEAM = "1008896"
LF2_GROUP = "89990"
TEAM_URL = f"{BASE}/equipo/{LF2_TEAM}"
CALENDAR = f"{BASE}/calendario.aspx?{urlencode({'g': 9, 't': 2026, 'nm': 'lf2'})}"


def group_html(client, url, selector="gruposDropDownList"):
    response = client.get(url)
    response.raise_for_status()
    soup = BeautifulSoup(response.text, "html.parser")
    form = soup.select_one("form")
    group = form.select_one(f"select[id$={selector}]") if form else None
    if not group or not group.select_one(f'option[value="{LF2_GROUP}"]'):
        raise ValueError("La FEB ya no muestra el grupo B esperado en su calendario.")
    data = {item["name"]: item.get("value", "") for item in form.select("input[type=hidden][name]")}
    for selector in form.select("select[name]"):
        option = selector.select_one("option[selected]") or selector.select_one("option")
        if option:
            data[selector["name"]] = option.get("value", "")
    data[group["name"]] = LF2_GROUP
    data["__EVENTTARGET"] = group["name"].replace(":", "$")
    group_response = client.post(
        urljoin(str(response.url), form.get("action", "")),
        data=data, headers={"Referer": str(response.url)},
    )
    group_response.raise_for_status()
    return group_response.text


def calendar_html(client):
    return group_html(client, CALENDAR)


def standings(client):
    html = group_html(client, CALENDAR.replace("calendario.aspx", "resultados.aspx"))
    soup = BeautifulSoup(html, "html.parser")
    rows = []
    for tr in soup.select('[id$="clasificacionDataGrid"] tr'):
        cells = tr.select("td")
        if len(cells) < 7 or not html_text(cells[0]).isdecimal():
            continue
        identifier = query_id(cells[1].select_one("a"), "i")
        if not identifier.isdecimal():
            continue
        rows.append({
            "identity": identifier, "name": html_text(cells[1]), "position": int(html_text(cells[0])),
            "played": int(html_text(cells[2])), "won": int(html_text(cells[3])), "lost": int(html_text(cells[4])),
            "for": int(html_text(cells[5])), "against": int(html_text(cells[6])),
            "badge": f"https://imagenes.feb.es/Imagen.aspx?i={identifier}&ti=1",
        })
    if not any(row["identity"] == LF2_TEAM for row in rows):
        raise ValueError("La tabla de la FEB no incluye a Smartlog Ointxe.")
    return rows


def parse_calendar(html):
    soup = BeautifulSoup(html, "html.parser")
    matches = []
    for tr in soup.select("#page-calendario table tr"):
        home, away = tr.select_one("td.local a"), tr.select_one("td.visitante a")
        home_id, away_id = query_id(home, "i"), query_id(away, "i")
        if LF2_TEAM not in (home_id, away_id):
            continue
        score_cell = tr.select_one("td.resultado, td.fecha")
        link = score_cell.select_one("a[href]") if score_cell else None
        identifier = query_id(link, "p")
        if not identifier:
            raise ValueError("Un partido FEB de Ointxe no tiene el enlace esperado.")
        timing, result = html_text(score_cell), re.fullmatch(r"(\d+)\s*-\s*(\d+)", html_text(score_cell))
        heading = html_text(tr.find_parent("div", class_="columna").select_one("h1"))
        date, hour = local_date(timing) or local_date(heading), local_time(timing)
        if not date:
            raise ValueError("Un partido de la FEB no tiene fecha.")
        home_score, away_score = (int(result[1]), int(result[2])) if result else (None, None)
        source = f"{BASE}/partido/{identifier}"
        matches.append({
            "external_id": identifier,
            "round_label": heading.split(" ", maxsplit=2)[0] + " " + heading.split()[1],
            "date": date.isoformat(), "time": hour.isoformat(timespec="minutes") if hour else None,
            "home_name": html_text(home), "away_name": html_text(away),
            "home_key": LF2_TEAM if home_id == LF2_TEAM else None,
            "away_key": LF2_TEAM if away_id == LF2_TEAM else None,
            "home_score": home_score, "away_score": away_score,
            "venue": "", "town": "", "notice": "",
            "status": match_status(home_score, away_score, hour, timing),
            "source_url": source, "statistics_url": source,
        })
    if not matches:
        raise ValueError("No se han encontrado partidos de Smartlog Ointxe en el calendario FEB.")
    return matches


def details(html):
    soup = BeautifulSoup(html, "html.parser")
    date_block = soup.select_one("div.fecha")
    venue_block = soup.select_one("div.pista")
    when = html_text(date_block)
    result = {}
    if date := local_date(when):
        result["date"] = date.isoformat()
    if hour := local_time(when):
        result["time"] = hour.isoformat(timespec="minutes")
    if venue := html_text(venue_block).removeprefix("Pista ").strip():
        result["venue"] = venue
    return result

STATS_URL = CALENDAR.replace("calendario.aspx", "estadisticas.aspx")


def parse_team_totals(html):
    soup = BeautifulSoup(html, "html.parser")
    result = {}
    for tr in soup.select("table tr"):
        identifier = query_id(tr.select_one("td.equipo a"), "i")
        if not identifier.isdecimal():
            continue
        def value(selector):
            return html_text(tr.select_one("td." + selector + " .tot"))

        stats = {"games": int(html_text(tr.select_one("td.partidos")))}
        for key, column in (
            ("points", "puntos"), ("rebounds", "rebotes.total"), ("assists", "asistencias"),
            ("steals", "recuperaciones"), ("turnovers", "perdidas"),
            ("blocks", "tapones.favor"), ("rating", "valoracion"),
        ):
            stats[key] = int(value(column))
        for key, column in (("two", "dos"), ("three", "tres"), ("free", "libres")):
            made, attempted = map(int, value("tiros." + column).split("/"))
            if not 0 <= made <= attempted:
                raise ValueError("Tiros incompatibles en la FEB.")
            stats[key] = [made, attempted]
        if stats["points"] != 2 * stats["two"][0] + 3 * stats["three"][0] + stats["free"][0]:
            raise ValueError("Los tiros no cuadran con la anotación de la FEB.")
        result[identifier] = stats
    if LF2_TEAM not in result:
        raise ValueError("La tabla no incluye a Smartlog Ointxe.")
    return result


def enrich_standings(client, rows):
    totals = parse_team_totals(group_html(client, STATS_URL, "fasesGruposDropDownList"))
    for row in rows:
        stats = totals.get(row["identity"])
        if stats and stats["games"] == row["played"] and stats["points"] == row["for"]:
            row["totals"] = stats
