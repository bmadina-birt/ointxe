import hashlib
import re
import unicodedata
from collections import Counter
from dataclasses import dataclass
from datetime import date, datetime
from io import BytesIO

import pdfplumber
from pdfminer.pdfdocument import PDFPasswordIncorrect
from pdfminer.pdfparser import PDFSyntaxError


MAX_PDF_BYTES = 8 * 1024 * 1024
REFERENCE_WIDTH = 594.96
REFERENCE_HEIGHT = 840.96


class ActaError(ValueError):
    pass


def comparable_name(name):
    decomposed = unicodedata.normalize("NFKD", name.casefold())
    return "".join(ch for ch in decomposed if ch.isalnum())


@dataclass(frozen=True)
class ParsedActa:
    document_number: str
    date: date
    home_name: str
    away_name: str
    period_scores: tuple
    players: tuple
    fingerprint: str

    @property
    def score(self):
        return tuple(sum(values) for values in zip(*self.period_scores))


@dataclass(frozen=True)
class Word:
    text: str
    left: float
    x: float
    y: float


class ScannedSheet(ActaError):
    """El PDF contiene una imagen en lugar de la plantilla de texto."""


class DigitalSheet:
    """Acta digital FEB de cuatro periodos con tanteo arrastrado de 160 celdas."""

    def __init__(self, page):
        self.scale_x = page.width / REFERENCE_WIDTH
        if not page.chars and page.images:
            raise ScannedSheet("Acta escaneada. Requiere transcripción.")
        # Algunos generadores imprimen la misma cuadrícula A4 en tamaño Carta.
        # Mantienen la proporción del dibujo y dividen el pie en otra página.
        letter = abs(page.width - 612) < 1 and abs(page.height - 792) < 1
        self.scale_y = self.scale_x if letter else page.height / REFERENCE_HEIGHT
        if abs(self.scale_x - self.scale_y) > 0.04:
            raise ActaError("La proporción de la página no coincide con la plantilla.")
        self.page = page
        self.words = [
            Word(
                entry["text"],
                entry["x0"] / self.scale_x,
                (entry["x0"] + entry["x1"]) / (2 * self.scale_x),
                (entry["top"] + entry["bottom"]) / (2 * self.scale_y),
            )
            for entry in page.extract_words()
        ]
        if len(self.words) < 180:
            # Algunos escáneres añaden espacios o un pie a la foto del acta.
            # Una imagen pequeña, como un escudo, no acredita un escaneo.
            if any(img["width"] * img["height"] >= page.width * page.height * 0.45
                   for img in page.images):
                raise ScannedSheet("Acta escaneada con una capa de texto residual.")
            raise ActaError("El PDF no contiene una capa de texto suficiente. Requiere transcripción.")
        # Fijar los límites a partir de las 40 casillas impresas. En 2025 la
        # primera quedaba a veces por encima de la coordenada del diseño actual.
        column = [w for w in self.words if abs(w.x - 326.2) < 2.7
                  and 80 < w.y < 660 and w.text.isdecimal()]
        if [int(w.text) for w in sorted(column, key=lambda w: w.y)] == list(range(1, 41)):
            self.top = min(w.y for w in column) - 5
            self.bottom = max(w.y for w in column) + 5
        self.circles = [
            (
                (curve["x0"] + curve["x1"]) / (2 * self.scale_x),
                (curve["top"] + curve["bottom"]) / (2 * self.scale_y),
            )
            for curve in page.curves
            if 6 < curve["width"] / self.scale_x < 9
            and 6 < curve["height"] / self.scale_y < 9
            and not curve.get("fill")
        ]

    def section(self, x0, y0, x1, y1):
        box = x0 * self.scale_x, y0 * self.scale_y, x1 * self.scale_x, y1 * self.scale_y
        return " ".join((self.page.crop(box).extract_text(x_tolerance=1) or "").split())

    def header(self):
        title = self.section(12, 4, 580, 19)
        if "JOKO-AKTA" not in title.upper() and "ACTA OFICIAL" not in title.upper():
            raise ActaError("La cabecera no corresponde a la plantilla de acta digital.")
        teams = re.fullmatch(
            r"A Taldea / Equipo A (.+?) B Taldea / Equipo B (.+)",
            self.section(0, 20, 594, 34),
            flags=re.I,
        )
        number = re.search(r"\d{5,}", self.section(31, 48, 73, 69))
        day = re.search(r"\d{2}/\d{2}/\d{4}", self.section(240, 36, 349, 49))
        if not (teams and number and day):
            raise ActaError("La cabecera no identifica con claridad el partido.")
        return number[0], datetime.strptime(day[0], "%d/%m/%Y").date(), *teams.groups()

    def optional_number(self, x, y):
        matches = [
            int(word.text) for word in self.words
            if abs(word.x - x) < 4.5 and abs(word.y - y) < 4.5 and word.text.isdecimal()
        ]
        if len(matches) > 1:
            raise ActaError("Hay más de una cifra en una casilla del marcador.")
        return matches[0] if matches else None

    def periods(self):
        labels = [word.y for word in self.words if word.text == "A"
                  and 365 < word.x < 371 and 665 < word.y < 681]
        offset = min(labels) - 678 if labels and min(labels) < 674 else 0
        periods = [
            (self.optional_number(x, y + offset), self.optional_number(x + 49, y + offset))
            for y in (678, 690.6)
            for x in (392.4, 501.5)
        ]
        overtime = self.optional_number(392.4, 702.6 + offset), self.optional_number(441.3, 702.6 + offset)
        if overtime != (None, None):
            periods.append(overtime)
        if any(None in pair for pair in periods):
            raise ActaError("Faltan parciales o la prórroga no está clara.")
        final_score = self.optional_number(436.5, 731 + offset), self.optional_number(550.5, 731 + offset)
        if tuple(sum(values) for values in zip(*periods)) != final_score:
            raise ActaError("Los parciales no cuadran con el marcador final.")
        return tuple(periods)

    top, bottom = 110, 639

    def scoring(self, away):
        last, counts = 0, Counter()
        for band in range(4):
            shirt_x = (356.6 if away else 310.0) + 72.12 * band
            score_x = (341.4 if away else 326.2) + 72.12 * band
            counts_in_band = [
                word for word in self.words
                if self.top < word.y < self.bottom and abs(word.x - score_x) < 2.7 and word.text.isdecimal()
            ]
            shirts = sorted(
                (
                    word for word in self.words
                    if self.top < word.y < self.bottom and abs(word.x - shirt_x) < 2.7 and word.text.isdecimal()
                ),
                key=lambda word: word.y,
            )
            for shirt in shirts:
                cells = [word for word in counts_in_band if abs(word.y - shirt.y) < 2]
                if len(cells) != 1:
                    raise ActaError("Un dorsal no se puede asociar a una casilla del tanteo.")
                total = int(cells[0].text)
                points = total - last
                if points not in (1, 2, 3):
                    raise ActaError("Hay un salto de tanteo que requiere revisión.")
                counts[(shirt.text, points)] += 1
                last = total
        return counts, last

    def roster(self, away, makes, *, allow_unknown_starters=False):
        # En Veteranas se amplía la plantilla a 14 filas. El bloque visitante
        # puede empezar dos filas más abajo si el local usa las adicionales.
        # La edición anterior desplaza la cuadrícula hasta 8 puntos hacia arriba.
        # La cabecera debe quedar fuera y la primera fila siempre dentro, incluso
        # si ese jugador no encestó y por tanto no aparece en el tanteo.
        first, last = (480, 675) if away else (168, 361)
        roster = [
            word for word in self.words
            if first < word.y < last and abs(word.x - 177) < 3.6 and word.text.isdecimal()
        ]
        roster.sort(key=lambda word: word.y)
        if len(roster) > 14 or any(not 11 < b.y - a.y < 15 for a,b in zip(roster,roster[1:])):
            raise ActaError("No se reconoce la separación de las filas de la plantilla.")
        players = []
        for shirt in roster:
            row = [word for word in self.words if abs(word.y - shirt.y) < 3.2]
            names = sorted(
                (word for word in row if word.left >= 40 and word.x < 169),
                key=lambda word: word.left,
            )
            name = re.sub(r"\s*\(CAP\)\s*", "", " ".join(word.text for word in names)).strip()
            played = any(word.text.lower() == "x" and 186 < word.x < 198 for word in row)
            started = played and any(
                abs(x - 192) < 2 and abs(y - shirt.y) < 2.6 for x, y in self.circles
            )
            fouls = sum(
                bool(re.fullmatch(r"[PTUDFX][123]?", word.text))
                for word in row if 201 < word.x < 276 and word.text not in {"F", "X"}
            )
            free_throws, twos, threes = (makes[(shirt.text, value)] for value in (1, 2, 3))
            players.append({
                "side": "away" if away else "home",
                "number": shirt.text, "name": name, "played": played, "started": started,
                "points": free_throws + 2 * twos + 3 * threes,
                "free_throws": free_throws, "twos": twos, "threes": threes, "fouls": fouls,
            })
        if not players or len({line["number"] for line in players}) != len(players):
            raise ActaError("La lista de dorsales es incompleta o tiene duplicados.")
        if sum(line["started"] for line in players) != 5:
            if not allow_unknown_starters:
                raise ActaError("El quinteto inicial necesita revisión manual.")
            for line in players:
                line["started"] = None
        if any(not line["name"] or (line["points"] and not line["played"]) for line in players):
            raise ActaError("Una línea de la plantilla necesita revisión manual.")
        if set(number for number, _ in makes) - {line["number"] for line in players}:
            raise ActaError("Un dorsal anotador no figura en la plantilla del equipo.")
        return tuple(players)


