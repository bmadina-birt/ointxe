from datetime import date
from unittest import TestCase

import httpx
from bs4 import BeautifulSoup

from agenda.importers.friendlies import discover, parse_row

WEEK = date(2027, 1, 3)
LABEL = "Selección Junior Masculina"
NAME = "MONDRAGON UNIBERTSITATEA"
ROW = """
<table><tbody><tr id="reg_1017345">
<td><div class="left"><div class="equipo">(AMISTOSO) GIPUZKOA</div></div>
<div class="right"><div class="equipo">MONDARGON UNIBERTSITATEA</div></div></td>
<td>30/12/2026, <br>Miércoles</td><td>19:00</td>
<td><a>pol. ibarra (ARETXABALETA)</a></td><td>árbitros y auxiliares</td></tr></tbody></table>
"""


class FriendliesTests(TestCase):
    def setUp(self):
        self.data = {
            "stages": {"gis-29-618-1-2": {}},
            "teams": {c: {"name": NAME, "category": f"Senior Masculina {c}"} for c in ("a", "b", "c")},
            "games": [
                {"homeId": c, "awayId": "", "venue": court, "town": "Aretxabaleta", "day": "2026-10-10"}
                for c, court in (("a", "Pol. Ibarra"), ("a", "Pol. Ibarra"), ("b", "Musakola"))
            ],
        }

    def parse(self, html=ROW):
        return parse_row(BeautifulSoup(html, "html.parser").tr, self.data, WEEK, "170", LABEL)

    def test_ibarra_and_privacy(self):
        self.assertEqual(self.parse(), {
            "key": "1017345", "day": "2026-12-30", "hour": "19:00", "category": "170",
            "label": LABEL, "team": "a", "atHome": False, "opponent": "GIPUZKOA", "inferred": True,
            "venue": "pol. ibarra", "town": "ARETXABALETA",
        })

    def test_scores_preserve_home_order_and_ignore_incomplete_placeholders(self):
        def row(home, away):
            box = (f'<div class="marcador"><span class="local win">{home}</span>'
                   f'<span>-</span><span class="visitante">{away}</span></div>')
            return self.parse(ROW.replace('<div class="right">', box + '<div class="right">'))

        self.assertEqual(row("91", "60")["score"], [91, 60])
        self.assertEqual(row("0", "20")["score"], [0, 20])
        for pair in [("0", "0"), ("91", ""), ("-", "60"), ("91", "1000")]:
            self.assertNotIn("score", row(*pair))

    def test_no_guessing_or_duplicate(self):
        self.assertIsNone(self.parse(ROW.replace("(AMISTOSO)", "")))
        self.assertIsNone(self.parse(ROW.replace("MONDARGON", "OTRA")))
        self.assertIsNone(self.parse(ROW.replace("pol. ibarra", "Musakola")))
        self.data["games"].append(dict(day="2026-12-30", homeId="a", awayId="", home=NAME, away="Gipuzkoa",
                                       venue="Pol. Ibarra", town="Aretxabaleta"))
        self.assertIsNone(self.parse())
        self.data["games"][-1]["homeId"] = "b"
        self.assertIsNone(self.parse())

    def test_exact_name_and_swapped_sides(self):
        self.data["teams"]["x"] = {"name": "Smartlog Ointxe", "category": "Júnior Masculina"}
        game = self.parse(ROW.replace("GIPUZKOA", "SMARTLOG OINTXE").replace("MONDARGON UNIBERTSITATEA", "Easo"))
        self.assertEqual((game["team"], game["opponent"], game["atHome"], game["inferred"]), ("x", "Easo", True, False))

    def test_only_weekly_index_and_special_groups_and_no_false_cancellation(self):
        calls = []

        class Widget:
            def _request(self, **params):
                calls.append((params["f_jornada"], params["f_categoria"]))
                if params["f_jornada"] != WEEK.isoformat() or params["f_categoria"] == "169":
                    raise httpx.ReadTimeout("sin respuesta")
                if params["f_categoria"]:
                    return ROW
                return "".join(
                    f'<div class="agrupacion" data-temporada="29" data-referencia="618" data-jornada="{WEEK}" '
                    f'data-categoria="{cat}" data-grupo="{group}"><div class="competi">{LABEL} - Grupo</div>'
                    '<div data-templatename="jornada-prox"></div></div>'
                    for cat, group in [(1, 3), (170, 0), (169, 0)]
                )

        rows = discover(self.data, lambda msg: None, today=date(2026, 12, 30), widget=Widget())
        self.assertEqual(calls, [(str(WEEK), ""), (str(WEEK), "170"), (str(WEEK), "169"),
                                 ("2027-01-10", ""), ("2026-12-27", "")])
        self.assertEqual(rows, {str(WEEK): {"complete": False, "games": [self.parse()]}})
