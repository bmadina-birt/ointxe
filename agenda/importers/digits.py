"""Lector de casillas de tanteo. Las propuestas jamás constituyen una ficha."""

import hashlib
from functools import lru_cache
from pathlib import Path
from threading import Lock

import cv2 as cv
import numpy as np

MODEL_HASH = "19eca2664caf5be18076390be20f8c8b94b6c197b5871ad8366af21d28445711"
_LOCK = Lock()


@lru_cache(maxsize=1)
def model():
    data = Path(__file__).with_name("digits.onnx").read_bytes()
    if hashlib.sha256(data).hexdigest() != MODEL_HASH:
        raise ValueError("Modelo de dígitos incorrecto")
    return cv.dnn.readNetFromONNX(np.frombuffer(data, dtype=np.uint8))


def infer(crops):
    # Una sola ejecución para las dos columnas de todos los bloques del acta.
    if not len(crops):
        return np.empty((0, 2, 23), np.float32)
    batch = np.ascontiguousarray(crops.reshape(-1, 1, 24, 32), dtype=np.float32) / 240
    with _LOCK:
        net = model()
        net.setInput(batch)
        return net.forward().reshape(-1, 2, 23)


def track(y, p, yy):
    v = np.interp(yy, y, p)
    d = (yy - y[0]).clip(max=0) * (p[3] - p[0]) / (y[3] - y[0])
    d += (yy - y[-1]).clip(min=0) * (p[-1] - p[-4]) / (y[-1] - y[-4])
    return (v + d).astype("f")


def get_lines(m, y, p, offset):
    # La altura se ajusta para cada línea y se mide en el centro de las cinco columnas.
    yy = np.arange(98, 1205, dtype="f")
    c = np.arange(100, dtype="f") + 0.5
    w = (p[:, 10] - p[:, 0]) / 10

    def edge(j):
        return p[:, j] if j <= 10 else p[:, 10] + w * (j - 10)

    lo, hi = [track(y, edge(i), yy) for i in [offset, offset + 5]]
    xm = lo[:, None] + (hi - lo)[:, None] * c / 100
    if np.median(hi) > m.shape[1] + 4:
        return None
    a = cv.remap(m, xm, np.broadcast_to(yy[:, None], xm.shape), cv.INTER_LINEAR)
    xx = np.broadcast_to(c[None, :] - 0.5, a.shape)
    slopes = np.arange(-9, 10, 1.5, dtype="f")
    s = np.array(
        [
            cv.remap(
                a,
                xx,
                (yy[:, None] - yy[0]) + k * (c[None, :] - 50) / 50,
                cv.INTER_LINEAR,
            ).mean(1)
            for k in slopes
        ]
    )
    s = cv.GaussianBlur(s.astype("f"), (3, 3), 0.55)
    bi = s.argmax(axis=0)
    strengths = s.max(axis=0)
    peaks = np.flatnonzero(
        (strengths == cv.dilate(strengths[:, None], np.ones((11, 1), "u1")).ravel())
        & (strengths > 33)
    )
    if len(peaks) < 9:
        return None
    # Estimar la separación con las líneas más consistentes.
    gaps = np.diff(peaks)
    good = (gaps > np.median(w) * 0.54) & (gaps < np.median(w) * 1.24)
    if not np.any(good):
        return None
    step = np.median(gaps[good])
    chosen = []
    valid = np.ones(len(strengths), bool)
    step = max(step, 0.75 * np.median(w))
    for i in peaks[np.argsort(-strengths[peaks])]:
        if not valid[i]:
            continue
        chosen.append(i)
        valid[max(0, i - int(0.68 * step)) : i + int(0.68 * step) + 1] = False
    peaks = np.sort(chosen)
    slope = slopes[bi[peaks]]
    # Frenar cambios bruscos de inclinación.
    slope = np.median(
        np.lib.stride_tricks.sliding_window_view(np.pad(slope, 2, mode="edge"), 5),
        axis=-1,
    )
    return edge, peaks + yy[0], slope, strengths[peaks], step


def cells(m, y, p, side, block):
    r = get_lines(m, y, p, block * 5)
    if r is None:
        return [], []
    edge, peaks, slope, _strengths, step = r
    yy = np.arange(24, dtype="f") / 24
    top = np.flatnonzero(
        (np.diff(peaks) > 0.68 * step) & (np.diff(peaks) < step * 1.35)
    )
    if not len(top):
        return [], []
    ctr = np.arange(64, dtype="f") / 32
    rel = (ctr + side * 3 - 2.5) / 2.5
    yline = peaks[:, None] + slope[:, None] * rel
    ymap = (
        yline[top, None, :]
        + (yline[top + 1] - yline[top])[:, None, :] * yy[None, :, None]
    )
    cols = [edge(block * 5 + side * 3 + k) for k in range(3)]
    mid = peaks[top] + step / 2
    edges = np.array([track(y, col, mid) for col in cols])
    xmap = np.where(
        ctr < 1,
        edges[0, :, None] + (edges[1] - edges[0])[:, None] * ctr,
        edges[1, :, None] + (edges[2] - edges[1])[:, None] * (ctr - 1),
    )
    data = cv.remap(
        m,
        np.broadcast_to(xmap[:, None, :], ymap.shape).reshape(-1, 64).astype("f"),
        ymap.reshape(-1, 64).astype("f"),
        cv.INTER_CUBIC,
    )
    return data.reshape(-1, 24, 2, 32).transpose(0, 2, 1, 3), mid


