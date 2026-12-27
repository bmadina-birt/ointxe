import hashlib
from datetime import date, datetime, timezone
from types import SimpleNamespace
from unittest import TestCase
from unittest.mock import Mock, patch

import httpx
from .sync_club import VERSION, inspect, interpret
from .importers.acta import DigitalSheet, Word, ActaError, ScannedSheet


class SyncTests(TestCase):
    def setUp(self):
        self.game = dict(id="ficticio", team="jma", side="away", stamp="v1", last=None,
                         day="2026-10-25", home="A", away="B", score=[10, 20])
        self.url = "https://www.afedegi.com/baloncesto/uploads/actas/baloncesto/test.pdf"

    def test_scan_with_stray_text_uses_the_image_reader_but_an_emblem_does_not(self):
        page = SimpleNamespace(width=595, height=842, chars=[{"text": " "}],
                               images=[{"width": 425, "height": 599}], extract_words=lambda: [])
        with self.assertRaises(ScannedSheet):
            DigitalSheet(page)
        page.images = [{"width": 105, "height": 47}]
        with self.assertRaises(ActaError) as error:
            DigitalSheet(page)
        self.assertNotIsInstance(error.exception, ScannedSheet)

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
        self.assertEqual(result["version"], 6)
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

    def test_legacy_periods_and_first_jersey(self):
        from collections import Counter
        reader = object.__new__(DigitalSheet)
        reader.circles = []
        reader.words = [Word("A", 366, 368, 671), Word("7", 175, 177, 175),
                        Word("Prueba", 43, 62, 175), Word("X", 190, 192, 175)]
        for y in (671, 683.6):
            for x in (392.4, 441.4, 501.5, 550.5):
                reader.words.append(Word("2", x, x, y))
        reader.words.extend(Word("8", x, x, 724) for x in (436.5, 550.5))
        self.assertEqual(reader.periods(), ((2, 2),) * 4)
        row, = reader.roster(False, Counter(), allow_unknown_starters=True)
        self.assertEqual((row["number"], row["points"]), ("7", 0))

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
        overtime = html.replace('5/4','3/2 Pro. 1 2/2')
        self.assertEqual(extract(game,overtime)['periods'][-1], (2,2))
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

    def test_short_cache_for_verified_pending_gisaski_only(self):
        from datetime import timedelta
        from .sync_club import collect, fresh
        now = datetime.now(timezone.utc)
        checked = (now - timedelta(hours=15)).isoformat()
        old = (now - timedelta(hours=17)).isoformat()
        game = dict(id="gisaski-3", stage="gis-29-618-8-1", team="a", stamp="s",
                    day=(now.date() - timedelta(days=40)).isoformat())
        latest = dict(version=VERSION, checked=checked, status="missing", hash="")
        with patch("agenda.sync_club.Gisaski") as remote:
            for status in ("missing", "invalid", "format"):
                last = latest | {"status": status, "hash": "" if status == "missing" else "a"*64}
                self.assertEqual(list(collect(Mock(), [game | {"last": last}])), [None])
                self.assertFalse(fresh(game | {"last": last | {"checked": old}}))
                self.assertFalse(fresh(game | {"last": last | {"version": VERSION-1}}))
                self.assertFalse(fresh(game | {"last": last, "stage": "gis-29-620-7-1"}))
            remote.assert_not_called()
        for status in ("invalid", "format", "unavailable"):
            self.assertFalse(fresh(game | {"last": latest | {"status": status}}))
        self.assertIsNone(inspect(None, game | {"last": latest}, ""))
        result = inspect(None, game | {"last": latest | {"checked": old}}, "")
        self.assertEqual(result["status"], "missing")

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

