"""Entrenamiento local. Solo cifras públicas y cuadrículas sintéticas."""

import gzip
import hashlib
import random as rng
import time
from pathlib import Path

import cv2 as cv
import numpy as np
import torch
from torch import nn
from torch.nn.functional import cross_entropy

cv.setNumThreads(1)
torch.set_num_threads(3)
u = rng.uniform


def checked(path, sha):
    b = Path(path).read_bytes()
    if hashlib.sha256(b).hexdigest() != sha:
        raise ValueError("Muestra de entrenamiento incorrecta")
    return b


def sources():
    images = checked(
        "train-images-idx3-ubyte.gz",
        "440fcabf73cc546fa21475e81ea370265605f56be210a4024d2ca8f203523609",
    )
    labels = checked(
        "train-labels-idx1-ubyte.gz",
        "3552534a0a558bbed6aed32b30c495cca23d567ec52cac8be1a0730e8010255c",
    )
    a = np.frombuffer(gzip.decompress(images), "u1", offset=16).reshape((-1, 28, 28))
    b = np.frombuffer(gzip.decompress(labels), "u1", offset=8)
    d = (
        cv.imdecode(
            np.frombuffer(
                checked(
                    "digits.png",
                    "60c917758ef97cc090f35cd8e293e4de691ef942847da0ff80dedab33d57c662",
                ),
                "u1",
            ),
            0,
        )
        .reshape(50, 20, 100, 20)
        .transpose(0, 2, 1, 3)
        .reshape((10, 500, 20, 20))
    )

    def fit(a):
        x, y, w, h = cv.boundingRect(cv.threshold(a, 50, 255, cv.THRESH_BINARY)[1])
        return cv.resize(a[y : y + h, x : x + w], (16, 22))

    return [[list(map(fit, a[b == i])), list(map(fit, d[i]))] for i in range(10)]


# Trazos a mano alzada, con tachado opcional del siete.
STROKES = [
    [
        [
            (8, 1),
            (4, 1),
            (1, 5),
            (0, 14),
            (3, 20),
            (9, 20),
            (14, 16),
            (15, 7),
            (12, 2),
            (8, 1),
        ]
    ],
    [[(2, 8), (10, 1), (10, 20)]],
    [[(1, 6), (5, 1), (11, 1), (14, 4), (12, 9), (1, 20), (14, 20)]],
    [
        [
            (2, 2),
            (10, 0),
            (14, 3),
            (13, 6),
            (6, 9),
            (11, 9),
            (14, 12),
            (12, 18),
            (6, 20),
            (1, 18),
        ]
    ],
    [[(10, 0), (1, 13), (15, 13)], [(11, 7), (11, 21)]],
    [[(14, 1), (4, 1), (2, 9), (8, 8), (13, 10), (14, 14), (11, 19), (5, 20), (1, 18)]],
    [
        [
            (11, 0),
            (6, 3),
            (2, 10),
            (2, 17),
            (6, 20),
            (11, 20),
            (14, 16),
            (13, 12),
            (10, 10),
            (6, 10),
            (2, 13),
        ]
    ],
    [[(1, 2), (15, 1), (5, 20)], [(5, 10), (14, 10)]],
    [
        [
            (9, 9),
            (4, 7),
            (2, 4),
            (5, 1),
            (11, 1),
            (14, 4),
            (11, 8),
            (4, 12),
            (1, 16),
            (4, 20),
            (11, 20),
            (14, 17),
            (13, 14),
            (8, 9),
        ]
    ],
    [
        [
            (13, 5),
            (10, 1),
            (4, 1),
            (1, 5),
            (2, 9),
            (6, 11),
            (12, 8),
            (13, 3),
            (13, 18),
            (9, 21),
        ]
    ],
]


def sketch(n):
    a = np.zeros((48, 36), "u1")
    for i, line in enumerate(STROKES[n]):
        if n == 7 and i and rng.random() < 0.25:
            break
        b = np.array(
            [
                [4 + 2 * x + rng.gauss(0, 1.8), 3 + 2 * y + rng.gauss(0, 1.8)]
                for x, y in line
            ],
            dtype=np.int32,
        )
        cv.polylines(a, [b], False, 255, rng.choice([3, 4, 4, 5, 6]), cv.LINE_AA)
    return cv.resize(a, (16, 22), interpolation=cv.INTER_AREA)


