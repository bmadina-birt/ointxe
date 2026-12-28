"""Preparar transcripciones cotejadas de Gisaski 2025/26 para import_paper.sql."""

import argparse
import hashlib
import json
import os
import re
import sys
from pathlib import Path
from uuid import UUID

from .importers.acta import MAX_PDF_BYTES
from .importers.tally import tally


class ReviewError(ValueError):
    """Error que solo contiene la posición del acta en el lote."""


def prepare(item, source):
    game = item["game"]
    score = game["score"]
    digest = game["hash"]
    if (
        item["reviewed"] is not True
        or game["season"] != "2025/26"
        or not re.fullmatch(r"gisaski-[0-9]+", game["id"])
        or not re.fullmatch(r"gisaski-[0-9]+-[0-9]+-[0-9]+", game["team"])
        or not re.fullmatch("[0-9a-f]{64}", digest)
        or game["side"] not in ("home", "away")
        or not isinstance(score, list)
        or len(score) != 2
        or not all(type(v) is int and 0 <= v <= 200 for v in score)
    ):
        raise ValueError("Partido")

    original = source / digest
    if (
        original.is_symlink()
        or not original.is_file()
        or not 0 < original.stat().st_size <= MAX_PDF_BYTES
    ):
        raise ValueError("Original")
    raw = original.read_bytes()
    if hashlib.sha256(raw).hexdigest() != digest:
        raise ValueError("Original")

    home = game["side"] == "home"
    marks, stops, roster = item["marks"], item["checkpoints"], item["roster"]
    if (
        not all(isinstance(v, list) for v in (marks, stops, roster))
        or not 1 <= len(roster) <= 18
        or not all(isinstance(row, list) and len(row) == 2 for row in marks + roster)
    ):
        raise ValueError("Formato de la transcripción")
    totals = tally(marks, score[0 if home else 1], checkpoints=stops)

    # El nombre lo recupera PostgreSQL de una ficha digital del mismo equipo.
    # No se acepta texto de OCR en lugar de un UUID.
    shirts = {}
    seen = set()
    for number, person in roster:
        if not re.fullmatch(r"0|00|[1-9][0-9]{0,2}", number) or number in shirts:
            raise ValueError("Dorsal")
        if person is not None:
            if (
                not isinstance(person, str)
                or str(UUID(person)) != person
                or person in seen
            ):
                raise ValueError("Identidad")
            seen.add(person)
        shirts[number] = person
    if totals.keys() - shirts.keys():
        raise ValueError("Dorsal sin fila en el acta")

    result = {
        "game_id": game["id"],
        "team_id": game["team"],
        "hash": digest,
        "at_home": home,
        "hs": score[0],
        "vs": score[1],
        "pencil": marks,
        "shirts": list(shirts),
        "stops": stops,
        "players": [
            [n, totals[n], shirts[n]] for n in sorted(totals, key=lambda n: (int(n), n))
        ],
    }
    if "reversedScore" in item:
        # La inversión se confirma por la cabecera y los dos tanteos. Nunca se
        # intenta intercambiar los equipos para hacer que cuadren los puntos.
        reverse = item["reversedScore"]
        if (
            reverse != score[::-1]
            or score[0] == score[1]
            or not all(type(v) is int for v in reverse)
        ):
            raise ValueError("Orden de los equipos")
        from .importers.hand import extract

        physical = game | {"side": "away" if home else "home", "score": reverse}
        guide = extract(raw, physical)
        if not guide or not guide["bands"]:
            raise ValueError("No se ha podido situar la columna correcta")
        result["swapped_bands"] = guide["bands"]
    if "columns" in item:
        if "reversedScore" in item:
            raise ValueError("Dos correcciones para la misma guía")
        from .importers.hand import reviewed_bands

        result["aligned_bands"] = reviewed_bands(raw, game, item["columns"])
    return result


def batch(items, source):
    if not isinstance(items, list) or not items:
        raise ValueError("Lote vacío")
    rows = []
    matches = set()
    for pos, item in enumerate(items, start=1):
        try:
            row = prepare(item, source)
            key = row["game_id"], row["team_id"]
            if key in matches:
                raise ValueError("Partido duplicado")
            matches.add(key)
            rows.append(row)
        except (KeyError, OSError, TypeError, ValueError) as error:
            # No incluir los valores del manifiesto en la consola.
            raise ReviewError(f"Revisar la ficha {pos}") from error
    return rows


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("originales", type=Path)
    parser.add_argument("salida", type=Path)
    args = parser.parse_args()
    os.umask(0o077)
    try:
        items = json.load(sys.stdin)
        rows = batch(items, args.originales)
        # Una línea JSON completa, sin rutas ni nombres, para COPY FROM pstdin.
        data = json.dumps(rows, separators=(",", ":"), allow_nan=False)
        with args.salida.open("x", encoding="ascii") as output:
            output.write(data + "\n")
    except ReviewError as error:
        print(error, file=sys.stderr)
        return 1
    except (ValueError, OSError, RecursionError):
        print(
            "No se pudo preparar el lote. Revisa la entrada y usa una salida nueva.",
            file=sys.stderr,
        )
        return 1
    players = [player for row in rows for player in row["players"]]
    print(
        json.dumps(
            {
                "fichas": len(rows),
                "filas": len(players),
                "puntos": sum(p[1] for p in players),
                "atribuidos": sum(p[1] for p in players if p[2]),
            }
        )
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
