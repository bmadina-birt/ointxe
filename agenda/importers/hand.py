"""Lector de la cuadrícula del tanteo manuscrito. No reconoce nombres ni licencias."""

import hashlib
import os
from functools import lru_cache
from io import BytesIO
from itertools import pairwise
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageOps

from .tally import tally


def ink(a):
    b = cv2.GaussianBlur(a.astype("float32"), (3, 3), 0.65)
    c = cv2.GaussianBlur(b, (17, 17), 2.6) - b
    return np.clip(c / np.maximum(cv2.GaussianBlur(np.abs(c), (51, 51), 9), 2), 0, 3)


def vertical(mask, y):
    crop = mask[y - 40 : y + 41]
    grid = np.arange(mask.shape[1], dtype=np.float32)[None, :]
    rows = np.arange(len(crop), dtype=np.float32)[:, None]
    aa = np.arange(-6, 7, dtype=np.float32) / 45
    profiles = np.array(
        [
            cv2.remap(
                crop,
                grid + (rows - 40) * t,
                np.broadcast_to(rows, crop.shape),
                cv2.INTER_LINEAR,
            ).mean(0)
            for t in aa
        ]
    )
    return profiles.max(0)


def anchor(img, mask, y):
    # Buscar dos bloques contiguos con cinco columnas, una línea gruesa
    # a la izquierda y una columna de minutos sombreada en el centro.
    w = mask.shape[1]
    strength = vertical(mask, y)
    smoothed = cv2.GaussianBlur(strength[:, None], (1, 7), 1).ravel()
    dx = np.arange(11, 28, 0.125, dtype=np.float32)
    starts = np.arange(int(w * 0.33), int(w * 0.565))
    x0 = np.repeat(starts, len(dx))
    step = np.tile(dx, len(starts))
    keep = (
        (x0 + step * 11 < w)
        & (x0 + step * 20 < 1.135 * w)
        & (x0 + step * 25 > 0.76 * w)
    )
    x0, step = x0[keep], step[keep]
    k = np.arange(11)
    grid = x0[:, None] + step[:, None] * k
    indices = grid.round().astype(int)
    scores = smoothed[indices]
    # Sombras de fondo lentas respecto al paso de la cuadrícula.
    back = np.percentile(img[y - 28 : y + 28], 78, axis=0).astype(np.float32)
    back = cv2.GaussianBlur(back[:, None], (1, 7), 1.2).ravel()

    def center(d):
        return back[np.round(x0 + step * d).astype(int)]

    band = sum(
        np.clip(((center(j + 1.5) + center(j + 3.5)) / 2 - center(j + 2.5)) / 23, -1, 1)
        for j in (0, 5)
    )
    # El comienzo se distingue del segundo bloque por el extremo izquierdo y las líneas de la plantilla.
    prior = cv2.dilate(smoothed[:, None], np.ones((9, 1), np.uint8)).ravel()[
        np.clip(np.round(x0 - step * 5).astype(int), 0, w - 1)
    ]
    v = (
        scores.sum(1)
        + 3 * scores[:, 0]
        + 0.9 * scores[:, 5]
        + 0.35 * scores[:, 10]
        + band * 1.55
        - np.abs(x0 / w - 0.428) * 30
        - np.maximum(0, x0 / w - 0.482) * 40
        - 1.6 * prior
        - np.maximum(0, (x0 + step * np.where(step < 19, 25, 20)) / w - 1.025) * 24
    )
    idx = v.argmax()
    x, d = float(x0[idx]), float(step[idx])
    if x / w > 0.48 and x - 5 * d > 0.349 * w:
        guess = round(x - 5 * d)
        j = guess + smoothed[guess - 8 : guess + 9].argmax() - 8
        if smoothed[j] > 1.05:
            d = (x + 5 * d - j) / 10
            x = float(j)
    return x, d, float(v[idx])


