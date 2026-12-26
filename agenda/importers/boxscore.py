"""Estadísticas de partido de la FEB. Solo procesa las líneas de Ointxe."""

import re

from bs4 import BeautifulSoup
from .acta import comparable_name
from .gisaski import html_text, local_date

FIELDS = (
    "I D JUGADOR MIN PT T2 T3 TC TL RO RD RT AS BR BP TF TC MT FC FR VA +/-"
).split()


def line(cells):
    text = [html_text(c) for c in cells]
    if len(text) != len(FIELDS) or not text[1].isdecimal() or not text[2]:
        raise ValueError("fila")
    clock = re.fullmatch(r"(\d{1,3}):([0-5]\d)", text[3] or "00:00")
    if not clock:
        raise ValueError("minutos")
    seconds = int(clock[1]) * 60 + int(clock[2])
    start = bool(cells[0].select_one("img,svg,i") or text[0].strip(" -"))
    box = {"seconds": seconds}
    row = dict(
        number=text[1],
        name=text[2],
        played=seconds > 0 or start,
        started=start,
        points=int(text[4] or 0),
        fouls=int(text[18] or 0),
        box=box,
    )
    for i, made, attempts in (
        (5, "twos", "twoAttempts"),
        (6, "threes", "threeAttempts"),
        (8, "free_throws", "ftAttempts"),
    ):
        shot = re.match(r"(\d+)\s*/\s*(\d+)", text[i] or "0/0")
        if not shot or int(shot[1]) > int(shot[2]):
            raise ValueError("tiros")
        row[made], box[attempts] = map(int, shot.groups())
    for i, key in enumerate(
        (
            "offensive",
            "defensive",
            "rebounds",
            "assists",
            "steals",
            "turnovers",
            "blocks",
            "against",
        ),
        9,
    ):
        box[key] = int(text[i] or 0)
    box.update(
        received=int(text[19] or 0),
        rating=int(text[20] or 0),
        plusMinus=int(text[21]) if text[21] and text[21] != "-" else None,
    )
    if row["points"] != 2 * row["twos"] + 3 * row["threes"] + row["free_throws"]:
        raise ValueError("tiros")
    return row


def extract(game, html):
    soup = BeautifulSoup(html, "html.parser")
    day = local_date(html_text(soup.select_one("div.fecha")))
    if not day or day.isoformat() != game["day"]:
        return {"status": "date"}
    tables = []
    for table in soup.select("table"):
        rows = [
            r.find_all(["td", "th"], recursive=False)
            for r in table.select("tr")
            if r.find_parent("table") == table
        ]
        for j, cells in enumerate(rows):
            heads = [html_text(c).upper() for c in cells]
            if len(heads) == 22 and heads[3:21] == FIELDS[3:21]:
                tables.append((table, rows[j + 1 :]))
                break
    if len(tables) != 2:
        raise ValueError("tabla")
    for (table, _), side in zip(tables, ("home", "away")):
        heading = table.find_previous(["h1", "h2", "h3", "h4"])
        if not heading or comparable_name(html_text(heading)) != comparable_name(
            game[side]
        ):
            return {"status": "teams"}
    # El texto público de la ficha incluye "1º C 23/24", ..., seguido de las prórrogas.
    pairs = re.findall(
        r"\b(?:\d+\s*[º°ªo]?\s*(?:C|PR?|Prórroga)|Pro\.\s*\d+\s+)\s*(\d+)\s*/\s*(\d+)",
        html_text(soup),
        re.I,
    )
    periods = [tuple(map(int, p)) for p in pairs]
    if len(periods) > 5:
        periods = periods[:4] + [tuple(map(sum, zip(*periods[4:])))]
    if len(periods) < 4 or list(map(sum, zip(*periods))) != game["score"]:
        raise ValueError("parciales")
    index = int(game["side"] == "away")
    players = [
        line(row)
        for row in tables[index][1]
        if len(row) > 2 and html_text(row[1]).isdecimal()
    ]
    if sum(p["points"] for p in players) != game["score"][index]:
        return {"status": "score"}
    if not any(p["started"] for p in players):
        for p in players:
            p["started"] = None
    return dict(status="feb", players=players, periods=periods)
