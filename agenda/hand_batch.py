"""Lotes de actas privadas ya descargadas. Solo se imprimen recuentos."""

import argparse
import hashlib
import json
import os
import re
import sys
import tempfile
from collections import Counter
from pathlib import Path

import cv2 as cv
import numpy as np

from .importers import digits, hand
from .importers.acta import MAX_PDF_BYTES
from .sync_club import HAND_VERSION


def atomic(path, data):
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as tmp:
        tmp.write(data)
    Path(tmp.name).replace(path)


def key(item):
    digest = item["hash"]
    if not isinstance(digest, str) or not re.fullmatch("[a-f0-9]{64}", digest):
        raise ValueError("Huella")
    if (
        item["side"] not in ("home", "away")
        or not isinstance(item["score"], list)
        or len(item["score"]) != 2
        or not all(type(v) is int and 0 <= v <= 200 for v in item["score"])
    ):
        raise ValueError("Partido")
    # El directorio pertenece al operador. No se admiten rutas del manifiesto.
    values = [
        digest,
        item["side"],
        item["score"],
        item.get("stamp"),
        HAND_VERSION,
        digits.MODEL_HASH,
    ]
    return hashlib.sha256(
        json.dumps(values, separators=(",", ":")).encode()
    ).hexdigest()


def proof(guide, view, *, all_rows=False):
    """Hoja de control privada. El recorte siempre muestra el orden físico."""
    crops, idx = view
    rows = guide["draft"]["rows"]
    positions = {tuple(map(int, v)): j for j, v in enumerate(idx)}
    marks = {}
    selected = set()
    last = 0
    for block, y, shirt, total, a, b in rows:
        j = positions[block, y]
        gap = total is None or last is None or total - last > 3
        last = total
        marks[j] = (shirt, total, gap or min(a, b) < 980)
        if all_rows or marks[j][2]:
            selected.add(j)
            if (shirt is None or gap) and j and idx[j - 1, 0] == block:
                selected.add(j - 1)
    if all_rows:
        # Incluir también casillas que el detector pudo pasar por alto.
        for j, (block, y) in enumerate(idx):
            if 190 <= y <= 1110 and block <= max(row[0] for row in rows):
                selected.add(j)
    if not selected:
        return None
    h, w = 24, 140
    tile = np.full(
        (h * min(28, len(selected)), w * ((len(selected) + 27) // 28), 3), 249, "u1"
    )
    for number, j in enumerate(sorted(selected)):
        x, y = number // 28 * w, number % 28 * h
        patch = crops[j].transpose(1, 0, 2).reshape(24, 64)
        tile[y : y + h, x : x + 64] = 255 - patch[:, :, None]
        shirt, total, weak = marks.get(j, (None, None, True))
        text = f"{idx[j, 0] + 1}.{j + 1}"
        cv.putText(
            tile,
            text,
            (x + 66, y + 9),
            cv.FONT_HERSHEY_SIMPLEX,
            0.29,
            (99, 99, 99),
            1,
            cv.LINE_AA,
        )
        if j in marks:
            tag = f"{shirt or '?'}/{total or '?'}"
            cv.putText(
                tile,
                tag,
                (x + 66, y + 22),
                cv.FONT_HERSHEY_DUPLEX,
                0.39,
                (24, 48, 150) if weak else (43, 87, 27),
                1,
                cv.LINE_AA,
            )
    return cv.imencode(".png", tile)[1].tobytes()


def compact(view):
    """Tres columnas físicas completas, incluso donde el OCR no vio anotaciones."""
    from .importers.lineup_ocr import LAYOUTS, roster_grid

    if view is None:
        return None
    image, mask, x, ys, p, side = view
    light = cv.GaussianBlur(image, (39, 39), 7).astype("f")
    gray = np.uint8(255 - np.clip((light - image) * 2.5, 0, 255))
    yy = np.linspace(128, 1170, 900, dtype="f")[:, None]
    parts = []

    def edge(k):
        # La plantilla ancla dos bloques. El tercero prolonga el mismo paso.
        pos = p[:, k] if k <= 10 else p[:, 10] + (k - 10) * (p[:, 10] - p[:, 0]) / 10
        return digits.track(ys, pos, yy)

    for offset in (0, 5, 10):
        start = offset + 3 * side
        left, right = edge(start), edge(start + 2)
        xx = left - 1 + (right - left + 2) * np.linspace(0, 1, 56, dtype="f")
        parts.append(
            cv.remap(
                gray, xx, np.broadcast_to(yy, xx.shape), cv.INTER_CUBIC, borderValue=255
            )
        )
        parts.append(np.full((len(yy), 2), 190, "u1"))

    # Mostrar la columna de dorsales sin leer nombres ni recortar por número
    # de jugadores detectados. Algunos impresos tienen una fila extra.
    strip = np.full((len(yy), 44), 255, "u1")
    grid = roster_grid(mask, x, ys, p, ("home", "away")[side])
    if grid is not None:
        m, fit, _ = grid
        _, layout, top, step, offset, scale, slope = fit
        w = m.shape[1] - 16
        l, r = (w + offset - scale * k for k in LAYOUTS[layout][1][2:])
        xx = np.linspace(l - 2, r + 2, strip.shape[1], dtype="f")[None, :]
        rows = np.linspace(top - step, top + 13 * step, 392, dtype="f")[:, None]
        rows = rows + (xx + 146 - w) * slope
        strip[: len(rows)] = 255 - cv.remap(
            np.uint8(m * 80), np.broadcast_to(xx, rows.shape), rows, cv.INTER_LINEAR
        )
    else:
        cv.putText(strip, "?", (12, 24), cv.FONT_HERSHEY_SIMPLEX, 0.7, 80)
    return cv.imencode(".png", np.hstack([*parts, strip]))[1].tobytes()


def batch(items, source, dest, mode="none"):
    dest.mkdir(mode=0o700, parents=True, exist_ok=True)
    stats = Counter()
    for item in items:
        stats["total"] += 1
        try:
            slug = key(item)
            saved = dest / (slug + ".json")
            tile = dest / (slug + "-" + mode + ".png")
            row = json.loads(saved.read_bytes()) if saved.is_file() else None
            if row and (
                mode == "none"
                or (mode != "compact" and not row.get("draft"))
                or tile.is_file()
                or mode in row.get("empty", [])
            ):
                stats["reutilizadas"] += 1
            else:
                path = source / item["hash"]
                if (
                    path.is_symlink()
                    or not path.is_file()
                    or path.stat().st_size > MAX_PDF_BYTES
                ):
                    raise ValueError("Entrada")
                raw = path.read_bytes()
                if hashlib.sha256(raw).hexdigest() != item["hash"]:
                    raise ValueError("Huella")
                review = "grid" if mode == "compact" else mode != "none"
                row, view = hand.analyze(raw, item, review=review)
                row = row or {}
                if mode == "compact" or (mode != "none" and row.get("draft")):
                    image = (
                        compact(view)
                        if mode == "compact"
                        else proof(row, view, all_rows=mode == "all")
                    )
                    if image is None:
                        row["empty"] = [mode]
                    else:
                        atomic(tile, image)
                        stats["laminas"] += 1
                row["version"] = HAND_VERSION
                atomic(saved, json.dumps(row, separators=(",", ":")).encode())
                stats["procesadas"] += 1
            if row.get("draft"):
                stats["borradores"] += 1
                stats["parejas"] += sum(
                    u is not None and n is not None
                    for _, _, u, n, _, _ in row["draft"]["rows"]
                )
            else:
                stats["sin_lectura"] += 1
        except (ValueError, TypeError, KeyError, OSError, cv.error, IndexError):
            stats["errores"] += 1
    return stats


def priority(guide, goal):
    """Priorizar una progresión con pocas lagunas. Nunca certifica exactitud."""
    rows = (guide.get("draft") or {}).get("rows", [])
    if not rows:
        return None
    weight = 0
    prev = 0
    for _, _, shirt, n, a, b in rows:
        if (
            shirt is not None
            and n is not None
            and prev is not None
            and 1 <= n - prev <= 3
        ):
            weight += min(a, b) / 1000
        prev = n
    return (prev == goal, weight / len(rows))


def shortlist(items, dest, limit):
    ranking = {}
    for item in items:
        try:
            slug = key(item)
            cached = json.loads((dest / (slug + ".json")).read_bytes())
            goal = item["score"][int(item["side"] == "away")]
            score = priority(cached, goal)
            if score is not None:
                ranking[slug] = (score, item)
        except (ValueError, TypeError, KeyError, OSError, IndexError):
            continue
    chosen = sorted(ranking.values(), key=lambda entry: entry[0], reverse=True)
    return [item for _, item in chosen[:limit]]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("originales", type=Path)
    parser.add_argument("salida", type=Path)
    parser.add_argument(
        "--laminas", choices=["none", "doubts", "all", "compact"], default="none"
    )
    parser.add_argument(
        "--limite", type=int, help="Priorizar hasta N actas para las láminas"
    )
    args = parser.parse_args()
    if args.limite is not None and (args.limite < 1 or args.laminas == "none"):
        parser.error("--limite requiere un entero positivo y --laminas")
    os.umask(0o077)
    cv.setNumThreads(1)
    digits.model()
    items = json.load(sys.stdin)
    if args.limite:
        stats = batch(items, args.originales, args.salida)
        chosen = shortlist(items, args.salida, args.limite)
        review = batch(chosen, args.originales, args.salida, args.laminas)
        stats["seleccionadas"] = len(chosen)
        stats["laminas"] = review["laminas"]
        stats["errores"] += review["errores"]
    else:
        stats = batch(items, args.originales, args.salida, args.laminas)
    print(json.dumps(dict(stats)))
    return int(bool(stats["errores"]))


if __name__ == "__main__":
    sys.exit(main())
