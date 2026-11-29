from pathlib import Path

import httpx
from django.core.management.base import BaseCommand, CommandError

from agenda.importers.acta import MAX_PDF_BYTES, ActaError
from agenda.models import Fixture, Provider
from agenda.scoresheets import download_pdf, import_scoresheet


class Command(BaseCommand):
    help = "Importa un acta del piloto, desde un PDF local o su enlace público."

    def add_arguments(self, parser):
        parser.add_argument("partido", help="Identificador de partido en Gisaski.")
        parser.add_argument("archivo", nargs="?", type=Path)
        parser.add_argument("--reemplazar", action="store_true")
        parser.add_argument("--aceptar-fecha-distinta", action="store_true")

    def handle(self, *args, **options):
        try:
            fixture = Fixture.objects.get(provider=Provider.GISASKI, external_id=options["partido"])
        except Fixture.DoesNotExist as exc:
            raise CommandError("Primero carga el partido en la agenda.") from exc
        try:
            if filename := options["archivo"]:
                with filename.open("rb") as file:
                    data = file.read(MAX_PDF_BYTES + 1)
            else:
                with httpx.Client(timeout=16) as client:
                    data = download_pdf(client, fixture.acta_url)
            score_sheet, changed = import_scoresheet(
                fixture, data, replace=options["reemplazar"],
                accept_date_difference=options["aceptar_fecha_distinta"],
            )
        except (ActaError, httpx.HTTPError, OSError) as exc:
            if isinstance(exc, ActaError) and not options["archivo"]:
                Fixture.objects.filter(pk=fixture.pk).update(acta_issue=str(exc)[:240])
            raise CommandError(str(exc)) from exc
        self.stdout.write(self.style.SUCCESS(
            f"{'Datos cargados para revisión' if changed else 'El acta ya estaba cargada'} "
            f"({score_sheet.players.count()} jugadoras del piloto)."
        ))
