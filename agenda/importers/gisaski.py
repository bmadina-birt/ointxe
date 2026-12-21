import re
import time as clock
from dataclasses import dataclass
from datetime import datetime
from urllib.parse import parse_qs, urlencode, urlsplit

from bs4 import BeautifulSoup


BASE = "https://www.gisaski.eus"
CALENDAR = f"{BASE}/es/competicion/calendario/"
RESULTS = f"{BASE}/es/competicion/resultados-clasificaciones/"
PUBLIC_WIDGET = f"{BASE}/site/contenido/themes/fgb/core/public/content/competicion/ajax-content.php"
CLUB_LOGO = re.compile(r"/43159(?:[_.-]|$)", re.I)
DATE = re.compile(r"\d{2}/\d{2}/\d{4}")
HOUR = re.compile(r"\b\d{1,2}:\d{2}\b")


@dataclass(frozen=True)
class Group:
    season: str
    reference: str
    category: str
    group: str
    category_name: str
    group_name: str

    @property
    def params(self):
        return {
            "temporada": self.season, "referencia": self.reference,
            "categoria": self.category, "grupo": self.group,
        }

    @property
    def source_url(self):
        return f"{CALENDAR}?{urlencode(self.params)}"

    def team_key(self, identifier):
        return f"{self.season}-{self.reference}-{identifier}"


def html_text(element):
    return " ".join(element.get_text(" ", strip=True).split()) if element else ""


def query_id(link, parameter):
    if link is None:
        return ""
    return parse_qs(urlsplit(link.get("href", "")).query).get(parameter, [""])[0]


def local_date(text):
    match = DATE.search(text)
    return datetime.strptime(match[0], "%d/%m/%Y").date() if match else None


def local_time(text):
    match = HOUR.search(text)
    return datetime.strptime(match[0], "%H:%M").time() if match else None


def split_venue(text):
    venue, separator, town = text.rpartition(" (")
    if separator and town.endswith(")"):
        return venue.rstrip(" ,"), town[:-1]
    return text, ""


def club_side(element):
    return any(CLUB_LOGO.search(img.get("src", "")) for img in element.select("img"))


def match_status(home_score, away_score, hour, note):
    note = note.casefold()
    if any(term in note for term in ("cancelado", "suspendido", "anulado")):
        return "cancelled"
    if home_score is not None and away_score is not None:
        return "final"
    if "aplazado" in note:
        return "postponed"
    return "scheduled" if hour else "pending"


def score_for(row):
    home = html_text(row.select_one(".marcador .local"))
    away = html_text(row.select_one(".marcador .visitante"))
    return (int(home), int(away)) if home.isdecimal() and away.isdecimal() else (None, None)


def match_from(row, group, known_teams):
    local = row.select_one(".left")
    away = row.select_one(".right")
    if local is None or away is None:
        return None
    home_name = html_text(local.select_one(".equipo"))
    away_name = html_text(away.select_one(".equipo"))
    if not home_name or not away_name or "DESCANSO" in (home_name.upper(), away_name.upper()):
        return None
    home_id = query_id(local.select_one("a.fichaEquipo"), "equipo")
    away_id = query_id(away.select_one("a.fichaEquipo"), "equipo")
    home_club = home_id and (club_side(local) or group.team_key(home_id) in known_teams)
    away_club = away_id and (club_side(away) or group.team_key(away_id) in known_teams)
    if not home_club and not away_club:
        return None
    meta = row.find_previous_sibling("div", class_="metas")
    id_link = meta.select_one("[data-partido]") if meta else None
    acta = row.select_one("a.acta[href]")
    if id_link:
        identifier = id_link["data-partido"]
    elif acta and (filename := re.search(r"/L(\d+)\.", acta["href"], re.I)):
        identifier = filename[1]
    else:
        raise ValueError(f"Partido de Ointxe sin identificador en {group.source_url}")
    date_row = row.find_previous_sibling("div", class_="date")
    card = row.find_parent("div", class_="card")
    heading = html_text(card.select_one("header")) if card else ""
    linked = row.find_previous_sibling("div")
    moved = linked and "partidoVinculado" in linked.get("class", [])
    rescheduled = local_date(html_text(linked)) if moved else None
    date = rescheduled or local_date(html_text(date_row)) or local_date(heading)
    if not date:
        raise ValueError(f"Partido {identifier} sin fecha en {group.source_url}")
    hour = local_time(html_text(meta.select_one(".time"))) if meta else None
    venue, town = split_venue(html_text(meta.select_one(".loc"))) if meta else ("", "")
    if venue.casefold() in {"campo sin determinar", "campo sin definir"}:
        venue = ""
    note = html_text(row.select_one(".comentario, .observacion, .obs"))
    if not note and meta:
        note = html_text(meta.select_one(".comentario, .observacion, .obs"))
    # La federación también comunica suspensiones en la fila de cambio de fecha.
    if not note:
        linked_text = html_text(linked) if moved else ""
        note_match = re.search(
            r"Partido (?:aplazado|cancelado|suspendido|anulado)[^.]*\.?",
            f"{linked_text} {html_text(meta)} {html_text(row)}", re.I,
        )
        note = note_match[0] if note_match else ""
    home_score, away_score = score_for(row)
    return {
        "external_id": identifier,
        "round_label": heading.split(" (", maxsplit=1)[0],
        "date": date.isoformat(), "time": hour.isoformat(timespec="minutes") if hour else None,
        "venue": venue, "town": town,
        "home_name": home_name, "away_name": away_name,
        "home_key": group.team_key(home_id) if home_club else None,
        "away_key": group.team_key(away_id) if away_club else None,
        "home_score": home_score, "away_score": away_score,
        "status": match_status(home_score, away_score, hour, note),
        "notice": note, "source_url": group.source_url,
        "acta_url": acta["href"] if acta else "",
    }


