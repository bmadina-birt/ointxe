from django.core.exceptions import ValidationError
from django.db import models


class Provider(models.TextChoices):
    GISASKI = "gisaski", "Gisaski"
    BASKETBASKO = "basketbasko", "Basketbasko"
    FEB = "feb", "FEB"
    CLUB = "club", "Ointxe"


class Team(models.Model):
    code = models.SlugField("identificador", max_length=140, unique=True)
    season = models.CharField("temporada", max_length=12, db_index=True)
    name = models.CharField("equipo", max_length=130)
    category = models.CharField("categoría", max_length=120)
    pilot = models.BooleanField("piloto de actas", default=False)

    class Meta:
        ordering = ["name", "category", "code"]
        verbose_name = "equipo"

    def __str__(self):
        return f"{self.name} · {self.category}"


class TeamIdentity(models.Model):
    team = models.ForeignKey(Team, on_delete=models.CASCADE, related_name="identities")
    provider = models.CharField("fuente", max_length=16, choices=Provider.choices)
    external_id = models.CharField("identificador en origen", max_length=130)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["provider", "external_id"], name="unique_team_identity"),
        ]
        verbose_name = "identidad federativa"
        verbose_name_plural = "identidades federativas"

    def __str__(self):
        return f"{self.team} ({self.get_provider_display()} {self.external_id})"


class Competition(models.Model):
    class Cup(models.TextChoices):
        UNKNOWN = "unknown", "Copa por confirmar"
        NONE = "none", "El formato publicado no prevé una copa"
        INCLUDED = "included", "El formato incluye copa"

    code = models.SlugField("identificador", max_length=140, unique=True)
    season = models.CharField("temporada", max_length=12)
    name = models.CharField("competición", max_length=190)
    organizer = models.CharField("organización", max_length=16, choices=Provider.choices)
    rules_url = models.URLField("bases oficiales", max_length=600, blank=True)
    rules = models.JSONField("resumen de las bases", default=list, blank=True)
    cup = models.CharField("copa", max_length=10, choices=Cup.choices, default=Cup.UNKNOWN)

    class Meta:
        ordering = ["name"]
        verbose_name = "competición"
        verbose_name_plural = "competiciones"

    def __str__(self):
        return self.name


class Stage(models.Model):
    class Kind(models.TextChoices):
        LEAGUE = "league", "Liga"
        PROMOTION = "promotion", "Promoción"
        FINAL = "final", "Fase final"
        CUP = "cup", "Copa"

    code = models.SlugField("identificador", max_length=150, unique=True)
    competition = models.ForeignKey(Competition, on_delete=models.CASCADE, related_name="stages")
    name = models.CharField("fase", max_length=140)
    group = models.CharField("grupo", max_length=100, blank=True)
    kind = models.CharField("tipo", choices=Kind.choices, max_length=10, default=Kind.LEAGUE)
    source_url = models.URLField("calendario oficial", max_length=600, blank=True)
    standings = models.JSONField("clasificación federativa", default=list, blank=True)
    standings_at = models.DateField("actualización de la tabla", null=True, blank=True)

    class Meta:
        ordering = ["competition", "name", "group"]
        verbose_name = "fase o grupo"
        verbose_name_plural = "fases y grupos"

    def __str__(self):
        return f"{self.competition} · {self.label}"

    @property
    def label(self):
        return " · ".join(part for part in (self.name, self.group) if part)


class Entry(models.Model):
    team = models.ForeignKey(Team, on_delete=models.CASCADE, related_name="entries")
    stage = models.ForeignKey(Stage, on_delete=models.CASCADE, related_name="entries")
    position = models.PositiveSmallIntegerField("puesto", null=True, blank=True)
    played = models.PositiveSmallIntegerField("partidos jugados", null=True, blank=True)
    standing_at = models.DateField("fecha de la clasificación", null=True, blank=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["team", "stage"], name="unique_team_stage"),
        ]
        ordering = ["stage"]
        verbose_name = "inscripción"
        verbose_name_plural = "inscripciones"

    def __str__(self):
        return f"{self.team.name} · {self.stage}"


