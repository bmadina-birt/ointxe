from pathlib import Path

from django.core.management.base import BaseCommand

from agenda.ingestion import DATA_DIR, load_snapshot


class Command(BaseCommand):
    help = "Carga la copia inicial de calendarios, resultados y grupos."

    def add_arguments(self, parser):
        parser.add_argument("--archivo", type=Path, default=DATA_DIR / "temporada-2026-27.json")

    def handle(self, *args, **options):
        total = load_snapshot(options["archivo"])
        self.stdout.write(self.style.SUCCESS(f"{total} partidos procesados."))
