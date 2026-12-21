"""Lectura asistida de actas digitales impresas de la FVB. Siempre se revisan.

Solo se reconoce la plantilla de 2480 x 3509. Los patrones numéricos se generan
a partir de Liberation Sans. El OCR de texto solo recibe las celdas del nombre
del equipo elegido, lejos de las licencias, las firmas y las observaciones.
"""

import csv
import io
import re
import subprocess
from collections import Counter
import cv2
from PIL import Image, ImageFont, ImageDraw
import numpy as np
from io import BytesIO


def patterns(sz):
    font = ImageFont.truetype("LiberationSans-Regular.ttf", sz)
    xs = []
    for dig in "0123456789":
        im = Image.new("L", (14, 20))
        ImageDraw.Draw(im).text((7, 10), dig, fill=255, font=font, anchor="mm")
        xs.append(np.array(im))
    return xs


pbank = patterns(25)
rb = patterns(26)


def rect(a, x, y, roster=False, score=False, minimum=0):
    g = 255 - a[y - 16 : y + 16, x - 24 : x + 24]
    if not score and not roster and (g[8:24, 11:28] > 135).sum() < 14:
        return ("-", 1)
    if (g[8:24, 13:-13] > 135).any(axis=1).sum() < 8:
        return ("-", 1)
    pts = np.array(
        [
            cv2.matchTemplate(g, k, cv2.TM_CCORR_NORMED)
            for k in (rb if roster else pbank)
        ]
    )
    scores = pts.max(axis=0)
    dig = pts.argmax(axis=0)
    ops = []
    for n in range(1, 4 if score else 3):
        half = (n - 1) * 7
        off = np.arange(0, n * 14, 14)
        for c in range(max(half, 8), min(35 - half, 22)):
            vals = scores[:, c - half + off]
            i = vals.mean(axis=1).argmax()
            f = float(vals[i].mean()) - 0.002 * abs(c - 17) + 0.125 * (n - 1)
            t = "".join(map(str, dig[i, c - half + off]))
            if score and int(t) < minimum:
                continue
            if n > 1 and t[0] == "0":
                continue
            if n == 3 and int(t) > 165:
                continue
            if vals[i].min() < (0.695 if n == 3 else 0.57):
                continue
            if n == 2 and vals[i, 1] < 0.76 and t[1] != "1" and not score:
                continue
            if n == 1 and vals[i, 0] < 0.69:
                continue
            ops.append((f, t, round(float(vals[i].min()), 2), c, i))
    if not ops:
        return ("-", 0.4)
    best = max(ops)

    return best[1], best[2]


