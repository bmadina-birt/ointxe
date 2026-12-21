import json
from datetime import date, datetime, timedelta
from io import StringIO
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.test import TestCase
from django.urls import reverse

from .importers.gisaski import Group
from .ingestion import DATA_DIR, load_snapshot, save_gis_group
from .models import Competition, Fixture, PlayerLine, Provider, ScoreSheet, TeamIdentity


SNAPSHOT = DATA_DIR / "temporada-2026-27.json"


class AgendaTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        load_snapshot(SNAPSHOT)
        cls.match = Fixture.objects.get(provider=Provider.GISASKI, external_id="3290375")

    def test_same_name_in_two_competitions_keeps_distinct_teams(self):
        oro, participation, group_one = [
            TeamIdentity.objects.get(provider=Provider.GISASKI, external_id=key).team
            for key in ("29-618-87", "29-618-747", "29-618-748")
        ]
        self.assertEqual(oro.name, participation.name)
        self.assertEqual(group_one.name, "OINTXE JMA")
        self.assertEqual(len({oro.pk, participation.pk, group_one.pk}), 3)
        self.assertEqual(oro.pilot, True)
        self.assertEqual(participation.pilot, False)
        checked = self.client.get(reverse("agenda:team", args=[group_one.code]))
        self.assertContains(checked, "Cruce de acceso a Plata contra el 1.º del grupo 2")

    def test_cup_and_promotion_follow_the_published_format(self):
        male = Competition.objects.get(code="2026-618-167")
        female = Competition.objects.get(code="2026-618-168")
        self.assertEqual(male.cup, Competition.Cup.INCLUDED)
        self.assertEqual(female.cup, Competition.Cup.NONE)
        self.assertTrue(male.stages.filter(kind="cup").exists())
        self.assertContains(
            self.client.get(reverse("agenda:competition", args=[female.code])),
            "jornada del 13 de diciembre", status_code=200,
        )

    def test_only_home_matches_of_selected_team(self):
        response = self.client.get(reverse("agenda:weekend"), {
            "semana": "2026-11-29", "equipo": self.match.home_team.code, "lado": "local",
        })
        self.assertEqual(response.context["start"], date(2026, 11, 23))
        self.assertEqual([m for _, day in response.context["days"] for m in day], [self.match])
        self.assertContains(response, "ORDIZIA")

    def test_same_fixture_is_updated_and_snapshot_cannot_undo_it(self):
        data = json.loads(SNAPSHOT.read_text(encoding="utf-8"))
        entry = next(x for x in data["gisaski"] if x["group"]["category"] == "8")
        match = next(item for item in entry["rows"] if item["external_id"] == self.match.external_id)
        match["date"] = "2026-11-29"
        fresh = datetime.fromisoformat(data["observed_at"]) + timedelta(minutes=10)
        original_count = Fixture.objects.count()
        save_gis_group(data["season"], Group(**entry["group"]), [match], {}, fresh)
        load_snapshot(SNAPSHOT)
        self.match.refresh_from_db()
        self.assertEqual(self.match.date, date(2026, 11, 29))
        self.assertEqual(Fixture.objects.count(), original_count)

    def test_individual_results_are_only_visible_with_permission(self):
        sheet = ScoreSheet.objects.create(fixture=self.match, origin=ScoreSheet.Origin.MANUAL)
        PlayerLine.objects.create(
            scoresheet=sheet, side=PlayerLine.Side.HOME, number="4", name="Jugadora ficticia", points=5,
        )
        url = reverse("agenda:fixture", args=[self.match.pk])
        upload = reverse("agenda:upload_acta", args=[self.match.pk])
        self.assertNotContains(self.client.get(url), "Jugadora ficticia")
        self.assertEqual(self.client.get(upload).status_code, 403)
        user = get_user_model().objects.create_superuser("testing")
        self.client.force_login(user)
        permitted = self.client.get(url)
        self.assertContains(permitted, "Jugadora ficticia")
        self.assertIn("private", permitted.headers["Cache-Control"])
        self.assertContains(self.client.get(upload), "Leer PDF")

    def test_public_export_generates_linked_pages_without_scoresheet_data(self):
        acta_url = "https://www.gisaski.eus/actas/privada.pdf"
        Fixture.objects.filter(pk=self.match.pk).update(
            acta_url=acta_url, acta_issue="Incidencia interna", notice="Observación interna",
            statistics_url=acta_url,
        )
        sheet = ScoreSheet.objects.create(fixture=self.match, origin=ScoreSheet.Origin.MANUAL)
        PlayerLine.objects.create(
            scoresheet=sheet, side=PlayerLine.Side.HOME, number="4", name="Jugadora ficticia", points=5,
        )
        with TemporaryDirectory() as temporary:
            output = Path(temporary) / "dist"
            with patch("agenda.management.commands.exportar_agenda.timezone.localdate", return_value=date(2026, 11, 29)):
                call_command("exportar_agenda", salida=output, stdout=StringIO())

            match_route = reverse("agenda:fixture", args=[self.match.pk])
            agenda = (output / "index.html").read_text(encoding="utf-8")
            match_page = (output / match_route.strip("/") / "index.html").read_text(encoding="utf-8")
            self.assertIn(f'href="{match_route}"', agenda)
            self.assertIn('href="/semanas/2026-11-23/"', match_page)
            self.assertIn("ORDIZIA", match_page)
            self.assertIn("83", match_page)
            for private in (acta_url, "Incidencia interna", "Observación interna", "Jugadora ficticia",
                            "/entrar/", "/gestion/", "/acta/"):
                self.assertNotIn(private, match_page)
            self.assertTrue((output / "static/agenda/week_filters.js").is_file())
            self.assertTrue((output / "equipos" / self.match.home_team.code / "index.html").is_file())
            self.assertTrue((output / "competiciones/2026-618-168/index.html").is_file())


