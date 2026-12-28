"""Lector de la cuadrícula del tanteo manuscrito. No reconoce nombres ni licencias."""

from io import BytesIO

import cv2
import numpy as np
from PIL import Image, ImageOps

from . import digits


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


def local_vertical(mask, y, xmin=0, xmax=None):
    crop = mask[y - 40 : y + 41 : 2, xmin:xmax]
    grid = np.arange(crop.shape[1], dtype=np.float32)[None, :]
    rows = np.arange(len(crop), dtype=np.float32)[:, None]
    slopes = np.arange(-4, 5, dtype="f")[:, None, None] / 15
    xx = grid + (rows - 20) * slopes
    return (
        cv2.remap(
            crop,
            xx.reshape(-1, crop.shape[1]),
            np.broadcast_to(rows, xx.shape).reshape(-1, crop.shape[1]),
            cv2.INTER_LINEAR,
        )
        .reshape(len(slopes), len(crop), -1)
        .mean(1)
        .max(0)
    )


def refine(img, mask, x, step):
    # Localizar la primera columna, incluso con un margen grande en la fotografía.
    strength = local_vertical(mask, 640)
    w = mask.shape[1]
    strength = cv2.GaussianBlur(strength[:, None], (1, 5), 0.85).ravel()
    back = np.median(img[568:712:3], 0).astype("f")
    back = cv2.GaussianBlur(back[:, None], (1, 7), 1.2).ravel()

    # buscar ambas familias de 4 y 5 bloques.
    def comb(count):
        shifts, dx, ds = np.meshgrid(
            np.arange(-7, 7), np.arange(-5, 6), np.arange(-12, 13) / 16, indexing="ij"
        )
        starts = (x + shifts * step + dx).ravel()
        pitch = (step + ds).ravel()
        use = (
            (starts > 0.331 * w)
            & (starts < 0.559 * w)
            & (starts + pitch * count < 1.064 * w)
            & (starts + pitch * count > 0.79 * w)
        )
        starts, pitch = starts[use], pitch[use]
        if not len(starts):
            return (-1e6, x, step)

        def signal(v, offset):
            idx = np.rint(starts[:, None] + pitch[:, None] * offset).astype("i")
            return v[idx.clip(0, w - 1)] * (idx < w)

        lines = signal(strength, np.arange(count + 1))
        minutes = np.arange(0, count, 5) + 2.5
        shade = np.clip(
            (
                (signal(back, minutes - 1) + signal(back, minutes + 1)) * 0.5
                - signal(back, minutes)
            )
            / 19,
            -1,
            1,
        )
        previous = signal(strength, np.arange(-4, 0))
        merit = (
            lines.mean(1) * 11
            + lines[:, 0] * 1.8
            + lines[:, -1] * 0.95
            + shade.mean(1) * 4
            - previous.mean(1) * 1.5
        )
        merit -= (
            abs(starts / w - 0.425) * 15
            + abs(starts - x) / w * 4
            + abs((starts + pitch * count) / w - 0.936) * 9
        )
        k = merit.argmax()
        return merit[k], starts[k], pitch[k]

    _q, start, step = max(comb(20), comb(25))
    return start, step


def follow(mask, y0, x0, step):
    w = mask.shape[1]
    ys = np.arange(y0 - 13 * 32, y0 + 15 * 32, 32)
    pos = np.zeros((len(ys), 11))
    for direction in [-1, 1]:
        prev = x0 + step * np.arange(11)
        speed = np.zeros(11)
        for i in range(13, len(ys) if direction > 0 else -1, direction):
            lo = max(0, int(prev[0]) - 24)
            hi = min(w, int(prev[-1]) + 25)
            strength = local_vertical(mask, ys[i], lo, hi)
            grid = prev + speed
            ix = np.clip(
                np.round(grid).astype(int)[:, None] + np.arange(-6, 7), lo, hi - 1
            )
            merit = strength[ix - lo] - 0.048 * (ix - grid[:, None]) ** 2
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
    if w > h:
        a = a.transpose(Image.Transpose.ROTATE_270)
        w, h = a.size
    if h < 760 or not 0.42 <= w / h <= 1:
        raise ValueError("resolución")
    return cv2.resize(
        np.asarray(a), (int(w * 1280 / h), 1280), interpolation=cv2.INTER_AREA
    )


