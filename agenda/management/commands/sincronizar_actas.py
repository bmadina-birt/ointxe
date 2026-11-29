import httpx
from django.core.management.base import BaseCommand, CommandError
from django.db.models import Q

from agenda.importers.acta import ActaError
from agenda.models import Fixture, Provider
from agenda.scoresheets import download_pdf, import_scoresheet


class Command(BaseCommand):
    help = "Carga las actas digitales del piloto que están publicadas y pendientes de importar."

    def add_arguments(self, parser):
        parser.add_argument("--limite", type=int, default=20)
        parser.add_argument("--reintentar", action="store_true", help="Incluye actas con incidencias previas.")

    def handle(self, *args, **options):
        limit = options["limite"]
        if limit < 1:
            raise CommandError("El límite debe ser un entero positivo.")
        matches = (
            Fixture.objects.filter(
                Q(home_team__pilot=True) | Q(away_team__pilot=True),
                provider=Provider.GISASKI, status=Fixture.Status.FINAL, scoresheet__isnull=True,
            )
            .exclude(acta_url="")
            .order_by("-date", "-pk")
        )
        if not options["reintentar"]:
            matches = matches.filter(acta_issue="")
        loaded, review, errors = 0, 0, 0
        with httpx.Client(timeout=16) as client:
            for match in matches[:limit]:
                try:
                    pdf = download_pdf(client, match.acta_url)
                    _, changed = import_scoresheet(match, pdf)
                    loaded += changed
                except ActaError as error:
                    Fixture.objects.filter(pk=match.pk, scoresheet__isnull=True).update(acta_issue=str(error)[:240])
                    self.stderr.write(f"{match.external_id}: {error}")
                    review += 1
                except httpx.HTTPError as error:
                    self.stderr.write(f"{match.external_id}: error al descargar el acta ({type(error).__name__}).")
                    errors += 1
        self.stdout.write(f"{loaded} actas cargadas. {review} para transcribir o comprobar.")
        if errors:
            raise CommandError(f"{errors} descargas pendientes de reintento.")