# Bordes de las 42 filas y centros de las columnas de cada pareja dorsal/tanteo.
ys = [
    755,
    807,
    860,
    913,
    966,
    1019,
    1072,
    1126,
    1178,
    1231,
    1284,
    1337,
    1390,
    1443,
    1496,
    1548,
    1602,
    1654,
    1707,
    1760,
    1812,
    1865,
    1918,
    1970,
    2022,
    2075,
    2128,
    2180,
    2232,
    2285,
    2338,
    2390,
    2442,
    2494,
    2547,
    2599,
    2652,
    2704,
    2756,
    2808,
    2860,
    2913,
    2964,
]
grid = [(y + z) // 2 for y, z in zip(ys, ys[1:])]
locations = [
    (1225, 1273),
    (1370, 1417),
    (1464, 1512),
    (1608, 1654),
    (1701, 1748),
    (1845, 1892),
    (1937, 1984),
    (2082, 2129),
    (2173, 2220),
    (2316, 2362),
]


def free(g, roster):
    a = 255 - g[9:41, 1:49]
    # La curva de tiro libre roza el último dígito. Comparar solo su parte izquierda.
    if (a[9:24, 10:27] > 120).sum() < 14:
        return "-"
    full = np.array([cv2.matchTemplate(a, k, cv2.TM_CCORR_NORMED) for k in pbank])
    left = np.array(
        [cv2.matchTemplate(a, k[:, :9], cv2.TM_CCORR_NORMED) for k in pbank]
    )
    ops = []
    for text in roster:
        if len(text) == 1:
            qual = full[int(text), :, 6:21].max()
        else:
            one = full[int(text[0]), :, 0:14]
            two = left[int(text[1]), :, 14:28]
            qual = (one * 0.44 + 0.56 * two).max() + 0.114
        ops.append((float(qual), text))
    return max(ops)[1] if max(ops)[0] > 0.74 else "-"


def ocr(raw, mode):
    result = subprocess.run(
        ["tesseract", "stdin", "stdout", "--psm", str(mode), "tsv"],
        input=raw,
        capture_output=True,
        timeout=18,
        check=True,
    )
    return list(
        csv.DictReader(
            io.StringIO(result.stdout.decode()), delimiter="\t", quoting=csv.QUOTE_NONE
        )
    )


def names(image, away):
    buf = image.convert("L")
    panel = Image.new("L", (520, 12 * 64), 255)
    for i in range(12):
        sy = round(2259 + 52.35 * i) if away else round(1048 + 52.8 * i)
        panel.paste(buf.crop((292, sy - 20, 773, sy + 19)), (16, 12 + 64 * i))
    out = BytesIO()
    panel.save(out, format="PNG")
    ts = ocr(out.getvalue(), 6)
    roster = [[] for i in range(12)]
    for item in ts:
        if item["text"]:
            roster[(int(item["top"]) + int(item["height"]) // 2) // 64].append(item)
    return [
        (
            " ".join(v["text"] for v in group),
            min([float(v["conf"]) for v in group] or [0]),
        )
        for group in roster
    ]


def roster(image, a, away):
    rows = names(image, away)
    players = {}
    for i, (name, confidence) in enumerate(rows):
        y = round(2259 + 52.35 * i) if away else round(1048 + 52.8 * i)
        number, q = rect(a, 811 if away else 812, y, roster=True)
        if number == "-":
            if len(name) > 4:
                raise ValueError("dorsal dudoso")
            continue
        if number in players or q < 0.70:
            raise ValueError("dorsal dudoso")
        # No inferir el nombre a partir de otras jornadas.
        if (
            len(name) < 4
            or len(name) > 90
            or confidence < 18
            or any(c.isdigit() for c in name)
        ):
            name = "#" + number
        mark = int((a[y - 11 : y + 11, 875:899] < 120).sum())
        starter = int((a[y - 18 : y + 18, 861:871] < 120).sum()) > 48
        faults = [
            (a[y - 12 : y + 12, x - 16 : x + 16] < 140).any(axis=1).sum()
            for x in (959, 1009, 1057, 1104, 1151)
        ]
        fouls = (
            None
            if any(5 <= v <= 10 for v in faults)
            else sum(int(v > 10) for v in faults)
        )
        players[number] = dict(
            name=name, number=number, played=mark > 42, started=starter, fouls=fouls
        )
    if not 5 <= len(players) <= 12:
        raise ValueError("plantilla")
    if sum(p["started"] for p in players.values()) != 5:
        for p in players.values():
            p["started"] = None
    return players


def running(a, away, players=None):
    total = 0
    last = None
    made = Counter()
    for x, z in locations[int(away) :: 2]:
        for y in grid:
            if (
                a[y - 7 : y + 7, z - 12 : z + 12].min() >= 154
                and a[y - 7 : y + 7, x - 12 : x + 12].min() >= 154
            ):
                continue
            block = a[y - 25 : y + 25, x - 25 : z + 25]
            value, quality = rect(
                block, 25 + z - x, 25, score=True, minimum=10 if total >= 10 else 0
            )
            if value == "-" and players is None:
                continue
            delta = int(value) - total if value != "-" else None
            if players is not None:
                if delta in (None, 1):
                    number = free(block, players)
                else:
                    number, certainty = rect(block, 25, 25)
                    if number not in players and certainty <= 0.72:
                        number = free(block, players)
                if delta is None:
                    if number != "-":
                        last = number
                    continue
            if not delta:
                continue
            if delta not in (1, 2, 3) or quality < 0.62:
                raise ValueError("tanteo")
            if players is not None:
                if number == "-" and delta == 1 and last:
                    number = last
                if number not in players:
                    raise ValueError("dorsal")
                made[number, delta] += 1
                last = number
            total = int(value)
    return total, made


def extract(raw, game):
    with Image.open(BytesIO(raw)) as image:
        if image.format != "JPEG" or image.size != (2480, 3509) or image.mode != "RGB":
            raise ValueError("plantilla")
        a = np.asarray(image).min(axis=2)
        if (
            sum(
                (a[y - 2 : y + 3, 1200:2200] < 172).mean(axis=1).max() > 0.36
                for y in ys
            )
            < 39
        ):
            raise ValueError("cuadrícula")
        side = int(game["side"] == "away")
        players = roster(image, a, side)
        total, made = running(a, side, players)
        if total != game["score"][side]:
            raise ValueError("marcador")
        for number, p in players.items():
            f, t, h = (made[number, n] for n in (1, 2, 3))
            p.update(points=f + 2 * t + 3 * h, free_throws=f, twos=t, threes=h)
            if not p["played"] and (p["points"] or p["fouls"] or p["started"]):
                raise ValueError("participación")
        return {"status": "fvb", "players": list(players.values()), "periods": []}
