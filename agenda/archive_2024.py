"""Calendario público 2024/25 a partir de grupos de Gisaski y cruces oficiales.

No adjuntar al calendario los enlaces a las actas, ni los datos originales de
Basketbasko. Los identificadores de esta edición no se reutilizan en otras.
"""

import re
from datetime import date

from .importers.acta import comparable_name
from .importers.gisaski import Group

CATEGORIES = {
    "2": "Senior Femenina 1ª División Gipuzkoa",
    "4": "Júnior Femenina Rendimiento",
    "7": "Cadete Masculina Rendimiento",
    "8": "Cadete Femenina Rendimiento",
    "9": "Infantil Haundi Masculina Participación",
    "10": "Infantil Haundi Femenina Participación",
    "13": "Mini Masculina Rendimiento",
    "14": "Mini Femenina Rendimiento",
    "20": "Euskal Kopa LF2",
    "21": "Tercera FEB Masculina",
    "23": "Primera División Masculina vasca",
    "37": "Liga Femenina 2",
    "152": "Liga Vasca Júnior Masculina",
    "153": "Liga Vasca Júnior Femenina",
    "154": "Liga Vasca Cadete Masculina",
    "165": "Júnior Masculina Participación",
    "171": "Infantil Masculina Rendimiento",
    "172": "Infantil Femenina Rendimiento",
    "174": "Senior Masculina 2ª División Gipuzkoa",
    "218": "Mini Femenina Enseñanza",
    "220": "Benjamín Masculina Enseñanza",
    "222": "Benjamín Mixto Enseñanza",
    "226": "Easo Kopa Infantil",
    "231": "Cadete 3x3 U17 Masculino",
    "232": "Cadete 3x3 U17 Femenino",
    "237": "Senior Femenino Veteranas",
}

# Cambios de referencia en copas, salto a Liga Vasca y jornadas de escuela.
EQUIVALENTS = {
    "27-561-314": "27-562-201",
    "27-561-283": "27-562-202",
    "27-561-292": "27-560-103",
    "27-561-320": "27-560-2410",
    "27-567-1049": "27-567-2379",
    "27-567-1047": "27-567-2378",
}
TITLES = {
    "27-562-201": CATEGORIES["37"],
    "27-562-202": CATEGORIES["21"],
    "27-560-103": CATEGORIES["153"],
    "27-560-518": "Infantil Txiki Femenina Participación",
    "27-584-77": "Infantil Femenina · Easo Kopa",
    "27-584-87": "Infantil Masculina · Easo Kopa",
    "27-584-98": "Infantil Masculina · Easo Kopa",
    "27-567-1050": "Benjamín Enseñanza",
}


def team_key(key):
    return "gisaski-" + EQUIVALENTS.get(key, key) if key else ""


def align(games, official):
    """Solo aplicar una fecha distinta con coincidencia inequívoca en ambos sentidos."""
    found = {}
    for row in official:
        options = [
            g
            for g in games
            if g[row["side"] + "_key"] == row["team"]
            and [g["home_score"], g["away_score"]] == row["score"]
            and abs(
                (date.fromisoformat(g["date"]) - date.fromisoformat(row["day"])).days
            )
            <= 3
            and all(
                comparable_name(g[s + "_name"]) == comparable_name(row[s])
                for s in ("home", "away")
            )
        ]
        if len(options) != 1 or options[0]["external_id"] in found:
            raise ValueError("Revisar el cruce entre federaciones")
        found[options[0]["external_id"]] = row
    return found


