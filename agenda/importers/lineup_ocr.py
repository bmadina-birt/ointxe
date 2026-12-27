"""Extracción de casillas de plantilla para el proceso privado fuera de la web."""

import hashlib
import re
from functools import lru_cache
from pathlib import Path

import cv2 as cv
import numpy as np

from . import digits
from . import hand as H
from .lineup import MIN_DIGIT, Reading, number, words

NETWORK = "614ffc2d6d3902d360fad7f1b0dd455ee45e877069d14c4e51a99dc4ef144409"
DICTIONARY = "3c0a8a79b612653c25f765271714f71281e4e955962c153e272b7b8c1d2b13ff"
VERSION = 1


def checked_bytes(path, digest):
    data = path.read_bytes()
    if hashlib.sha256(data).hexdigest() != digest:
        raise ValueError("Huella del lector de texto incorrecta")
    return data


@lru_cache(maxsize=1)
def latin_model(directory):
    import onnxruntime as rt

    opts = rt.SessionOptions()
    opts.intra_op_num_threads = 1
    opts.inter_op_num_threads = 1
    opts.log_severity_level = 3
    source = Path(directory)
    chars = checked_bytes(source / "dict.txt", DICTIONARY).decode().splitlines()
    net = rt.InferenceSession(
        checked_bytes(source / "rec.onnx", NETWORK),
        sess_options=opts,
        providers=["CPUExecutionProvider"],
    )
    return net, [""] + chars + [" "]


def latin(imgs, width, directory):
    net, chars = latin_model(directory)
    batch = (
        np.stack(
            [cv.resize(img, (width, 48), interpolation=cv.INTER_CUBIC) for img in imgs]
        ).astype("f")
        / 127.5
        - 1
    )
    batch = np.repeat(batch[:, None, :, :], 3, axis=1)
    input_name = net.get_inputs()[0].name
    out = net.run(None, {input_name: batch})[0]
    result = []
    for row in out:
        seq = row.argmax(-1)
        valid = (seq != 0) & (np.r_[0, seq[:-1]] != seq)
        txt = "".join(chars[int(k)] for k in seq[valid])
        score = float(row[valid].max(-1).mean()) if np.any(valid) else 0.0
        result.append([txt, round(score, 3)])
    return result


def cleaned(ink, style=0):
    a = np.uint8(np.clip(ink.astype("f") * (1.22 if style != 1 else 1.65), 0, 255))
    a = a[3:-2, 4:-4].copy()
    a[0] = 0
    a[-1] = 0
    if style == 1:
        a = cv.morphologyEx(a, cv.MORPH_CLOSE, np.ones((2, 2), "u1"))
    if style == 2:
        a = cv.GaussianBlur(a, (3, 3), 0.65)
    a = cv.copyMakeBorder(a, 4, 4, 5, 5, cv.BORDER_CONSTANT, value=0)
    return 255 - a


def hlines(m, ymin, ymax, x1, x2):
    # posición relativa al centro del intervalo de la cuadrícula
    xx = np.arange(x1, x2, 2, dtype="f")[None, :]
    yy = np.arange(ymin, ymax, dtype="f")[:, None]
    slopes = np.arange(-0.148, 0.15, 0.008, dtype="f")[:, None, None]
    y = yy + (xx - (x1 + x2) / 2) * slopes
    samples = cv.remap(
        m,
        np.broadcast_to(xx, y.shape).reshape(-1, xx.size),
        y.reshape(-1, xx.size),
        cv.INTER_LINEAR,
    ).reshape(len(slopes), len(yy), -1)
    fit = samples.mean(2)
    best = fit.max(0)
    peaks = np.flatnonzero(
        (best == cv.dilate(best[:, None], np.ones((13, 1), "u1")).ravel())
        & (best > 0.65)
    )
    return np.column_stack(
        (peaks + ymin, slopes[fit[:, peaks].argmax(0), 0, 0], best[peaks])
    )


# Fronteras verticales en unidades de cuadrícula, límites del nombre y
# dorsal, pasos y desplazamientos admisibles, proporciones y filas.
# Los nombres describen el impreso. No se presupone la categoría del equipo.
LAYOUTS = {
    "narrow": (
        [0, 1, 2, 3, 4, 5, 6, 8, 8.5, 9, 9.5, 10, 17, 19],
        (17, 10, 8, 6),
        [12, 23],
        [-7, 6],
        1.53,
        1.0,
        11,
    ),
    "wide": (
        [0, 1, 2, 3, 4, 5, 5.83, 6.67, 7.5, 8.33, 9.17, 10, 12, 26, 30.5],
        (26, 12, 12, 10),
        [8.5, 16],
        [-16, -3],
        1.18,
        1.66,
        12,
    ),
    "school": (
        [0, 1, 2, 3, 4, 5, 6, 8, 12, 18.75, 22.4],
        (18.75, 12, 8, 6),
        [10, 17.2],
        [-8, 10],
        1.84,
        1.34,
        12,
    ),
}


