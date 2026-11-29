from urllib.parse import urlsplit

from django.db import transaction

from .importers.acta import MAX_PDF_BYTES, ActaError, comparable_name, parse
from .models import Fixture, PlayerLine, ScoreSheet


@transaction.atomic
def import_scoresheet(fixture, data, *, replace=False, accept_date_difference=False):
    result = parse(data)
    fixture = Fixture.objects.select_for_update(of=("self",)).select_related("home_team", "away_team").get(
        pk=fixture.pk
    )
    if not fixture.is_pilot:
        raise ActaError("La importación de actas está habilitada para el equipo piloto.")
    official_teams = tuple(map(comparable_name, (fixture.home_name, fixture.away_name)))
    reported_teams = tuple(map(comparable_name, (result.home_name, result.away_name)))
    if official_teams != reported_teams:
        raise ActaError("Los equipos del PDF no coinciden con el partido seleccionado.")
    if fixture.status != Fixture.Status.FINAL or result.score != (fixture.home_score, fixture.away_score):
        raise ActaError("El marcador del PDF no coincide con el resultado federativo.")
    if result.date != fixture.date and not accept_date_difference:
        raise ActaError(
            f"El acta indica {result.date:%d/%m/%Y} y el calendario {fixture.date:%d/%m/%Y}."
        )
    sheet = ScoreSheet.objects.filter(fixture=fixture).first()
    if sheet and sheet.fingerprint == result.fingerprint:
        return sheet, False
    if sheet and not replace:
        raise ActaError("Ya existe una ficha de este partido. La sustitución requiere confirmación.")

    values = {
        "origin": ScoreSheet.Origin.DIGITAL, "document_number": result.document_number,
        "period_scores": result.period_scores, "fingerprint": result.fingerprint, "verified": False,
    }
    if sheet:
        for field, value in values.items():
            setattr(sheet, field, value)
        sheet.save()
        sheet.players.all().delete()
    else:
        sheet = ScoreSheet.objects.create(fixture=fixture, **values)
    sides = set()
    if fixture.home_team and fixture.home_team.pilot:
        sides.add(PlayerLine.Side.HOME)
    if fixture.away_team and fixture.away_team.pilot:
        sides.add(PlayerLine.Side.AWAY)
    PlayerLine.objects.bulk_create([
        PlayerLine(scoresheet=sheet, **line) for line in result.players if line["side"] in sides
    ])
    if fixture.acta_issue:
        fixture.acta_issue = ""
        fixture.save(update_fields=["acta_issue"])
    return sheet, True


def download_pdf(client, url):
    source = urlsplit(url)
    if (
        source.scheme != "https"
        or source.hostname not in {"afedegi.com", "www.afedegi.com"}
        or not source.path.startswith("/baloncesto/uploads/actas/baloncesto/")
    ):
        raise ActaError("El acta no enlaza a la ubicación pública prevista de Gisaski.")
    if not source.path.lower().endswith(".pdf"):
        raise ActaError("El acta está publicada como imagen. Requiere transcripción.")
    content = bytearray()
    with client.stream("GET", url, follow_redirects=False) as response:
        response.raise_for_status()
        for chunk in response.iter_bytes():
            content.extend(chunk)
            if len(content) > MAX_PDF_BYTES:
                raise ActaError("El acta supera el tamaño admitido.")
    return bytes(content)
