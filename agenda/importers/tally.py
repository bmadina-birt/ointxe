"""Control del tanteo manuscrito sin completar huecos ni inventar tiros o ausencias."""

import re
import unicodedata
from collections import Counter


def tally(marks, goal, *, checkpoints=()):
    if type(goal) is not int or not 1 <= goal <= 200:
        raise ValueError("Marcador fuera de rango")
    by_shirt = Counter()
    seen = set()
    previous = 0
    for number, total in marks:
        if not isinstance(number, str) or not re.fullmatch(r"[0-9]{1,3}", number):
            raise ValueError("Dorsal inválido")
        if type(total) is not int or not 1 <= total - previous <= 3:
            raise ValueError("Revisar el salto en el tanteo")
        by_shirt[number] += total - previous
        previous = total
        seen.add(total)
    if len(by_shirt) > 18 or previous != goal:
        raise ValueError("El tanteo no cuadra con el marcador")
    # El cierre de un cuarto no puede caer dentro de una canasta.
    last = 0
    for n in checkpoints:
        if type(n) is not int or n < last or (n and n not in seen):
            raise ValueError("El tanteo no cuadra con los parciales")
        last = n
    return by_shirt


def reviewed_lines(marks, goal, roster, *, checkpoints=(), entered=()):
    """Usar únicamente filas contrastadas en la plantilla del propio partido.

    roster contiene (dorsal, UUID, nombre) o (dorsal, None, None). Para
    contar un cero hace falta que conste la entrada en pista (entered).
    """
    points = tally(marks, goal, checkpoints=checkpoints)
    found, ids, names = {}, set(), set()
    for number, player_id, name in roster:
        if number in found or bool(player_id) != bool(name):
            raise ValueError("Fila ambigua")
        if name:
            key = re.sub(
                "[^a-z0-9]+",
                " ",
                "".join(
                    c
                    for c in unicodedata.normalize("NFD", name.lower())
                    if not unicodedata.combining(c)
                ),
            ).strip()
            if (
                not key
                or name.strip().startswith("#")
                or player_id in ids
                or key in names
            ):
                raise ValueError("Identidad ambigua")
            ids.add(player_id)
            names.add(key)
        found[number] = name
    participants = points.keys() | set(entered)
    if participants - found.keys():
        raise ValueError("Un dorsal no consta en la plantilla")
    return [
        {
            "number": n,
            "name": found[n] or "#" + n,
            "played": True,
            "started": None,
            "points": points[n],
            "free_throws": None,
            "twos": None,
            "threes": None,
            "fouls": None,
        }
        for n in sorted(participants, key=lambda s: (int(s), s))
    ]