def render(ds, extra):
    z = rng.random()
    if z < 0.12:
        v = 100
    elif z < 0.18:
        v = 101
    elif z < 0.47:
        v = rng.randrange(10)
    else:
        v = rng.randrange(10, 100)
    # Los límites de una casilla son 4..36 y 4..28.
    a = np.zeros((32, 40), np.uint8)
    slant = u(-0.15, 0.15)
    dx, dy = rng.gauss(0, 1.8), rng.gauss(0, 1.2)
    if v < 100:
        size, ratio = (u(11, 21), u(0.7, 1.1)) if extra else (u(14, 22), u(0.81, 1.14))
        font = (
            rng.choices([0, 1, 2], [3, 2, 6])[0] if extra else int(rng.random() < 0.36)
        )
        pieces = []
        for c in str(v):
            h = round(size * u(0.91, 1.1))
            w = max(
                4,
                round(
                    (
                        (u(6, 11) if c == "1" else u(10, 15))
                        if v >= 10
                        else (u(8, 14) if c == "1" else u(13, 20))
                    )
                    * ratio
                ),
            )
            parts = sketch(int(c)) if font == 2 else rng.choice(ds[int(c)][font])
            m = cv.getRotationMatrix2D((7.5, 10.5), u(-9, 9), 1)
            m[0] += np.array([0, slant, -slant * 10.5])
            parts = cv.warpAffine(parts, m, (16, 22), borderMode=cv.BORDER_CONSTANT)
            pieces.append(cv.resize(parts, (w, h)))
        gap = int(u(-3.4, 4.3) if extra else u(-1.9, 4.2))
        x = round(
            20 - (sum(p.shape[1] for p in pieces) + gap * (len(pieces) - 1)) / 2 + dx
        )
        for p in pieces:
            h, w = p.shape
            y = round(16 - h / 2 + dy + u(-0.9, 0.9))
            y = min(32 - h, max(0, y))
            x = min(40 - w, max(0, x))
            a[y : y + h, x : x + w] = np.maximum(a[y : y + h, x : x + w], p)
            x += w + gap
        if rng.random() < (0.08 if extra else 0.12):
            cv.ellipse(
                a,
                (round(20 + dx), round(16 + dy)),
                (rng.randint(13, 18), rng.randint(10, 14)),
                u(-15, 15),
                0,
                360,
                235,
                1,
                cv.LINE_AA,
            )
    elif v == 101:
        x = int(20 + dx)
        y = int(16 + dy)
        cv.line(
            a,
            (x - rng.randint(3, 8), y),
            (x + rng.randint(3, 8), y + rng.randint(-2, 2)),
            255,
            rng.randint(1, 3),
            cv.LINE_AA,
        )
    for y in [4, 28]:
        cy = round(y + u(-1.7, 1.7))
        cv.line(
            a,
            (0, cy),
            (39, cy + rng.randint(-2, 2)),
            rng.randint(100, 250),
            rng.choice([1, 1, 1, 2]),
            cv.LINE_AA,
        )
    for x in [4, 36]:
        if rng.random() < 0.18:
            x += rng.randint(-4, 4)
        cv.line(
            a,
            (x, 0),
            (x + rng.randint(-2, 2), 31),
            rng.randint(100, 250),
            rng.choice([1, 1, 2]),
            cv.LINE_AA,
        )
    if rng.random() < 0.22:
        x = rng.choice([6, 34])
        cv.line(
            a, (x, 0), (x + rng.randint(-3, 3), 31), 238, rng.randint(1, 2), cv.LINE_AA
        )
    a = cv.GaussianBlur(a, (5, 5), u(0.28, 0.99) if extra else u(0.32, 1.14))
    # Igualar el contraste de la tinta a escala de casilla.
    c = a.astype("f") - cv.GaussianBlur(a, (21, 21), 4.0)
    a = np.clip(c / np.maximum(cv.GaussianBlur(abs(c), (25, 25), 7.0), 12), 0, 3)
    return np.uint8(a[4:-4, 4:-4] * 80), v


def make_ds(ds, n, extra):
    a = np.empty((n, 24, 32), "u1")
    b = np.empty(n, "i8")
    for i in range(n):
        a[i], b[i] = render(ds, extra)
    return torch.from_numpy(a), torch.from_numpy(b)


def conv(i, j):
    return nn.Sequential(
        nn.Conv2d(i, j, 3, padding=1, bias=False), nn.BatchNorm2d(j), nn.ReLU()
    )


def model():
    return nn.Sequential(
        conv(1, 12),
        nn.MaxPool2d(2),
        conv(12, 24),
        nn.MaxPool2d(2),
        conv(24, 36),
        conv(36, 40),
        nn.MaxPool2d(2),
        nn.Flatten(),
        nn.Linear(480, 72),
        nn.ReLU(),
        nn.Dropout(0.18),
        nn.Linear(72, 23),
    )


def train(seed, n, epochs, initial=None):
    extra = initial is not None
    rng.seed(seed)
    torch.manual_seed(seed)
    t = time.time()
    net = model().to(memory_format=torch.channels_last)
    if extra:
        net.load_state_dict(initial)
    opt = torch.optim.AdamW(net.parameters(), lr=0.004)
    a, b = make_ds(sources(), n, extra)
    print("render", time.time() - t, flush=True)
    for epoch in range(epochs):
        net.train()
        lr = (
            0.003
            if epoch < epochs * 0.6
            else (0.0008 if epoch < epochs * 0.9 else 0.00025)
        )
        if extra:
            lr = 0.00125 if epoch < epochs * 0.62 else 0.00036
        opt.param_groups[0]["lr"] = lr
        ok = 0
        for j in torch.randperm(n).split(256):
            x = a[j].unsqueeze(1).float() / 240
            y = b[j]
            x = (
                x * torch.empty((len(x), 1, 1, 1)).uniform_(0.72, 1.15)
                + torch.randn_like(x) * 0.04
            ).clamp(0, 1)
            pred = net(x)
            high = torch.where(y > 99, y - 89, torch.where(y < 10, 10, y // 10))
            low = y % 10
            loss = cross_entropy(pred[:, :13], high) + cross_entropy(
                pred[y < 100, 13:], low[y < 100]
            )
            opt.zero_grad()
            loss.backward()
            opt.step()
            ok += int(
                (
                    (pred[:, :13].argmax(1) == high)
                    & ((pred[:, 13:].argmax(1) == low) | (y > 99))
                ).sum()
            )
        print(epoch, round(time.time() - t, 1), round(ok / n, 4), flush=True)
        net.eval()
    return net


if __name__ == "__main__":
    base = train(31, 72000, 15)
    net = train(37, 54000, 8, base.state_dict())
    torch.onnx.export(
        net,
        torch.zeros(2, 1, 24, 32),
        "digits.onnx",
        input_names=["x"],
        output_names=["result"],
        dynamic_axes={"x": {0: "N"}, "result": {0: "N"}},
        opset_version=13,
        dynamo=False,
    )
    print(hashlib.sha256(Path("digits.onnx").read_bytes()).hexdigest())
