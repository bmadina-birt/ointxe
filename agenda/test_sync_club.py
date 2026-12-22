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

    def test_skip_unchanged_files_and_bad_origins(self):
        client = Mock()
        self.assertEqual(inspect(client, self.game, "")["status"], "missing")
        self.assertEqual(inspect(client, self.game, "https://example.org/a.pdf")["status"], "unavailable")
        self.game["last"] = dict(version=VERSION, link=hashlib.sha256(self.url.encode()).hexdigest(),
                                 status="pdf", hash="x", checked=datetime.now(timezone.utc).isoformat())
        self.assertIsNone(inspect(client, self.game, self.url))
        client.stream.assert_not_called()

    @patch("agenda.sync_club.time.sleep")
    def test_photo_reanalysis_and_cache(self, _sleep):
        url = self.url[:-3] + "jpg"
        raw = b"\xff\xd8\xffunreadable"
        last = dict(version=3, status="photo", hash="", checked=datetime.now(timezone.utc).isoformat(),
                    link=hashlib.sha256(url.encode()).hexdigest(), etag="", modified="")
        with httpx.Client(transport=httpx.MockTransport(lambda req: httpx.Response(200, content=raw))) as client:
            result = inspect(client, self.game | {"last": last}, url)
        self.assertEqual(result["status"], "photo")
        self.assertEqual(result["version"], 5)
        self.assertEqual(result["hash"], hashlib.sha256(raw).hexdigest())
        self.assertNotIn("players", result)
        self.assertNotIn("guide", result)
        self.assertIsNone(inspect(None, self.game | {"last": last | result}, url))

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

class NextSourcesTests(TestCase):
    def test_basque_matches_both_sides_and_category(self):
        from .importers.basque import match_for, visible
        game = dict(stage='gis-29-620-154-1',day='2026-10-10',side='away',home='Rival A',away='Ointxe')
        row = dict(idCategorySigned='644',idGroup='2879',season='2026',matchDay='2026-10-10 12:00:00',
                   nameLocalTeam='Rival "A"',nameVisitorTeam='OINTXE',idVisitorTeam='16000',
                   categoryRecordVisibility='1',competitionRecordVisibility='1',dmrVisiblePublicPlayerStats='1',
                   resultsVisibles=True)
        self.assertEqual(match_for(game,[row]),row)
        self.assertIsNone(match_for(game,[row,row]))
        self.assertIsNone(match_for(game,[row|dict(nameVisitorTeam='Rival')]))
        self.assertTrue(visible(row))
        self.assertFalse(visible(row|dict(dmrVisiblePublicPlayerStats='0')))

    def test_boxscore(self):
        from .importers.boxscore import extract,FIELDS
        game = dict(side='away',home='A',away='B',day='2026-12-19',score=[20,10])
        head = '<tr>'+''.join('<th>'+v+'</th>' for v in FIELDS)+'</tr>'
        values = ['<img>','10','Ejemplo','18:45','10','3/5 60%','1/2','4/7','1/1',
                  '2','1','3','3','0','0','1','0','0','1','2','17','+6']
        row = '<tr>'+''.join('<td>'+v+'</td>' for v in values)+'</tr>'
        html = ('<div class="fecha">19/12/2026</div>1º C 5/1 2º C 5/2 3º C 5/3 4º C 5/4'
                '<h1>A</h1><table>'+head+'</table><h1>B</h1><table>'+head+row+'</table>')
        p = extract(game,html)['players'][0]
        self.assertEqual((p['box']['seconds'],p['box']['twoAttempts'],p['box']['rebounds'],p['started']),(1125,5,3,True))
        self.assertEqual(extract(game,html.replace('19/12','20/12')),{'status':'date'})
        with self.assertRaises(ValueError):
            extract(game,html.replace('5/4','5/3'))

    def test_four_or_six_and_incomplete(self):
        from .importers.youth import YouthSheet
        f=object.__new__(YouthSheet)
        f.count=6
        f.words=[Word('A',364,368,y) for y in [666,679,692,705]]
        f.words += [Word('5',x-3,x,y) for x in (392,441,501,550) for y in [666,679,692]]
        f.words += [Word('30',x-3,x,727) for x in (436,551)]
        self.assertEqual(f.periods(),((5,5),)*6)
        f.words.pop(6)
        with self.assertRaises(ActaError):
            f.periods()

    @patch("agenda.sync_club.time.sleep")
    @patch("agenda.sync_club.Gisaski")
    def test_partial_group_is_retried_without_losing_other_rows(self, gisaski, sleep):
        from .sync_club import collect
        first = dict(id='gisaski-81', team='club', stamp='s', stage='gis-29-618-8-1', last=None)
        gisaski.return_value.matches.side_effect = [
            [dict(external_id="81", acta_url="")], httpx.ReadTimeout("prueba"),
            [dict(external_id="82", acta_url="")],
        ]
        rows = list(collect(Mock(), [first, first | {"id": "gisaski-82"}]))
        self.assertEqual([r["status"] for r in rows], ["missing", "missing"])
        self.assertEqual(sleep.call_count, 2)

    @patch("agenda.sync_club.publish")
    @patch("agenda.sync_club.collect")
    def test_transport_error_keeps_the_last_successful_check(self, collect, publish):
        from .sync_club import run
        previous = dict(id="uno", team="A", last={"status": "pdf"})
        new = dict(id="dos", team="A", last=None)
        publish.side_effect = [[previous, new], {"pending": 1}]
        collect.return_value = [dict(id=g["id"], team=g["team"], status="unavailable") for g in (previous, new)]
        with patch("builtins.print"):
            self.assertEqual(run(), 1)
        self.assertEqual([row["id"] for row in publish.call_args.args[-1]], ["dos"])

    def test_expired_or_changed_group_is_queried_but_current_group_is_skipped(self):
        from .sync_club import collect
        last = dict(version=VERSION, status="pdf", checked=datetime.now(timezone.utc).isoformat())
        game = dict(id="gisaski-3", stage="gis-29-618-8-1", last=last, team="a", stamp="s", day="2026-10-25")
        with patch("agenda.sync_club.Gisaski") as gisaski:
            self.assertEqual(list(collect(Mock(), [game])), [None])
            gisaski.assert_not_called()
            gisaski.return_value.matches.return_value = [dict(external_id="3", acta_url="")]
            for previous in [None, last | {"status":"unavailable"}, last | {"checked":"2020-01-01T00:00:00Z"}]:
                self.assertEqual(next(collect(Mock(), [game | {"last": previous}]))["status"], "missing")
            self.assertEqual(gisaski.call_count, 3)

    def test_connection_budget_is_per_host_and_resets_after_success(self):
        from .sync_club import Reader, SourcePaused
        calls = []
        def server(request):
            calls.append(request.url.host)
            if request.url.path == "/timeout":
                raise httpx.ConnectTimeout("prueba")
            return httpx.Response(int(request.url.path[1:]))
        with Reader(transport=httpx.MockTransport(server)) as client:
            for _ in range(3):
                client.get("https://a.example/503")
            client.get("https://a.example/200")
            for _ in range(4):
                with self.assertRaises(httpx.ConnectTimeout):
                    client.get("https://a.example/timeout")
            with self.assertRaises(SourcePaused):
                client.get("https://a.example/200")
            self.assertEqual(client.get("https://b.example/200").status_code, 200)
            client.get("https://b.example/429")
            with self.assertRaises(SourcePaused):
                client.get("https://b.example/200")
            self.assertEqual(len(calls), 10)
