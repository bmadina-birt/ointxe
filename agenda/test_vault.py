from unittest import TestCase
from unittest.mock import patch

import httpx

from . import vault

GAME = {"id": "gisaski-1234567", "stage": "gis-29-618-8-1", "score": [50, 37],
        "day": "2026-10-10", "homeId": "club"}
RAW = b"%PDF-1.6" + b" " * 90
REF = "L1234567.pdf"
URL = vault.AFED + REF


class ArchiveTests(TestCase):
    def test_scored_public_matches_only_and_reuse_checked_bytes(self):
        plan = {"files": {}, "checks": {}}
        ignored = [GAME | {"score": None}, GAME | {"archived": True}, GAME | {"id": "feb-1234"},
                   GAME | {"stage": "gis-27-560-2-1"}]
        self.assertEqual(vault.candidates(ignored + [GAME], plan, 2e12, {}), [GAME])
        plan["checks"][GAME["id"]] = {"at": 2e12, "ref": REF}
        plan["files"][GAME["id"]] = {"ready": True}
        self.assertEqual(vault.candidates([GAME], plan, 2e12, {}), [])
        self.assertEqual(vault.candidates([GAME], plan, 2e12 + 8*86400000, {}), [GAME])
        with vault.capture() as seen:
            vault.observe(GAME, RAW, URL)
            self.assertEqual(vault.locate(None, None, GAME, 2026, {GAME["id"]: URL}, False, seen), (REF, RAW))
        self.assertIsNone(vault._capture.get())

    @patch("agenda.vault.time.sleep")
    def test_missing_redirect_and_signature(self, _):
        for status, content in [(404, RAW), (403, RAW), (200, b"<html>" * 25), (200, RAW)]:
            with httpx.Client(transport=httpx.MockTransport(lambda req: httpx.Response(status, content=content))) as client:
                self.assertEqual(vault.download(client, URL, False), RAW if status == 200 and content == RAW else b"")
        with httpx.Client(transport=httpx.MockTransport(lambda req: httpx.Response(
                302, headers={"Location": "https://example.org/"}))) as client:
            with self.assertRaises(httpx.HTTPStatusError):
                vault.download(client, URL, False)
        for url in (URL + "?key=123", URL.replace("1234567", "1234568"), "https://example.org/" + REF):
            self.assertEqual(vault.locate(None, None, GAME, 2026, {GAME["id"]: url}, False, {}), ("", None))

    def test_regional_public_page_only_when_visible_and_unambiguous(self):
        game = GAME | {"stage": "gis-29-620-23-1"}
        row = dict(season=2026, idLocalClub="401", matchDay=game["day"], localScore=50, visitorScore=37,
                   matchCallUuid="12345678-9abc-4ccc-a321-123456789012", matchRecord=True,
                   competitionRecordVisibility="1", categoryRecordVisibility="1",
                   dmrVisiblePublicPlayerStats="1", resultsVisibles=True)
        for rows in ([row, row], [row | {"categoryRecordVisibility": "0"}], [row | {"localScore": 33}]):
            self.assertEqual(vault.locate(None, None, game, 2026, rows, True, {}), ("", None))
        self.assertEqual(vault.locate(None, None, game, 2026, [row], True, {}), (row["matchCallUuid"], None))

    @patch.dict("os.environ", {"ACTIONS_ID_TOKEN_REQUEST_URL": "https://token.test/",
                              "ACTIONS_ID_TOKEN_REQUEST_TOKEN": "fixture"})
    def test_identity_isolated_and_storage_limit_preserves_links(self):
        calls = []

        def dispatch(req):
            if req.url.host == "token.test":
                self.assertEqual(req.url.params["audience"], "ointxe-vault")
                return httpx.Response(200, json={"value": "fixture"})
            self.assertEqual(req.url.host, "ointxe.pages.dev")
            self.assertNotIn("2024-25", req.url.path)
            if "/agenda" in req.url.path:
                self.assertNotIn("authorization", req.headers)
                return httpx.Response(200, json={"season": req.url.path.split("/")[-1].replace("-", "/")
                                      if "/agenda/" in req.url.path else "2026/27",
                                      "games": [] if "/agenda/" in req.url.path else [GAME]})
            calls.append(req)
            if req.method == "POST":
                return httpx.Response(200, json={"files": {}, "checks": {}})
            return httpx.Response(507 if req.content == RAW else 200)

        with httpx.Client(transport=httpx.MockTransport(dispatch)) as api, patch.object(
                vault, "groups", return_value={GAME["id"]: URL}):
            totals = vault.run(api, None, {GAME["id"]: (URL, RAW)}, float("inf"))
        self.assertEqual(totals["saved"], 0)
        self.assertEqual(totals["visible"], 1)
        self.assertEqual([r.content for r in calls].count(RAW), 1)
        self.assertTrue(any(REF.encode() in r.content and RAW not in r.content for r in calls))