def verticals(m, ym):
    # Perfiles verticales en torno al centro de las plantillas
    v = np.stack([H.local_vertical(m, int(ym + n)) for n in [-45, -22, 0, 22, 45]])
    v = np.mean(v, 0) * 0.62 + np.max(v, 0) * 0.38
    return cv.GaussianBlur(v[:, None], (1, 5), 0.88).ravel()


def matchx(m, prof, layout):
    boundaries, edges, step, ranges, *_ = LAYOUTS[layout]
    w = m.shape[1] - 16

    def fit(offset, u, k):
        return (w + offset[:, None]) - u[:, None] * k

    offset, u = np.meshgrid(np.arange(*ranges), np.arange(*step, 0.1))
    offset, u = offset.ravel(), u.ravel()
    valid = (w + offset - edges[0] * u > 0) & (w + offset - u * boundaries[-1] > -50)
    if not np.any(valid):
        return None
    offset, u = offset[valid], u[valid]
    xx = fit(offset, u, np.array(boundaries))
    X = xx.round().astype(int).clip(0, len(prof) - 1)
    values = prof[X]
    weights = np.array(
        [
            1.7 if k in edges else 0.6 if k not in [0, boundaries[-1]] else 1.15
            for k in boundaries
        ]
    )
    # evitar líneas contenidas en otras secciones o tachaduras
    score = (
        (values * weights).sum(1) / weights.sum()
        - 0.009 * abs(offset + (9 if layout == "wide" else 0))
        - 0.8 * np.maximum(0, (xx[:, -1] / w) - 0.31)
    )
    j = score.argmax()
    return score[j], offset[j], u[j]


def starts(peaks, home):
    result = []
    for i, (y, s, v) in enumerate(peaks):
        if not (210 <= y <= 504 if home else 646 <= y <= 913) or v < 1.17:
            continue
        for yy, ss, vv in peaks[max(0, i - 5) : i]:
            if 15 <= y - yy <= 40 and vv > 1.3 and abs(ss - s) < 0.06:
                result.append((y, y - yy, s, v, vv))
    return result


