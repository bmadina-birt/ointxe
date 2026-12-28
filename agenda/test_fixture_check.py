from unittest import TestCase
from unittest.mock import Mock

from .importers.fixture_check import audit, difference
from .importers.basque import match_for


class FixtureChecks(TestCase):
    def setUp(self):
        self.game = dict(stage="gis-29-620-23-1", id="gisaski-1", status="scheduled", homeId="mu",
                         day="2027-02-14", hour="18:00", home="A", away="B", score=None)
        self.row = dict(season=2026, idGroup="2876", idCategorySigned="641", idLocalTeam="15998",
                        nameLocalTeam="A", nameVisitorTeam="B", matchDay="2027-02-13 18:00:00",
                        resultsVisibles=True, localScore="20", visitorScore="0")

    def test_move_is_detected_but_not_accepted_for_a_sheet(self):
        self.assertIn("2027-02-13", difference(self.game, [self.row]))
        self.assertIsNone(match_for(dict(self.game, side="home"), [self.row]))
        self.assertEqual(self.game["day"], "2027-02-14")
        self.assertIn("única", difference(self.game, [self.row, self.row]))
        self.assertIn("única", difference(self.game, [dict(self.row, idGroup="other")]))

    def test_public_score_and_missing_group(self):
        game = dict(self.game, day="2027-02-13", score=[20, 0])
        self.assertFalse(difference(game, [self.row]))
        self.assertIn("marcador", difference(game, [dict(self.row, localScore="35")]))
        self.assertFalse(difference(game, [dict(self.row, resultsVisibles=False, localScore="35")]))
        for change in (dict(resultsVisibles=False), dict(localScore=None)):
            report = {"times": {}}
            difference(game, [dict(self.row, **change)], report)
            self.assertEqual(report["unverified"], [game["id"]])
        logs, factory = [], Mock()
        factory.return_value.group.side_effect = [OSError("private"), [self.row]]
        audit([dict(game, stage="gis-29-620-24-2"), game, dict(game, status="postponed")],
              logs.append, factory)
        self.assertEqual(factory.return_value.group.call_count, 2)
        self.assertIn("1 de 2", logs[-1])
        self.assertNotIn("private", str(logs))

    def test_report_contains_only_schedules_and_public_identifiers(self):
        factory = Mock()
        factory.return_value.group.return_value = [dict(self.row, remark="private")]
        new = dict(self.game, stage="gis-29-620-555-1", id="gisaski-2")
        report = audit([dict(self.game, score=[1, 0]), new], lambda _: None, factory)
        self.assertEqual(report, {"total": 2, "times": {"gisaski-1": ["2027-02-13", "18:00"]},
                                  "scores": ["gisaski-1"], "unmapped": ["gis-29-620-555-1"]})
