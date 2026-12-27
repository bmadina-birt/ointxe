"""Cotejo local de una plantilla con identidades ya existentes.

Las lecturas son hipótesis. No se crean personas ni se reparten puntos.
"""

import re
import unicodedata
from collections import Counter, defaultdict
from dataclasses import dataclass
from uuid import UUID


@dataclass(frozen=True)
class Reading:
    row: int
    number: str
    strength: float
    second_number: str
    texts: tuple[str, ...]


def words(value):
    clean = "".join(
        c
        for c in unicodedata.normalize("NFD", value.upper())
        if not unicodedata.combining(c)
    )
    return re.findall("[A-Z0-9]+", clean)


def signatures(key):
    """Apellidos e inicial en las dos ordenaciones usadas en las actas."""
    parts = words(key)
    if len(parts) < 2 or len(parts[-1]) != 1:
        return set()
    surnames, first = parts[:-1], parts[-1]
    stems = {"".join(surnames), "".join(surnames[:-1])}
    if len(surnames[0]) > 3 or len(surnames) <= 2:
        stems.add(surnames[0])
    return {
        token
        for stem in stems
        if len(stem) >= 3
        for token in (stem, stem + first, first + stem)
    }


def similarity(a, b):
    # Longitud de la subsecuencia común, con memoria lineal.
    prev = [0] * (len(b) + 1)
    for x in a:
        row = [0]
        for j, y in enumerate(b):
            row.append(prev[j] + 1 if x == y else max(row[-1], prev[j + 1]))
        prev = row
    return round(200 * prev[-1] / (len(a) + len(b))) if a and b else 0


def rank(texts, people):
    # Filtros de la misma casilla, no observaciones independientes.
    tokens = ["".join(words(s)).translate(str.maketrans("0158", "OISB")) for s in texts]
    result = []
    for person, variants in people.items():
        scores = sorted(
            (
                max((similarity(s, v) for v in variants), default=0)
                if 4 <= len(s) <= 48
                else 0
                for s in tokens
            ),
            reverse=True,
        )
        if len(scores) >= 2:
            result.append((scores[0], scores[1], person))
    return sorted(result, reverse=True)


def number(value):
    if not isinstance(value, str) or not re.fullmatch(r"[0-9]{1,2}", value):
        return None
    # El cero y el doble cero pueden coexistir. La red de dígitos no los distingue.
    return str(int(value)) if int(value) > 0 else None


MIN_DIGIT = 0.90


def reference_index(game, references):
    spellings = defaultdict(set)
    worn = defaultdict(lambda: defaultdict(set))
    for ref in references:
        if (ref["season"], ref["team"]) != (game["season"], game["team"]) or ref.get(
            "paused"
        ):
            continue
        person = str(UUID(ref["person"]))
        for match, shirt, origin, disputed in ref["games"]:
            # El partido en estudio, los borradores y las actas manuscritas no
            # pueden corroborar su propia interpretación ni propagar un error.
            if (
                match == game["id"]
                or disputed is not False
                or origin not in ("digital", "feb", "fvb")
            ):
                continue
            spellings[person].update(signatures(ref["key"]))
            if number(shirt) is not None:
                worn[number(shirt)][person].add(match)
    return spellings, worn


def unique(picks):
    """Ante una colisión se descartan ambas filas, sin asignar por descarte."""
    counts = {
        field: Counter(p[field] for p in picks) for field in ("person", "number", "row")
    }
    return [p for p in picks if all(c[p[field]] == 1 for field, c in counts.items())]


def propose(game, references, readings, checked=None):
    """Propuestas ciegas al nombre que figura en la ficha de destino.

    checked es la lista opcional de dorsales cotejados en la propia foto,
    en el orden de las filas de papel, con None donde no sea legible.
    """
    people, worn = reference_index(game, references)
    if len(people) < 2:
        return []
    targets = defaultdict(list)
    for jersey in game["shirts"]:
        if number(jersey):
            targets[number(jersey)].append(jersey)
    observed = []
    for reading in readings:
        if checked is None:
            n = number(reading.number)
            if (
                not (MIN_DIGIT <= reading.strength <= 1)
                or number(reading.second_number) != n
            ):
                n = None
        else:
            n = (
                number(checked[reading.row - 1])
                if 0 < reading.row <= len(checked)
                else None
            )
        observed.append(n)
    counts = Counter(observed)
    rows = Counter(r.row for r in readings)
    picks = []
    for n, r in zip(observed, readings, strict=True):
        if (
            not n
            or r.row < 1
            or rows[r.row] != 1
            or counts[n] != 1
            or len(targets[n]) != 1
            or len(worn[n]) != 1
        ):
            continue
        ranked = rank(r.texts, people)
        if len(ranked) < 2:
            continue
        best, repeat, person = ranked[0]
        gap = best - ranked[1][0]
        history = len(worn[n].get(person, ()))
        if best < 60 or repeat < 50 or gap < 7 or history < 2:
            continue
        picks.append(
            {
                "row": r.row,
                "number": targets[n][0],
                "person": person,
                "score": best,
                "margin": gap,
                "history": history,
            }
        )
    return unique(picks)