def parse(data, *, allow_unknown_starters=False, team_side=None, youth_periods=None):
    if team_side not in (None, "home", "away"):
        raise ActaError("El equipo no corresponde a ningún lado del acta.")
    if not data.startswith(b"%PDF") or len(data) > MAX_PDF_BYTES:
        raise ActaError("Adjunta un PDF de hasta 8 MB.")
    try:
        with pdfplumber.open(BytesIO(data)) as pdf:
            if not pdf.pages:
                raise ActaError("El PDF no tiene páginas.")
            if youth_periods:
                from .youth import YouthSheet
                sheet = YouthSheet(pdf.pages[0], youth_periods)
            else:
                sheet = DigitalSheet(pdf.pages[0])
            header = sheet.header()
            periods = sheet.periods()
            players = []
            for side in (0, 1):
                makes, last_score = sheet.scoring(away=bool(side))
                if last_score != sum(pair[side] for pair in periods):
                    raise ActaError("El tanteo no coincide con los parciales.")
                # El lector web comprueba el resultado de ambos y solo extrae
                # la plantilla del club. El comando local mantiene ambos lados.
                if team_side is not None and team_side != ("away" if side else "home"):
                    continue
                roster = sheet.roster(bool(side), makes, allow_unknown_starters=allow_unknown_starters)
                if last_score != sum(row["points"] for row in roster):
                    raise ActaError("La anotación por dorsal no reproduce el marcador.")
                players.extend(roster)
    except (PDFSyntaxError, PDFPasswordIncorrect) as exc:
        raise ActaError("El PDF está dañado o protegido.") from exc
    return ParsedActa(*header, periods, tuple(players), hashlib.sha256(data).hexdigest())