def grid(m, y, p, side, bands=3):
    pairs = []
    index = []
    for block in range(bands):
        r, pos = cells(m, y, p, side, block)
        pairs.extend(r)
        index.extend([(block, round(v)) for v in pos])
    return np.asarray(pairs, dtype="u1"), np.asarray(index)


def softmax(x):
    v = np.exp(x - x.max(-1, keepdims=True))
    return v / v.sum(-1, keepdims=True)


def probabilities(a, temp=1.1):
    high = softmax(a[..., :13] / temp)
    low = softmax(a[..., 13:] / temp)
    ks = np.arange(100)
    # index 100 blanco, 101 guion
    p = high[..., np.where(ks < 10, 10, ks // 10)] * low[..., ks % 10]
    return np.concatenate([p, high[..., 11:13]], -1)


def decode(a, idx, goal, swap=False):
    p = probabilities(a)
    if not len(p):
        return [], -1e9
    lhs, rhs = p[:, int(swap)], p[:, int(not swap)]
    prob = lhs[:, :100].copy()
    # Un dorsal que aparece en otra línea refuerza una lectura débil del mismo documento.
    votes = prob**1.4
    evidence = (votes.sum(0) - votes).clip(0, 4)
    shirt = (prob * (0.24 + evidence**0.66)).argmax(1)
    high = lhs[np.arange(len(lhs)), shirt]
    # El recorrido optimiza la progresión sin imponer el resultado final.
    # Los saltos mayores que tres solo señalan un posible hueco. Nunca se
    # desglosan en canastas ni se suman como puntos de un jugador.
    score = rhs[:, np.arange(goal + 1)].copy()
    score[:, 0] = 0
    L = lhs[:, :100].sum(1)
    R = rhs[:, 1:100].sum(1)
    reward = np.log((R + 0.03) / (1 - R + 0.035)) * 1.28 + np.log(1 + L * 9) * 0.8 - 0.4
    reward -= np.where((idx[:, 1] < 188) | (idx[:, 1] > 1120), 5, 0)
    reward -= np.clip(1.0 - L, 0, 1) * 0.86
    reward -= np.where(idx[:, 1] < 236, 1.3, 0)
    vals = reward[:, None] + np.log(score / (R[:, None] + 0.01) + 0.00065)
    T = len(vals)
    back = np.zeros((T, goal + 1), np.int16)
    dp = np.full(goal + 1, -1e5)
    dp[0] = 0.0
    for j in range(T):
        d = dp.copy()
        for k, c in [(2, 0), (1, 1.15), (3, 1.84), (4, 6), (5, 8), (6, 10)]:
            if k > goal:
                continue
            now = dp[:-k] + vals[j, k:] - c
            upd = now > d[k:]
            d[k:][upd] = now[upd]
            back[j, k:][upd] = k
        dp = d
    score_end = dp - 1.6 * (goal - np.arange(goal + 1))
    total = int(score_end.argmax())
    path = []
    for j in range(T - 1, -1, -1):
        delta = int(back[j, total])
        if not delta:
            continue
        # Un tiro libre puede compartir la fila del dorsal con el anterior.
        i = j
        if (
            delta == 1
            and L[j] < 0.5
            and j > 0
            and idx[j - 1, 0] == idx[j, 0]
            and (rhs[j - 1, 101] > 0.3 or rhs[j - 1, total - 1] > 0.05)
            and L[j - 1] > 0.25
            and 0 < idx[j, 1] - idx[j - 1, 1] < 33
        ):
            i = j - 1
            if (
                L[i] < 0.5
                and i >= 1
                and L[i - 1] > 0.5
                and idx[i - 1, 0] == idx[i, 0]
                and 0 < idx[i, 1] - idx[i - 1, 1] < 33
            ):
                i -= 1
        path.append(
            (int(shirt[i]), total, j, float(high[i]), float(score[j, total]), delta)
        )
        total -= delta
    return path[::-1], float(score_end.max())


def proposal(crops, idx, goal):
    """Columnas físicas y lecturas candidatas. Un hueco permanece explícito.

    La secuencia orienta los recortes. Se descartan cifras sin evidencia visual.
    Los dos últimos valores de cada fila son intensidades 0..1000 del modelo,
    no probabilidades de acierto calibradas.
    """
    if not len(crops) or not 1 <= goal <= 160:
        return None
    # La red solo distingue dos dígitos. Dejar los tanteos de tres cifras para cotejo.
    logits = infer(crops)
    path, merit, reverse = max(
        ((*decode(logits, idx, min(goal, 99), swap), swap) for swap in (False, True)),
        key=lambda t: t[1],
    )
    if not path or merit <= 0:
        return None
    rows = []
    for shirt, total, j, a, b, _ in path:
        block, y = map(int, idx[j])
        if not 165 <= y <= 1130:
            continue
        # Sin evidencia suficiente en la propia casilla, dejarla abierta.
        if max(a, b) < 0.06:
            continue
        rows.append(
            [
                block,
                y,
                str(shirt) if a >= 0.06 else None,
                total if b >= 0.06 else None,
                round(a * 1000),
                round(b * 1000),
            ]
        )
    if not rows or not any(n is not None and b >= 500 for _, _, _, n, _, b in rows):
        return None
    return {"reverse": reverse, "rows": rows}
