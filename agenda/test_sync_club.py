import hashlib
from datetime import date, datetime, timezone
from types import SimpleNamespace
from unittest import TestCase
from unittest.mock import Mock, patch

import httpx
from .sync_club import VERSION, inspect, interpret
from .importers.acta import DigitalSheet, Word, ActaError


class SyncTests(TestCase):
    def setUp(self):
        self.game = dict(id="ficticio", team="jma", side="away", stamp="v1", last=None,
                         day="2026-10-25", home="A", away="B", score=[10, 20])
        self.url = "https://www.afedegi.com/baloncesto/uploads/actas/baloncesto/test.pdf"

    def test_selects_only_our_team_and_rejects_mismatch(self):
        result = SimpleNamespace(home_name="A", away_name="B", date=date(2026, 10, 25), score=(10, 20),
                                 players=[dict(side="home", number="2"), dict(side="away", number="4")],
                                 period_scores=[])
        self.assertEqual(interpret(self.game, result)["players"], [{"number": "4"}])
        for key, value, reason in [("day","2026-10-26","date"), ("home","C","teams"), ("score",[20,0],"score")]:
            self.assertEqual(interpret(self.game | {key: value}, result), {"status": reason})

    def test_skip_images_unchanged_files_and_bad_origins(self):
        client = Mock()
        self.assertEqual(inspect(client, self.game, "")["status"], "missing")
        self.assertEqual(inspect(client, self.game, self.url[:-3]+"jpg")["status"], "photo")
        self.assertEqual(inspect(client, self.game, "https://example.org/a.pdf")["status"], "unavailable")
        self.game["last"] = dict(version=VERSION, link=hashlib.sha256(self.url.encode()).hexdigest(),
                                 status="pdf", hash="x", checked=datetime.now(timezone.utc).isoformat())
        self.assertIsNone(inspect(client, self.game, self.url))
        client.stream.assert_not_called()

    @patch("agenda.sync_club.time.sleep")
    def test_conditional_download(self, _sleep):
        self.game["last"] = dict(version=VERSION, link=hashlib.sha256(self.url.encode()).hexdigest(),
                                 status="pdf", hash="x", checked="2020-01-01T00:00:00Z", etag="abc", modified="")
        def handle(request):
            self.assertEqual(request.headers["If-None-Match"],"abc")
            return httpx.Response(304)
        with httpx.Client(transport=httpx.MockTransport(handle)) as client:
            self.assertTrue(inspect(client, self.game, self.url)["unchanged"])

    def test_only_reviewed_rival_changes_are_accepted(self):
        game = self.game | dict(id="gisaski-3293822", home="OINTXE JMA", away="NATURKLIMA ASKATUAK GIPUZKOA", side="home")
        result = SimpleNamespace(home_name="OINTXE JMA", away_name="ASKATUAK GIPUZKOA",
                                 date=date(2026, 10, 25), score=(10, 20), players=[], period_scores=[])
        self.assertEqual(interpret(game, result)["status"], "pdf")
        self.assertEqual(interpret(game | {"id": "otro"}, result)["status"], "teams")
        self.assertEqual(interpret(game | {"home": "JMA OINTXE"}, result)["status"], "teams")

    def test_fourteen_rows_and_uncertain_starters(self):
        reader = object.__new__(DigitalSheet)
        reader.words = []
        for i in range(14):
            y = 182 + i*13.23
            reader.words.extend([Word(str(i), 174, 177, y), Word("Prueba", 43, 62, y), Word("X", 190, 192, y)])
        reader.circles = [(192, 182+i*13.23) for i in (0, 3, 5, 6, 13)]
        from collections import Counter
        makes = Counter({("13", 3): 1})
        roster = reader.roster(False, makes)
        self.assertEqual(len(roster), 14)
        self.assertTrue(roster[-1]["started"])
        self.assertEqual(roster[-1]["points"], 3)
        reader.circles.pop()
        with self.assertRaises(ActaError):
            reader.roster(False, makes)
        self.assertTrue(all(p["started"] is None for p in reader.roster(False, makes, allow_unknown_starters=True)))
