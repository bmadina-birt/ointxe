"""Cotejo privado y sin conexión. Produce propuestas, nunca escribe en el club."""

import argparse
import hashlib
import json
import os
import re
import sys
from collections import Counter
from pathlib import Path
from uuid import UUID

import cv2 as cv

from .hand_batch import atomic
from .importers import digits, lineup_ocr
from .importers.acta import MAX_PDF_BYTES
from .importers.lineup import number, propose


def key(item):
    game = item["game"]
    if not re.fullmatch("[a-f0-9]{64}", game["hash"]) or game["side"] not in (
        "home",
        "away",
    ):
        raise ValueError("Partido")
    checked = item.get("checked")
    if checked is not None and (
        not isinstance(checked, list)
        or any(n is not None and not re.fullmatch("[0-9]{1,2}", n) for n in checked)
    ):
        raise ValueError("Dorsales")
    values = [
        lineup_ocr.VERSION,
        digits.MODEL_HASH,
        lineup_ocr.NETWORK,
        lineup_ocr.DICTIONARY,
        item,
    ]
    return hashlib.sha256(
        json.dumps(values, sort_keys=True, separators=(",", ":")).encode()
    ).hexdigest()


def classify(game, proposals):
    # La solución de referencia solo interviene DESPUÉS del cotejo.
    known = {n: str(UUID(p)) for n, p in game["known"].items()}
    reserved = set(known.values()) | {str(UUID(p)) for p in game.get("reserved", [])}
    totals = Counter()
    proposals_new = []
    for row in proposals:
        n, person = row["number"], row["person"]
        if n in known:
            totals["aciertos" if known[n] == person else "errores"] += 1
        elif person in reserved or any(number(shirt) == number(n) for shirt in known):
            totals["ocupadas"] += 1
        else:
            proposals_new.append(row)
    return {"control": totals, "proposals": proposals_new}


def solve(item, source, model):
    game = item["game"]
    path = source / game["hash"]
    if path.is_symlink() or not path.is_file() or path.stat().st_size > MAX_PDF_BYTES:
        raise ValueError("Original")
    raw = path.read_bytes()
    if hashlib.sha256(raw).hexdigest() != game["hash"]:
        raise ValueError("Huella")
    checked = item.get("checked")
    readings = lineup_ocr.extract(raw, game["side"], model, checked)
    picks = propose(game, item["references"], readings, checked)
    return {
        "version": lineup_ocr.VERSION,
        "checked": checked is not None,
        "game": {
            k: game[k] for k in ("id", "team", "season", "hash", "revision", "side")
        },
        "read": len(readings),
        **classify(game, picks),
    }


def batch(items, source, dest, model):
    dest.mkdir(mode=0o700, parents=True, exist_ok=True)
    stats = Counter()
    for item in items:
        stats["actas"] += 1
        try:
            path = dest / (key(item) + ".json")
            if path.is_file() and not path.is_symlink():
                result = json.loads(path.read_bytes())
                stats["reutilizadas"] += 1
            else:
                result = solve(item, source, model)
                atomic(path, json.dumps(result, separators=(",", ":")).encode())
                stats["procesadas"] += 1
            stats["casillas"] += result["read"]
            stats["propuestas"] += len(result["proposals"])
            stats.update(result["control"])
        except Exception:  # noqa: BLE001
            # Tampoco enviar a los registros rutas, nombres o texto de errores OCR.
            stats["incidencias"] += 1
    return stats


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("originales", type=Path)
    parser.add_argument("cache", type=Path)
    parser.add_argument("modelo", type=Path)
    args = parser.parse_args()
    os.umask(0o077)
    cv.setNumThreads(1)
    items = json.load(sys.stdin)
    stats = batch(items, args.originales, args.cache, args.modelo)
    print(json.dumps(stats, sort_keys=True))
    return int(bool(stats["incidencias"] or stats["errores"]))


if __name__ == "__main__":
    sys.exit(main())