class FuenteCompeticionTests(TestCase):
    def test_cambio_de_fecha_prevalece_sobre_jornada_original(self):
        from bs4 import BeautifulSoup
        from .importers.gisaski import match_from

        html = """
        <div class="card"><header>Jornada 14 (20/12/2026)</header>
        <div class="date">20/12/2026</div>
        <div class="metas"><a data-partido="3290387"></a><span class="time">11:00</span></div>
        <div class="partidoVinculado">Adelantado al 13/12/2026</div>
        <div class="row partido">
          <div class="left"><a class="fichaEquipo" href="?equipo=87"><span class="equipo">JMA OINTXE</span></a></div>
          <div class="right"><span class="equipo">Visitante</span></div>
        </div></div>"""
        group = Group("29", "618", "8", "1", "Cadete", "ORO")
        entry = match_from(BeautifulSoup(html, "html.parser").select_one(".partido"), group, {"29-618-87"})
        self.assertEqual(entry["date"], "2026-12-13")

    def test_suspension_anunciada_en_la_fila_vinculada(self):
        from bs4 import BeautifulSoup
        from .importers.gisaski import match_from
        from .management.commands.exportar_club import public_status

        html = """
        <div class="card"><header>Jornada 1 (20/12/2026)</header>
        <div class="date">20/12/2026</div>
        <div class="metas"><a data-partido="123"></a><span class="time">10:45</span></div>
        <div class="row partidoVinculado"><div class="danger">Partido suspendido.</div></div>
        <div class="row partido">
          <div class="left"><span class="equipo">Local</span></div>
          <div class="right"><a class="fichaEquipo" href="?equipo=704"><span class="equipo">Ointxe</span></a></div>
        </div></div>"""
        group = Group("29", "618", "245", "9", "Mini", "A-2")
        row = BeautifulSoup(html, "html.parser").select_one(".partido")
        entry = match_from(row, group, {"29-618-704"})
        self.assertEqual(entry["date"], "2026-12-20")
        self.assertIsNone(entry["home_score"])
        match = Fixture(status=entry["status"], notice=entry["notice"])
        self.assertEqual(public_status(match), "suspended")
        match.notice = "Partido cancelado."
        self.assertEqual(public_status(match), "cancelled")

    def test_la_feb_debe_cuadrar_aciertos_y_tanteo(self):
        from .importers.feb import parse_team_totals

        values = {
            "puntos": 786, "tiros dos": "228/527", "tiros tres": "62/221", "tiros libres": "144/225",
            "rebotes total": 519, "asistencias": 149, "recuperaciones": 125,
            "perdidas": 224, "tapones favor": 19, "valoracion": 849,
        }
        html = '<table><tr><td class="equipo"><a href="?i=1008896">Smartlog</a></td><td class="partidos">11</td>'
        html += "".join(f'<td class="{k}"><span class="tot">{v}</span></td>' for k, v in values.items())
        html += "</tr></table>"
        result = parse_team_totals(html)["1008896"]
        self.assertEqual(result["rebounds"], 519)
        self.assertEqual(result["three"], [62, 221])
        with self.assertRaises(ValueError):
            parse_team_totals(html.replace("786", "787"))