class RecoveryTests(TestCase):
    @patch.dict("os.environ", ACTIONS_ID_TOKEN_REQUEST_URL="https://actions.invalid/token",
                ACTIONS_ID_TOKEN_REQUEST_TOKEN="unit")
    def test_scope_is_sent_on_every_write(self):
        from .sync_club import publish

        def transport(request):
            if request.method == 'GET':
                return httpx.Response(200, json={"value": "test-token"})
            self.assertEqual(request.headers["X-Club-ID"], "ointxe")
            self.assertEqual(request.headers["X-Club-Season"], "2026/27")
            return httpx.Response(200, json={"ok": True})

        with httpx.Client(transport=httpx.MockTransport(transport)) as api:
            for path in ("plan", "batch", "status"):
                self.assertEqual(publish(api, path), {"ok": True})

    def setUp(self):
        self.game = dict(team="uno", stage="gis-29-618-8-1", id="gisaski-12", day="2026-12-01",
                         stamp="x", last=None)
        self.old = self.game | dict(id="gisaski-15", last={"status":"invalid"})
        self.feb = self.game | dict(id="feb-123", stage="2026-feb-lf2-b")

    @patch("agenda.sync_club.publish")
    @patch("agenda.sync_club.collect")
    def test_only_failed_games_are_checked_again_and_counts_are_anonymous(self, collect, publish):
        from .sync_club import base, synchronize
        pause = Mock()
        collect.side_effect = [[None, base(self.old),base(self.game)], [base(self.old), base(self.game,status="missing")]]
        publish.side_effect = [{"pending":1},{}]
        totals = synchronize(None,[self.feb,self.old,self.game],True,pause)
        self.assertEqual(collect.call_args.args[1], [self.old, self.game])
        pause.assert_called_once_with(65)
        self.assertEqual([x["id"] for x in publish.call_args_list[0].args[2]],[self.game["id"]])
        summary = publish.call_args.args[2]
        self.assertEqual(summary["sources"]["gisaski"],dict(total=2,retried=2,recovered=1,unavailable=1))
        self.assertNotIn("gisaski-15",str(summary))
        self.assertEqual(totals["kept"],1)
        self.assertEqual(totals["unavailable"],1)

    @patch("agenda.sync_club.publish",return_value={})
    def test_explicit_refusal_only_pauses_that_federation(self, publish):
        from .sync_club import base, synchronize
        def fail(reader,games):
            reader.refused.add("www.gisaski.eus")
            return [base(g) for g in games]
        with patch("agenda.sync_club.collect",side_effect=fail) as collect:
            totals = synchronize(None, [self.feb,self.game], True, Mock())
        self.assertEqual(collect.call_args.args[1],[self.feb])
        self.assertEqual(totals["unavailable"],2)

    @patch("agenda.sync_club.time.sleep")
    @patch("agenda.sync_club.Gisaski")
    def test_timeout_does_not_inflate_outages_for_fresh_games(self, gisaski, wait):
        from .sync_club import collect
        last = dict(version=VERSION,status="pdf",checked=datetime.now(timezone.utc).isoformat())
        gisaski.return_value.matches.side_effect = httpx.ConnectTimeout("test")
        rows = list(collect(Mock(),[self.old | {"last":last},self.game]))
        self.assertIsNone(rows[0])
        self.assertEqual(rows[1]["status"],"unavailable")

    @patch.dict("os.environ", ACTIONS_ID_TOKEN_REQUEST_URL="https://actions.invalid/token",
                ACTIONS_ID_TOKEN_REQUEST_TOKEN="unit")
    def test_backup_sends_only_the_dedicated_identity_and_does_not_retry_forbidden(self):
        from .sync_club import backup
        for code in (403, 200):
            def transport(request):
                if request.method == 'GET':
                    self.assertEqual(request.url.params["audience"], "ointxe-backup")
                    return httpx.Response(200, json={"value": "test-token"})
                self.assertEqual(request.headers["Authorization"], "Bearer test-token")
                self.assertEqual(request.content, b"")
                self.assertEqual(request.url.path, "/api/respaldo")
                return httpx.Response(code, json={"ok": True})

            with httpx.Client(transport=httpx.MockTransport(transport)) as api:
                with patch("builtins.print"), patch("agenda.sync_club.time.sleep") as pause:
                    self.assertEqual(backup(api), code == 200)
                pause.assert_not_called()


class TallyTests(TestCase):
    def test_scoring_and_clear_entries_only(self):
        from .importers.tally import reviewed_lines
        roster = [('0', 'a', 'A'), ('9', None, None), ('7', 'b', 'B'), ('4', 'c', 'C')]
        result = reviewed_lines([('0', 2), ('0', 3), ('9', 6)], 6, roster,
                                checkpoints=(0, 3, 3, 6), entered=('0', '7'))
        self.assertEqual([(r['name'], r['points']) for r in result], [('A', 3), ('B', 0), ('#9', 3)])
        for row in result:
            self.assertTrue(row['played'])
            for k in ('started', 'fouls', 'free_throws', 'twos', 'threes'):
                self.assertIsNone(row[k])

    def test_reject_gaps_overshoots_and_inconsistent_periods(self):
        from .importers.tally import tally
        for seq, goal, periods in [([], 0, ()), ([2, 6], 6, ()), ([2, 2], 2, ()),
                                   ([2, 5], 5, (3,)), ([2, 5], 5, (5, 2)),
                                   ([2, 3], 4, ()), ([2, 4], 3, ())]:
            with self.subTest(seq=seq, goal=goal, periods=periods), self.assertRaises(ValueError):
                tally([('8', n) for n in seq], goal, checkpoints=periods)

    def test_no_unknown_shirts_or_duplicate_identities(self):
        from .importers.tally import reviewed_lines
        for extra in [('9', None, None), ('7', 'id', 'B'), ('7', 'other', 'á'),
                      ('7', 'other', None), ('7', None, 'B')]:
            with self.subTest(extra=extra), self.assertRaises(ValueError):
                reviewed_lines([('9', 2)], 2, [('9', 'id', 'A'), extra])
        with self.assertRaises(ValueError):
            reviewed_lines([('9', 2)], 2, [('9', 'id', 'A')], entered=['7'])
        with self.assertRaises(ValueError):
            reviewed_lines([('9', 2)], 2, [('7', 'id', 'A')])


class ArchiveAuditTests(TestCase):
    def test_inventory_preserves_same_day_games_and_omits_links(self):
        from .archive_audit import inventory

        site = Mock()
        site.groups.side_effect = lambda yr, ref: [SimpleNamespace(category_name="Junior")] if ref == "560" else []
        game = dict(date="2025-02-01", home_name="A", away_name="B", home_score=57, away_score=56,
                    external_id="1", acta_url="private")
        site.matches.return_value = [game, game, dict(game, external_id="2")]
        counts = inventory(site)
        self.assertEqual(counts["candidatos"], 2)
        self.assertEqual(counts["con_enlace_5x5"], 2)
        self.assertNotIn("private", str(counts))
        site.matches.return_value = [game, dict(game, away_score=54)]
        with self.assertRaises(ValueError):
            inventory(site)
