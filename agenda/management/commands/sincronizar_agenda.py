from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta

import httpx
from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.utils import timezone

from agenda.importers import feb
from agenda.importers.calendar_client import CalendarClient
from agenda.importers.gisaski import Gisaski
from agenda.ingestion import feb_stage, gis_stage_code, save_feb, save_gis_group
from agenda.models import Entry, Provider, Stage, TeamIdentity


class Command(BaseCommand):
    help = "Actualiza los partidos de Ointxe desde las páginas públicas de competición."

    def add_arguments(self, parser):
        parser.add_argument("--descubrir", action="store_true", help="Busca también equipos y cuadros nuevos.")
        parser.add_argument("--fuente", choices=("gisaski", "feb", "todas"), default="todas")

    def handle(self, *args, **options):
        season = settings.ACTIVE_SEASON
        if season != "2026/27":
            raise CommandError("Actualiza primero los identificadores federativos de la nueva temporada.")
        observed_at = timezone.now()
        errors, total = [], 0
        with CalendarClient(timeout=18, follow_redirects=True, headers={"User-Agent": "OintxeAgenda/0.1"}) as client:
            if options["fuente"] != "feb":
                gis = Gisaski(client)
                total += self.sync_gis(gis, season, observed_at, options["descubrir"], errors)
            if options["fuente"] != "gisaski":
                try:
                    total += self.sync_feb(client, season, observed_at, errors, options["descubrir"])
                except (httpx.HTTPError, ValueError) as error:
                    errors.append(f"FEB: {error}")
            if client.retries:
                self.stdout.write(
                    f"Consultas repetidas: {sum(client.retries.values())}. Recuperadas: {client.recovered}."
                )
        self.stdout.write(f"{total} partidos procesados.")
        if errors:
            for message in errors:
                self.stderr.write(self.style.WARNING(message))
            raise CommandError("Algunas consultas fallaron. Se conservaron sus datos anteriores.")

    def sync_gis(self, gis, season, observed_at, discover, errors):
        tracked = set(Stage.objects.filter(
            competition__season=season, code__startswith="gis-29-",
        ).values_list("code", flat=True))
        known_categories = {tuple(key.split("-")[2:4]) for key in tracked}
        known_teams = set(TeamIdentity.objects.filter(provider=Provider.GISASKI).values_list("external_id", flat=True))
        references = ("618", "619", "620", "621", "633") if discover or not tracked else ("618", "619", "620", "621")
        day = timezone.localdate()
        round_date = (day + timedelta(days=6 - day.weekday())).isoformat()
        selected = []
        for reference in references:
            try:
                groups = gis.groups("29", reference)
                for group in groups:
                    if group.reference == "621" and group.category == "37":
                        continue
                    tracked_group = gis_stage_code(group) in tracked
                    same_league = reference != "619" and (group.reference, group.category) in known_categories
                    if discover or not tracked or tracked_group or same_league:
                        selected.append((group, tracked_group))
            except (httpx.HTTPError, ValueError) as error:
                errors.append(f"Gisaski, referencia {reference}: {error}")

        def fetch(item):
            group, tracked_group = item
            try:
                fixtures = gis.matches(group, known_teams, refresh_existing=tracked_group)
            except (httpx.HTTPError, ValueError) as error:
                return group, [], {}, f"Gisaski, {group.category_name}, {group.group_name}: {error}"
            standings, warning = {}, ""
            if fixtures and reference_for_standings(group):
                try:
                    standings = gis.standings(group, round_date)
                except (httpx.HTTPError, ValueError) as error:
                    warning = f"Clasificación de {group.category_name}, {group.group_name}: {error}"
            return group, fixtures, standings, warning

        total = 0
        with ThreadPoolExecutor(max_workers=2) as workers:
            for group, fixtures, standings, warning in workers.map(fetch, selected):
                if warning:
                    errors.append(warning)
                total += save_gis_group(season, group, fixtures, standings, observed_at)
        return total

    def sync_feb(self, client, season, observed_at, errors, all_details):
        rows = feb.parse_calendar(feb.calendar_html(client))
        today = timezone.localdate()
        for row in rows:
            day = date.fromisoformat(row["date"])
            if not all_details and abs((day - today).days) > 21:
                continue
            try:
                response = client.get(row["source_url"])
                response.raise_for_status()
                row.update(feb.details(response.text))
            except httpx.HTTPError as error:
                errors.append(f"Ficha FEB {row['external_id']}: {error}")
        total = save_feb(season, rows, observed_at)
        standings = feb.standings(client)
        try:
            feb.enrich_standings(client, standings)
        except (httpx.HTTPError, ValueError) as error:
            self.stderr.write(self.style.WARNING(f"Comparativa de LF2 no disponible: {error}"))
        stage = feb_stage(season)
        stage.standings = standings
        stage.standings_at = observed_at.date()
        stage.save(update_fields=["standings", "standings_at"])
        club = next(row for row in standings if row["identity"] == feb.LF2_TEAM)
        Entry.objects.filter(stage=stage, team__identities__provider=Provider.FEB).update(
            position=club["position"], played=club["played"], standing_at=observed_at.date(),
        )
        return total


def reference_for_standings(group):
    return group.reference != "619" and group.group_name.lower() != "copa"