class Gisaski:
    def __init__(self, client):
        self.client = client

    def _request(self, **params):
        clock.sleep(0.25)
        response = self.client.post(
            PUBLIC_WIDGET,
            data={
                "lang": "es", "mobile": "0", "verjornada": "0", "template": "calendario",
                "templateSlug": "ligas", "urlcalen": CALENDAR, "urlclasi": RESULTS, **params,
            },
            headers={"Referer": CALENDAR, "X-Requested-With": "XMLHttpRequest"},
        )
        response.raise_for_status()
        return response.text

    def groups(self, season, reference):
        html = self._request(
            link=CALENDAR, f_temporada=season, f_referencia=reference,
            f_categoria="", f_grupo="", f_jornada="",
        )
        soup = BeautifulSoup(html, "html.parser")
        groups = []
        for item in soup.select(".agrupacion[data-categoria][data-grupo]"):
            heading = html_text(item.select_one(".head .competi"))
            category, _, group = heading.partition(" - ")
            if group.startswith(f"{category} - "):
                group = group[len(category) + 3:]
            groups.append(Group(season, reference, item["data-categoria"], item["data-grupo"], category, group))
        if not groups and "no tiene configurada ninguna competición" not in html_text(soup):
            raise ValueError(f"Gisaski ha devuelto un listado inesperado para la referencia {reference}.")
        return groups

    def _card(self, group, name, round_date=""):
        return self._request(
            templateName=name, f_temporada=group.season, f_referencia=group.reference,
            f_categoria=group.category, f_grupo=group.group, f_jornada=round_date,
        )

    def matches(self, group, known_teams=frozenset(), refresh_existing=False):
        html = self._card(group, "jornadas")
        if not html.strip() or "Este grupo no tiene datos." in html:
            return []
        if "class=\"row partido\"" not in html and "class='row partido'" not in html:
            soup = BeautifulSoup(html, "html.parser")
            if not soup.select(".row.partido"):
                raise ValueError(f"No se reconoce el calendario de {group.source_url}")
        if not (refresh_existing or CLUB_LOGO.search(html)):
            return []
        soup = BeautifulSoup(html, "html.parser")
        return [
            match for row in soup.select(".row.partido")
            if (match := match_from(row, group, known_teams))
        ]

    def standings(self, group, round_date=""):
        html = self._card(group, "clasificacion", round_date)
        soup = BeautifulSoup(html, "html.parser")
        result = {}
        for row in soup.select("tr"):
            cells = row.select("td")
            if len(cells) < 10:
                continue
            team_id = query_id(cells[1].select_one("a"), "equipo")
            position, played = html_text(cells[0]), html_text(cells[3])
            values = [html_text(cells[i]) for i in (2, 4, 6, 8, 9)]
            if team_id and position.isdecimal() and played.isdecimal():
                entry = {"position": int(position), "played": int(played)}
                if all(value.lstrip("-").isdecimal() for value in values):
                    entry.update(zip(("points", "won", "lost", "for", "against"), map(int, values)))
                    entry["name"] = html_text(cells[1].select_one(".equipo"))
                    logo = cells[1].select_one("img[src]")
                    if logo:
                        entry["badge"] = logo["src"]
                result[group.team_key(team_id)] = entry
        return result