def calendar(groups, official, updated):
    blocks = [b for b in groups if b["matches"]]
    fixtures = [m for b in blocks for m in b["matches"]]
    matches = align(fixtures, official)
    games, teams, competitions, stages = [], {}, {}, {}
    for block in blocks:
        group = Group(**block["g"])
        if group.season != "27":
            raise ValueError("Grupo de otra temporada")
        ref, cat = group.reference, group.category
        code = f"27-{ref}-{cat}"
        stage = f"gis-{code}-{group.group}"
        name = group.group_name
        title = CATEGORIES[cat]
        url = block["matches"][0]["source_url"]
        if ref == "562":
            stage = {"37": "2024-feb-lf2-b", "21": "2024-feb-tercera-aa"}[cat]
            name = (
                "Liga regular · Grupo B"
                if cat == "37"
                else "Liga regular · Conferencia A · AA"
            )
        if ref == "561" and cat == "21":
            title = "Euskal Kopa Tercera FEB"
        if cat == "10" and "TXIKI" in name:
            title = TITLES["27-560-518"]
            code += "-txiki"
        comp = "comp-" + code
        cup = bool(re.search("kopa|copa", name, re.IGNORECASE))
        organizer = {"562": "FEB", "561": "Basketbasko"}.get(ref, "Gisaski")
        competitions.setdefault(
            comp,
            {"name": title, "organizer": organizer, "cup": "", "url": url, "rules": []},
        )
        entries = {}
        for m in block["matches"]:
            other = matches.get(m["external_id"])
            key = "gisaski-" + m["external_id"]
            day, hour, source = m["date"], m["time"] or "", m["source_url"]
            if other:
                day, hour = other["day"], other["hour"]
                if ref == "562":
                    key = other["id"]
                    if not re.fullmatch(r"feb-\d+", key):
                        raise ValueError("Partido FEB incorrecto")
                    source = "https://baloncestoenvivo.feb.es/partido/" + key[4:]
            if not "2024-07-01" <= day < "2025-07-01" or (ref == "562" and not other):
                raise ValueError("Encuentro fuera de temporada o sin cruce FEB")
            for side in ("home", "away"):
                raw = m[side + "_key"]
                if not raw:
                    continue
                code_id = EQUIVALENTS.get(raw, raw)
                team = team_key(raw)
                entries[raw] = team
                team_data = teams.setdefault(
                    team,
                    {
                        "name": m[side + "_name"],
                        "category": TITLES.get(code_id, title),
                        "pilot": code_id == "27-562-201",
                        "entries": [],
                    },
                )
                if raw == code_id:
                    team_data["name"] = m[side + "_name"]
            games.append(
                {
                    "id": key,
                    "stage": stage,
                    "day": day,
                    "hour": hour,
                    "round": m["round_label"],
                    "home": m["home_name"],
                    "away": m["away_name"],
                    "homeId": team_key(m["home_key"]),
                    "awayId": team_key(m["away_key"]),
                    "venue": m["venue"] or "",
                    "town": m["town"] or "",
                    "score": [m["home_score"], m["away_score"]]
                    if m["home_score"] is not None
                    else None,
                    "status": m["status"],
                    "source": source,
                }
            )
        table = block["table"]
        for raw, team in entries.items():
            row = table.get(raw, {})
            teams[team]["entries"].append(
                {
                    "stage": stage,
                    "position": row.get("position"),
                    "played": row.get("played"),
                    "outlook": "",
                }
            )
        rows = []
        for raw, r in table.items():
            row = {
                k: r.get(k)
                for k in (
                    "name",
                    "position",
                    "played",
                    "won",
                    "lost",
                    "for",
                    "against",
                    "points",
                )
            }
            row["club"] = entries.get(raw)
            if r.get("badge"):
                row["badge"] = r["badge"]
            rows.append(row)
        stages[stage] = {
            "name": name,
            "kind": "cup" if cup else "league",
            "competition": comp,
            "url": url,
            "updated": updated,
            "table": sorted(rows, key=lambda r: r["position"] or 999),
        }
    if len({g["id"] for g in games}) != len(games):
        raise ValueError("Encuentros duplicados")
    games.sort(key=lambda g: (g["day"], g["hour"] or "99", g["id"]))
    last = {g["stage"]: g["day"] for g in games}
    for team in teams.values():
        team["entries"].sort(key=lambda e: last[e["stage"]], reverse=True)
    return {
        "season": "2024/25",
        "version": 1,
        "updated": updated,
        "teams": teams,
        "competitions": competitions,
        "stages": stages,
        "games": games,
    }
