from unittest import TestCase

from .archive_2024 import align, calendar, team_key


class ArchiveTests(TestCase):
    def setUp(self):
        self.home = "27-562-202"
        self.match = {
            "external_id": "1",
            "home_key": self.home,
            "away_key": None,
            "home_name": "MU",
            "away_name": "Rival A",
            "date": "2025-01-05",
            "time": "12:00",
            "home_score": 67,
            "away_score": 95,
            "status": "final",
            "venue": "Ibarra",
            "town": "Aretxabaleta",
            "round_label": "Jornada 1",
            "source_url": "https://www.gisaski.eus/es/competicion/calendario/",
            "acta_url": "private",
        }
        self.other = {
            "id": "feb-123",
            "side": "home",
            "team": self.home,
            "score": [67, 95],
            "home": "MU",
            "away": 'Rival "A"',
            "day": "2025-01-04",
            "hour": "16:00",
        }
        self.block = {
            "g": {
                "season": "27",
                "reference": "562",
                "category": "21",
                "group": "1",
                "category_name": "Tercera FEB",
                "group_name": "AA",
            },
            "matches": [self.match],
            "table": {},
        }

    def test_calendar(self):
        data = calendar([self.block], [self.other], "2026-12-29T11:00:00Z")
        game = data["games"][0]
        self.assertEqual(game["day"], "2025-01-04")
        self.assertEqual(game["hour"], "16:00")
        self.assertEqual(game["homeId"], team_key("27-561-283"))
        self.assertEqual(game["id"], "feb-123")
        self.assertNotIn("private", str(data))

    def test_ambiguity(self):
        for other in (
            {"score": [68, 95]},
            {"day": "2025-01-09"},
            {"away": "Rival B"},
            {"side": "away"},
        ):
            with self.assertRaises(ValueError):
                align([self.match], [self.other | other])
        with self.assertRaises(ValueError):
            align([self.match, self.match | {"external_id": "2"}], [self.other])
        with self.assertRaises(ValueError):
            align([self.match], [self.other, self.other])
        with self.assertRaises(ValueError):
            calendar([self.block], [], "2026-12-29T11:00:00Z")