def analyze(raw, game, *, review=False):
    """Guía numérica y vista local opcional (True para celdas, 'grid' para geometría)."""
    side = {"home": 0, "away": 1}[game["side"]]
    goal = game["score"][side]
    if type(goal) is not int or not 0 < goal <= 160:
        return None, None
    a = page(raw)
    # Las fotos giradas no comparten las coordenadas del visor original.
    with_bands = not raw.startswith(b"%PDF")
    if with_bands:
        with Image.open(BytesIO(raw)) as photo:
            with_bands = photo.width <= photo.height and photo.getexif().get(
                274, 1
            ) in (1, 2, 3, 4)
    guide, view = read_grid(a, side, goal, review, with_bands)
    if not with_bands and not raw.startswith(b"%PDF"):
        other = read_grid(cv2.rotate(a, cv2.ROTATE_180), side, goal, review, False)

        def support(item):
            return sum(
                min(x, y) for *_, x, y in (item or {}).get("draft", {}).get("rows", [])
            )

        if support(other[0]) > support(guide):
            return other
    return guide, view


def grid_edge(positions, column):
    """Prolonga el paso a partir de los dos bloques observados."""
    if column <= 10:
        return positions[:, column]
    return positions[:, 10] + (column - 10) * (positions[:, 10] - positions[:, 0]) / 10


def reviewed_bands(raw, game, columns):
    """Ubicar dos tiras cotejadas cuando cambia el impreso. No modifica la plantilla."""
    if (
        not isinstance(columns, list)
        or len(columns) != 2
        or any(type(c) is not int or c not in (0, 3, 5, 8, 10, 13) for c in columns)
        or columns[0] // 5 >= columns[1] // 5
    ):
        raise ValueError("Columnas de tanteo")
    guide, view = analyze(raw, game, review="grid")
    if not guide or not guide["bands"] or view is None:
        raise ValueError("No hay coordenadas para el visor")
    page, _, _, _, positions, _ = view
    result = []
    for c in columns:
        edges = np.column_stack([grid_edge(positions, k) for k in (c, c + 2)])
        band = np.rint(edges * 10000 / page.shape[1]).astype(int)
        width = band[:, 1] - band[:, 0]
        if (
            band.shape != (28, 2)
            or band.min() < 3000
            or band.max() > 9950
            or width.min() < 100
            or width.max() > 950
        ):
            raise ValueError("Columna fuera de la hoja")
        result.append(band.tolist())
    return result


def read_grid(a, side, goal, review, with_bands):
    mask = ink(a)
    x, step, quality = anchor(a, mask, 640)
    if quality < 15:
        return None, None
    start, pitch = refine(a, mask, x, step)
    if abs(start - x) > 0.6 * step:
        x, step = start, pitch
    ys, positions = follow(mask, 640, x, step)
    if np.min(np.diff(positions, axis=1)) < 5:
        return None, None
    result = {"bands": [], "marks": []}
    for block in (0, 5):
        c = block + side * 3
        track = np.rint(positions[:, [c, c + 2]] * 10000 / a.shape[1]).astype(int)
        if (
            track.min() < 3000
            or track.max() > 9950
            or np.max(np.diff(track, axis=1)) > 950
        ):
            result["bands"] = []
            break
        if with_bands:
            result["bands"].append(track.tolist())
    crops, idx = digits.grid(np.uint8(mask * 80), ys, positions, side)
    draft = digits.proposal(crops, idx, goal)
    if draft:
        result["draft"] = draft
    view = None
    if review == "grid":
        # Conservar la orientación elegida, incluso si hemos girado la foto.
        view = (a, mask, x, ys, positions, side)
    elif review:
        view = (crops, idx)
    return (result if result["bands"] or draft else None), view


def extract(raw, game):
    return analyze(raw, game)[0]