def follow(mask, y0, x0, step):
    w = mask.shape[1]
    ys = np.arange(y0 - 13 * 32, y0 + 15 * 32, 32)
    pos = np.zeros((len(ys), 11))
    for direction in [-1, 1]:
        prev = x0 + step * np.arange(11)
        speed = np.zeros(11)
        for i in range(13, len(ys) if direction > 0 else -1, direction):
            strength = vertical(mask, ys[i])
            grid = prev + speed
            ix = np.clip(
                np.round(grid).astype(int)[:, None] + np.arange(-6, 7), 0, w - 1
            )
            merit = strength[ix] - 0.048 * (ix - grid[:, None]) ** 2
            picked = ix[np.arange(len(ix)), merit.argmax(1)]
            d = np.median(picked - grid)
            picked = np.where(
                (np.abs(picked - grid - d) > 3.6) | (merit.max(1) < 0.70),
                grid + d,
                picked,
            )
            fit = np.polyval(np.polyfit(np.arange(11), picked, 1), np.arange(11))
            picked = np.where(np.abs(fit - picked) > 3.75, fit, picked)
            pos[i] = picked
            speed = 0.3 * speed + 0.7 * np.median(picked - prev)
            prev = picked
    return ys, pos


def page(raw):
    if raw.startswith(b"%PDF"):
        import pypdfium2 as pdfium

        with pdfium.PdfDocument(raw) as document:
            first = document[0]
            w, h = first.get_size()
            if not (w > 0 and h > 0 and 0.48 < w / h < 0.91):
                raise ValueError("página")
            a = first.render(scale=1280 / h).to_pil().convert("L")
    else:
        with Image.open(BytesIO(raw)) as file:
            if (
                file.format not in ("JPEG", "PNG")
                or file.width * file.height > 16_000_000
            ):
                raise ValueError("formato")
            a = ImageOps.exif_transpose(file).convert("L")
    w, h = a.size
    if h < 760 or not 0.48 < w / h < 0.91:
        raise ValueError("resolución")
    return cv2.resize(
        np.asarray(a), (int(w * 1280 / h), 1280), interpolation=cv2.INTER_AREA
    )


# Entrenamiento local solo con cifras de ejemplo de OpenCV. Las imágenes de actas no entrenan el modelo.
DIGITS = "60c917758ef97cc090f35cd8e293e4de691ef942847da0ff80dedab33d57c662"


def glyph(crop):
    yy, xx = np.where(crop > 75)
    if len(xx) < 4:
        return None
    digit = crop[yy.min() : yy.max() + 1, xx.min() : xx.max() + 1]
    h, w = digit.shape
    scale = 16 / max(h, w)
    h, w = max(1, round(h * scale)), max(1, round(w * scale))
    cell = np.zeros((20, 20), np.uint8)
    y, x = (20 - h) // 2, (20 - w) // 2
    cell[y : y + h, x : x + w] = cv2.resize(digit, (w, h))
    return cv2.GaussianBlur(cell, (3, 3), 0.75)


