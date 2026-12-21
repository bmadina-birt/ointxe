"""Plantillas de Infantil y Mini. Los dos diseños desplazan la cabecera y el tanteo."""

import re
from datetime import datetime

from .acta import ActaError, DigitalSheet


class YouthSheet(DigitalSheet):
    def __init__(self, page, count):
        super().__init__(page)
        if count not in (4, 6):
            raise ActaError("Número de periodos no admitido.")
        self.count = count
        labels = [word for word in self.words if word.y < 70 and word.text == "Equipo"]
        if len(labels) != 2 or abs(labels[0].y - labels[1].y) > 2:
            raise ActaError("Cabecera de cantera desconocida.")
        self.header_y = labels[0].y
        # La primera columna del tanteo está numerada del 1 al 40 en ambos modelos.
        column = [
            w
            for w in self.words
            if abs(w.x - 326.2) < 2.7 and 80 < w.y < 660 and w.text.isdecimal()
        ]
        if sorted(int(w.text) for w in column) != list(range(1, 41)):
            raise ActaError("No se reconoce la cuadrícula del tanteo.")
        self.top, self.bottom = (
            min(w.y for w in column) - 5,
            max(w.y for w in column) + 5,
        )

    def header(self):
        y = self.header_y
        title = " ".join(w.text for w in self.words if w.y < y - 5)
        if not re.search(r"JOKO-AKTA|FEDERACIÓN ESPAÑOLA DE BALONCESTO", title, re.I):
            raise ActaError("Falta la identificación de la plantilla.")
        line = " ".join(
            w.text for w in sorted(self.words, key=lambda x: x.left) if abs(w.y - y) < 3
        )
        teams = re.fullmatch(
            r"(?:A Taldea / )?Equipo A (.+?) (?:B Taldea / )?Equipo B (.+)", line, re.I
        )
        details = " ".join(w.text for w in self.words if y + 5 < w.y < y + 22)
        date = re.search(r"\d{2}/\d{2}/\d{4}", details)
        code = re.search(r"\d{5,}", self.section(33, y + 21, 77, y + 36))
        if not (date and teams and code):
            raise ActaError("Faltan datos de la cabecera.")
        return code[0], datetime.strptime(date[0], "%d/%m/%Y").date(), *teams.groups()

    def periods(self):
        # El par de etiquetas A y B de la izquierda se repite en cada línea y en la prórroga.
        labels = sorted(
            (w.y, w.x)
            for w in self.words
            if w.text == "A" and 362 < w.x < 394 and 656 < w.y < 714
        )
        if len(labels) != self.count // 2 + 1:
            raise ActaError("No se reconocen los periodos esperados.")
        scores = []
        for i, (y, x) in enumerate(labels):
            for offset in (0, 109) if i < self.count // 2 else (0,):
                pair = tuple(
                    self.optional_number(x + offset + dx, y) for dx in (24.5, 73.5)
                )
                if i == self.count // 2 and pair == (None, None):
                    continue
                if None in pair:
                    raise ActaError("Periodo incompleto.")
                scores.append(pair)
        final = [
            w
            for w in self.words
            if 712 < w.y < 751 and 546 < w.x < 555 and w.text.isdecimal()
        ]
        if len(final) != 1 or tuple(map(sum, zip(*scores))) != (
            self.optional_number(438, final[0].y),
            int(final[0].text),
        ):
            raise ActaError("Los parciales no cuadran con el final.")
        return tuple(scores)

    def roster(self, away, makes, *, allow_unknown_starters=False):
        first, last = (490, 692) if away else (166, 373)
        if (
            self.count == 4
            and sum(
                first < w.y < last and abs(w.x - 177) < 3.6 and w.text.isdecimal()
                for w in self.words
            )
            >= 5
        ):
            return super().roster(
                away, makes, allow_unknown_starters=allow_unknown_starters
            )
        shirts = sorted(
            (
                w
                for w in self.words
                if first < w.y < last and 135 < w.x < 148 and w.text.isdecimal()
            ),
            key=lambda w: w.y,
        )
        if (
            not 5 <= len(shirts) <= 14
            or len({w.text for w in shirts}) != len(shirts)
            or any(not 11 < b.y - a.y < 15 for a, b in zip(shirts, shirts[1:]))
        ):
            raise ActaError("Plantilla irregular.")
        players = []
        circled = []
        for shirt in shirts:
            row = sorted(
                (w for w in self.words if abs(w.y - shirt.y) < 3.2),
                key=lambda w: w.left,
            )
            name = " ".join(w.text for w in row if w.left >= 38 and w.x < 134)
            if not name:  # Nombre y marca de capitán partidos en dos líneas
                box = (
                    38 * self.scale_x,
                    (shirt.y - 6) * self.scale_y,
                    134 * self.scale_x,
                    (shirt.y + 6) * self.scale_y,
                )
                name = (
                    self.page.crop(box)
                    .extract_text(x_tolerance=1, y_tolerance=1)
                    .replace("\n", " ")
                )
            name = re.sub(r"\s*\(CAP\)\s*", "", name).strip()
            marks = [w for w in row if 148 < w.x < 210 and w.text.lower() == "x"]
            fouls = sum(
                bool(re.fullmatch(r"[PTUD][123]?", w.text))
                for w in row
                if 210 < w.x < 281
            )
            free, twos, threes = [makes[shirt.text, value] for value in (1, 2, 3)]
            points = free + 2 * twos + 3 * threes
            if not name or (not marks and (points or fouls)):
                raise ActaError("La participación no concuerda con la fila.")
            # Algunas hojas marcan los cambios con círculos. Solo se toma el primer periodo.
            first_mark = any(w.x < 162 for w in marks)
            circled.append(
                first_mark
                and any(148 < x < 162 and abs(y - shirt.y) < 3 for x, y in self.circles)
            )
            players.append(
                dict(
                    side="away" if away else "home",
                    number=shirt.text,
                    name=name,
                    played=bool(marks),
                    started=first_mark,
                    points=points,
                    free_throws=free,
                    twos=twos,
                    threes=threes,
                    fouls=fouls,
                )
            )
        if set(n for n, _ in makes) - {w.text for w in shirts}:
            raise ActaError("Falta un dorsal anotador.")
        if sum(p["started"] for p in players) != 5:
            if sum(circled) != 5 and not allow_unknown_starters:
                raise ActaError("Quinteto dudoso.")
            for i, p in enumerate(players):
                p["started"] = circled[i] if sum(circled) == 5 else None
        return tuple(players)
