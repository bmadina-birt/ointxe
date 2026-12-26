"""Inventario de solo lectura previo a abrir el archivo 2024/25."""

import json
from collections import Counter

import httpx

from .importers.gisaski import Gisaski

# Los códigos de este catálogo de Gisaski son propios de la temporada 27.
REFERENCES = (
    "562",
    "561",
    "579",
    "560",
    "567",
    "584",
    "586",
    "585",
    "572",
    "580",
    "588",
    "578",
)
# Júnior femenino y los tres equipos Ointxe de la Easo Kopa sin escudo en algunas fases.
KNOWN = frozenset({"27-560-103", "27-584-87", "27-584-98", "27-584-77"})


def inventory(site):
    seen = {}
    counts = Counter()
    sources = Counter()
    for ref in REFERENCES:
        for group in site.groups("27", ref):
            counts["grupos"] += 1
            rows = site.matches(
                group, known_teams=KNOWN, refresh_existing=ref in {"560", "584"}
            )
            for match in rows:
                # Dos encuentros de 3x3 pueden repetir rival y fecha.
                key = match["external_id"]
                fingerprint = tuple(
                    match[k]
                    for k in (
                        "date",
                        "home_name",
                        "away_name",
                        "home_score",
                        "away_score",
                    )
                )
                if key in seen:
                    if seen[key] != fingerprint:
                        raise ValueError(
                            "Un partido tiene datos contradictorios entre grupos"
                        )
                    continue
                seen[key] = fingerprint
                if not "2024-07-01" <= match["date"] < "2025-07-01":
                    raise ValueError("Un partido queda fuera de 2024/25")
                sources[ref] += 1
                scored = (
                    match["home_score"] is not None and match["away_score"] is not None
                )
                counts["con_marcador" if scored else "sin_marcador"] += 1
                if "3x3" in group.category_name.lower():
                    counts["3x3"] += 1
                elif scored:
                    counts["con_marcador_5x5"] += 1
                    if match["acta_url"]:
                        counts["con_enlace_5x5"] += 1
    # Nunca devolver enlaces, fichas individuales ni originales.
    return {
        "temporada": "2024/25",
        "candidatos": len(seen),
        "referencias": dict(sources),
        **counts,
    }


if __name__ == "__main__":
    with httpx.Client(timeout=35, headers={"User-Agent": "OintxeAgenda/0.1"}) as client:
        print(json.dumps(inventory(Gisaski(client)), ensure_ascii=False))