@lru_cache(1)
def model():
    path = os.getenv("OINTXE_DIGITS")
    if not path or not Path(path).is_file():
        return None
    raw = Path(path).read_bytes()
    if hashlib.sha256(raw).hexdigest() != DIGITS:
        return None
    sheet = cv2.imdecode(np.frombuffer(raw, np.uint8), 0)
    cells = sheet.reshape(50, 20, 100, 20).transpose(0, 2, 1, 3).reshape(-1, 20, 20)
    labels, features = [], []
    for i, cell in enumerate(cells):
        digit = glyph(cell)
        if digit is None:
            continue
        labels.append(i // 500)
        features.append(digit.reshape(-1))
    knn = cv2.ml.KNearest_create()
    knn.train(np.float32(features), cv2.ml.ROW_SAMPLE, np.float32(labels))
    return knn


def recognize(crop, knn):
    # Separar cifras por el valle de tinta, conservando el cero inicial de un dorsal.
    binary = (crop > 88).astype(np.uint8) * 255
    n, labels, stats, _ = cv2.connectedComponentsWithStats(binary)
    for k in range(1, n):
        x, _, w, h, area = stats[k]
        if area < 8 or h <= 3 or (w <= 3 and (x < 2 or x + w >= binary.shape[1] - 1)):
            binary[labels == k] = 0
    yy, xx = np.where(binary)
    if len(xx) < 16 or yy.max() - yy.min() < 8:
        return ""
    tile = binary[yy.min() : yy.max() + 1, xx.min() : xx.max() + 1]
    h, w = tile.shape
    parts = [tile]
    if w / h > 0.95 and w >= 14:
        valley = tile[:, int(0.32 * w) : int(0.68 * w)].sum(0)
        if valley.min() > h * 100:
            return ""
        cut = int(0.32 * w) + int(valley.argmin())
        parts = [tile[:, :cut], tile[:, cut:]]
    text = ""
    for piece in parts:
        d = glyph(piece)
        if d is None:
            return ""
        _, result, near, dist = knn.findNearest(d.reshape(1, -1).astype("float32"), 7)
        if (near == result[0, 0]).sum() < 5 or dist.min() > 2_900_000:
            return ""
        text += str(int(result[0, 0]))
    return text


def samples(strip, knn, goal):
    # Las líneas horizontales son compartidas por las cinco columnas de un bloque.
    profile = np.median(strip, axis=1)
    peaks = (
        np.where(
            (profile[1:-1] >= profile[:-2])
            & (profile[1:-1] > profile[2:])
            & (profile[1:-1] > 62)
        )[0]
        + 1
    )
    keep = []
    for y in peaks:
        if keep and y - keep[-1] < 10:
            if profile[y] > profile[keep[-1]]:
                keep[-1] = y
        else:
            keep.append(y)
    for top, bottom in pairwise(keep):
        if not 12 <= bottom - top <= 29:
            continue
        row = cv2.resize(strip[top + 2 : bottom - 1, :64], (64, 28))
        number = recognize(row[:, 3:30], knn)
        total = recognize(row[:, 35:62], knn)
        if total and number and 0 < int(total) <= goal:
            yield [number, int(total)]


def complete(marks, goal):
    try:
        tally(marks, goal)
        return True
    except (ValueError, TypeError):
        return False


def block_edges(positions, side):
    # Los dos primeros bloques permiten situar también el tercero y el
    # cuarto. Cada bloque contiene dos columnas locales, minuto y dos visitantes.
    # La perspectiva cambia con la altura. Extrapolar cada fila por separado.
    for block in (0, 5):
        col = block + 3 * side
        yield positions[:, [col, col + 2]]
    for block in (10, 15):
        col = block + 3 * side
        step = (positions[:, 10] - positions[:, 0]) / 10
        yield positions[:, 10, None] + step[:, None] * np.array([col - 10, col - 8])


def suggested(a, side, goal, scan=False):
    if not 0 < goal <= 160:
        return None
    mask = ink(a)
    x, step, quality = anchor(a, mask, 640)
    if quality < 15:
        return None
    ys, positions = follow(mask, 640, x, step)
    if np.min(np.diff(positions, axis=1)) < 5:
        return None
    result = {"bands": [], "marks": []}
    knn = model()
    for block, edges in enumerate(block_edges(positions, side)):
        if block >= 2 and (knn is None or np.max(edges) >= a.shape[1]):
            break
        # Solo coordenadas normalizadas, nunca se guardan recortes del original.
        track = np.rint(edges * 10000 / a.shape[1]).astype(int)
        if np.min(track) < 3000 or np.max(track) > 9950:
            if block >= 2:
                break
            return None
        if not scan and block < 2:
            result["bands"].append(track.tolist())
        if knn is None:
            continue
        yy = np.arange(224, 1088, dtype=np.float32)
        coords = np.array([np.interp(yy, ys, c) for c in edges.T])
        xx = coords[0, :, None] + (coords[1] - coords[0])[:, None] * np.arange(64) / 64
        strip = cv2.remap(
            mask,
            xx.astype("float32"),
            np.broadcast_to(yy[:, None], xx.shape),
            cv2.INTER_LINEAR,
        )
        marks = list(samples(np.uint8(strip * 80), knn, goal))
        if block >= 2 and not marks:
            break
        result["marks"].extend(marks)
    # No completar huecos ni elegir una subsecuencia a posteriori.
    if not complete(result["marks"], goal):
        result["marks"] = []
    return result if result["bands"] or result["marks"] else None


def extract(raw, game):
    side = int(game["side"] == "away")
    return suggested(page(raw), side, game["score"][side], raw.startswith(b"%PDF"))
