import hashlib
from datetime import date, datetime, timezone
from types import SimpleNamespace
from unittest import TestCase
from unittest.mock import Mock, patch

import httpx
from .sync_club import VERSION, inspect, interpret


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