def find(m, home, peaks):
    candidates = []
    profs = {}
    for y, h, s, v, vv in starts(peaks, home):
        ym = int((y + 85) // 32 * 32)
        if ym not in profs:
            p = verticals(m, ym)
            profs[ym] = {k: matchx(m, p, k) for k in LAYOUTS}
        for label, fit in profs[ym].items():
            if fit is None:
                continue
            xa, o, u = fit
            *_, rh, ry, n = LAYOUTS[label]
            step = ry * u
            if h < 0.91 * step or h > step * 2.35:
                continue
            # Compatibilidad de las posiciones y de los renglones sucesivos
            sp = np.arange(0.79 * step, step * 1.25, 0.25)
            dist = np.abs(
                y
                + sp[:, None, None] * np.arange(1, n + 1)[None, :, None]
                - peaks[None, None, :, 0]
            )
            conf = (
                (np.maximum(0, 1 - dist / 4) * peaks[None, None, :, 2].clip(max=1.35))
                .max(2)
                .mean(1)
            )
            scores = conf * 0.98 - abs(sp * rh - h) * 0.056 - abs(sp - step) * 0.06
            k = scores.argmax()
            total = (
                xa
                + scores[k]
                + 0.25 * (v + vv)
                - 0.002 * abs(y - (370 if home else 786))
            )
            candidates.append(
                (
                    total,
                    label,
                    int(y),
                    round(float(sp[k]), 2),
                    o,
                    round(float(u), 2),
                    float(s),
                )
            )
    return max(candidates) if candidates else None


def patch(m, yy, xx):
    return cv.remap(
        m, np.asarray(xx, dtype="f"), np.asarray(yy, dtype="f"), cv.INTER_CUBIC
    )


def gather(m, fit, peaks):
    _strength, layout, top, step, offset, u, slope = fit
    w = m.shape[1] - 16

    def boundary(k):
        q = top + k * step
        a = abs(peaks[:, 0] - q) + abs(peaks[:, 1] - slope) * 16 - peaks[:, 2] * 0.95
        b = a.argmin()
        if abs(peaks[b, 0] - q) > 0.37 * step:
            return q, slope
        return peaks[b, :2]

    n = LAYOUTS[layout][-1]
    if top + n * step + 48 >= m.shape[0]:
        return None
    _, (l, r, sl, sr), *_ = LAYOUTS[layout]
    lines = np.array([boundary(j) for j in range(n + 1)])
    # ajustar a las líneas verticales de cada franja
    xx0 = w + offset - u * np.array([l, r, sl, sr])
    yy = lines[:-1, 0] + 0.5 * step
    xx = []
    for q in yy:
        v = H.local_vertical(m, int(q))
        a = np.arange(-8, 9)
        ix = np.clip(xx0.round().astype(int)[:, None] + a[None, :], 0, m.shape[1] - 1)
        sc = v[ix] - 0.025 * a**2
        x = ix[np.arange(len(ix)), sc.argmax(1)]
        xx.append(x)
    xx = np.array(xx)
    if (
        np.any(xx[:, 1] - xx[:, 0] < 60)
        or np.any(xx[:, 3] - xx[:, 2] < 10)
        or np.min(np.diff(lines[:, 0])) < 7
    ):
        return None

    def samples(first, width, height):
        cx = xx[:, first].reshape(-1, 1, 1)
        dx = (xx[:, first + 1] - xx[:, first]).reshape(-1, 1, 1)
        xp = cx + dx * np.arange(width) / width
        yp = lines[:, 0, None, None] + lines[:, 1, None, None] * (146 - w)
        ya = yp[:-1] + lines[:-1, 1, None, None] * xp
        yb = yp[1:] + lines[1:, 1, None, None] * xp
        ymap = ya + (yb - ya) * np.arange(height)[None, :, None] / height
        return patch(
            m,
            ymap.reshape(-1, width),
            np.broadcast_to(xp, ymap.shape).reshape(-1, width),
        ).reshape(-1, height, width)

    return samples(0, 200, 30), samples(2, 32, 24)


def locate(raw, side):
    if side not in ("home", "away"):
        raise ValueError("Equipo sin localizar")
    image = H.page(raw)
    mask = H.ink(image)
    x, d, quality = H.anchor(image, mask, 640)
    if quality < 15:
        return None
    start, step = H.refine(image, mask, x, d)
    if abs(start - x) > 0.6 * d:
        x, d = start, step
    y, p = H.follow(mask, 640, x, d)
    grid = roster_grid(mask, x, y, p, side)
    if grid is None:
        return None
    m, fit, peaks = grid
    return gather(np.uint8(m * 80), fit, peaks)


def roster_grid(mask, x, y, p, side):
    """Reutilizar la geometría del tanteo para localizar la plantilla."""
    if x < 290 or np.min(np.diff(p, axis=1)) < 5:
        return None
    # La plantilla comparte con el tanteo su borde derecho.
    base = digits.track(y, p[:, 0], np.arange(1280, dtype="f"))[:, None]
    xx = base + np.arange(-round(x) + 6, 16, dtype="f")
    m = cv.remap(
        mask,
        xx,
        np.broadcast_to(np.arange(1280, dtype="f")[:, None], xx.shape),
        cv.INTER_LINEAR,
    )
    top = 180 if side == "home" else 557
    edge = m.shape[1] - 16
    peaks = hlines(m, top, top + 490, edge - 278, edge - 14)
    fit = find(m, side == "home", peaks)
    if fit is None or fit[0] < 2.45:
        return None
    return m, fit, peaks


def extract(raw, side, directory, checked=None):
    cells = locate(raw, side)
    if cells is None:
        return []
    names, numbers = cells
    # Tres vistas del campo de nombre y dos lectores para el dorsal.
    # No se envían actas ni recortes al proveedor del modelo.
    result = digits.probabilities(
        digits.infer(np.stack([numbers, numbers], axis=1))[:, 0]
    )
    cross = latin([cleaned(row) for row in numbers], 60, directory)
    selected = []
    for j, scores in enumerate(result):
        label = int(scores.argmax())
        second = "".join(words(cross[j][0])).translate(str.maketrans("OILZS", "01125"))
        if not re.fullmatch("[0-9]{1,2}", second):
            second = ""
        primary = str(label) if 0 < label < 100 else ""
        strength = float(scores[label])
        # Saltar el OCR costoso del nombre si el dorsal no se podrá usar.
        if checked is None:
            if not primary or strength < MIN_DIGIT or number(second) != primary:
                continue
        elif j >= len(checked) or not number(checked[j]):
            continue
        selected.append((j, primary, strength, second))
    if not selected:
        return []
    views = [
        latin([cleaned(names[j], k) for j, *_ in selected], width, directory)
        for k, width in [(0, 320), (1, 320), (2, 448)]
    ]
    return [
        Reading(j + 1, n, strength, second, tuple(text[i][0] for text in views))
        for i, (j, n, strength, second) in enumerate(selected)
    ]