class Fixture(models.Model):
    class Status(models.TextChoices):
        SCHEDULED = "scheduled", "Programado"
        PENDING = "pending", "Por confirmar"
        FINAL = "final", "Finalizado"
        POSTPONED = "postponed", "Aplazado"
        CANCELLED = "cancelled", "Cancelado"

    provider = models.CharField("fuente", max_length=16, choices=Provider.choices)
    external_id = models.CharField("número de partido", max_length=100)
    stage = models.ForeignKey(Stage, on_delete=models.PROTECT, related_name="fixtures")
    round_label = models.CharField("jornada", max_length=100, blank=True)
    date = models.DateField("fecha", db_index=True)
    time = models.TimeField("hora", null=True, blank=True)
    venue = models.CharField("pabellón", max_length=200, blank=True)
    town = models.CharField("municipio", max_length=100, blank=True)
    home_name = models.CharField("local", max_length=160)
    away_name = models.CharField("visitante", max_length=160)
    home_team = models.ForeignKey(
        Team, blank=True, null=True, on_delete=models.PROTECT, related_name="home_fixtures",
    )
    away_team = models.ForeignKey(
        Team, blank=True, null=True, on_delete=models.PROTECT, related_name="away_fixtures",
    )
    home_score = models.PositiveSmallIntegerField("puntos local", blank=True, null=True)
    away_score = models.PositiveSmallIntegerField("puntos visitante", blank=True, null=True)
    status = models.CharField(
        "estado", max_length=10, choices=Status.choices, default=Status.SCHEDULED,
    )
    notice = models.CharField("observación", max_length=240, blank=True)
    source_url = models.URLField("fuente oficial", max_length=600, blank=True)
    statistics_url = models.URLField("estadística oficial", max_length=600, blank=True)
    acta_url = models.URLField("enlace al acta para revisión interna", max_length=600, blank=True)
    acta_issue = models.CharField("incidencia al leer el acta", max_length=240, blank=True)
    synced_at = models.DateTimeField("última sincronización", blank=True, null=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["provider", "external_id"], name="unique_source_fixture"),
            models.CheckConstraint(
                condition=(
                    models.Q(home_score__isnull=True, away_score__isnull=True)
                    | models.Q(home_score__isnull=False, away_score__isnull=False)
                ),
                name="fixture_score_pair",
            ),
        ]
        ordering = ["date", models.F("time").asc(nulls_last=True), "pk"]
        verbose_name = "partido"

    def __str__(self):
        return f"{self.home_name} – {self.away_name} ({self.date:%d/%m/%Y})"

    @property
    def has_score(self):
        return self.home_score is not None and self.away_score is not None

    @property
    def is_pilot(self):
        return any(team and team.pilot for team in (self.home_team, self.away_team))

    def clean(self):
        if self.status == self.Status.FINAL and not self.has_score:
            raise ValidationError("Introduce los dos marcadores de un partido finalizado.")
        if (self.home_score is None) != (self.away_score is None):
            raise ValidationError("Introduce ambos marcadores o deja los dos vacíos.")
        if self.home_team_id and self.home_team_id == self.away_team_id:
            raise ValidationError("El local y el visitante deben ser equipos distintos.")


class ScoreSheet(models.Model):
    class Origin(models.TextChoices):
        DIGITAL = "digital", "Acta digital"
        MANUAL = "manual", "Transcripción"

    fixture = models.OneToOneField(Fixture, on_delete=models.CASCADE, related_name="scoresheet")
    origin = models.CharField("procedencia", max_length=10, choices=Origin.choices)
    document_number = models.CharField("número que figura en el acta", max_length=40, blank=True)
    fingerprint = models.CharField("huella del archivo", max_length=64, blank=True)
    period_scores = models.JSONField("parciales local y visitante", default=list, blank=True)
    verified = models.BooleanField("estadísticas revisadas", default=False)
    changed_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "acta"
        verbose_name_plural = "actas"

    def __str__(self):
        return str(self.fixture)


class PlayerLine(models.Model):
    class Side(models.TextChoices):
        HOME = "home", "Local"
        AWAY = "away", "Visitante"

    scoresheet = models.ForeignKey(ScoreSheet, on_delete=models.CASCADE, related_name="players")
    side = models.CharField("lado", max_length=4, choices=Side.choices)
    number = models.CharField("dorsal", max_length=3)
    name = models.CharField("nombre en el acta", max_length=160)
    played = models.BooleanField("participó", null=True, blank=True)
    started = models.BooleanField("titular", null=True, blank=True)
    points = models.PositiveSmallIntegerField("puntos")
    free_throws = models.PositiveSmallIntegerField("libres anotados", null=True, blank=True)
    twos = models.PositiveSmallIntegerField("canastas de dos", null=True, blank=True)
    threes = models.PositiveSmallIntegerField("triples", null=True, blank=True)
    fouls = models.PositiveSmallIntegerField("faltas", null=True, blank=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["scoresheet", "side", "number"], name="unique_match_number"),
        ]
        verbose_name = "línea de estadística"
        verbose_name_plural = "líneas de estadística"

    def clean(self):
        if not self.number.isdecimal():
            raise ValidationError({"number": "Introduce un dorsal numérico."})
        if self.started is True and self.played is False:
            raise ValidationError("Una titular también figura como participante.")
        if self.played is False and self.points:
            raise ValidationError("Una jugadora que no participó no puede tener puntos.")
        if None not in (self.free_throws, self.twos, self.threes):
            if self.points != self.free_throws + 2 * self.twos + 3 * self.threes:
                raise ValidationError("Las canastas anotadas deben cuadrar con los puntos.")
