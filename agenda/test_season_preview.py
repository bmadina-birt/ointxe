from unittest import TestCase
from unittest.mock import Mock

from .season_preview import scan
from .importers.gisaski import Group


class SeasonTests(TestCase):
    def setUp(self):
        self.candidate = {"season": "2026/27", "id": "29", "refs": {
            "provincial": "618", "schools": "619", "region": "620", "state": "621", "local": "633",
        }}
        self.source = Mock()
        self.source.groups.side_effect = lambda season, ref: (
            [Group(season, ref, "4", "1", "Júnior", "A")] if ref == "618" else []
        )
        self.fixture = {
            "external_id": "254", "date": "2026-10-12", "home_key": "29-618-4", "away_key": None,
            "home_name": "Ointxe", "acta_url": "private", "private": "private",
        }

    def test_inventory(self):
        self.source.matches.return_value = [self.fixture, self.fixture, dict(
            self.fixture, date="2026-09-10", external_id="250", away_key="29-618-7", away_name="Taldea",
        )]
        data = scan(self.source, self.candidate)
        self.assertEqual(self.source.groups.call_count, 5)
        self.assertEqual(data["games"], 2)
        self.assertEqual(len(data["entries"]), 2)
        self.assertEqual(data["entries"][0]["first"], "2026-09-10")
        self.assertNotIn("private", str(data))

    def test_reject_other_campaign_and_unfinished_readings(self):
        for change in (dict(date="2025-11-07"), dict(away_key="28-619-1"), dict(home_key="29-619-7")):
            self.source.matches.return_value = [dict(self.fixture, **change)]
            with self.assertRaises(ValueError):
                scan(self.source, self.candidate)
        with self.assertRaises(TimeoutError):
            scan(self.source, self.candidate, seconds=-1)
