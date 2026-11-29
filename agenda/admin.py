from collections import Counter

from django.contrib import admin
from django.core.exceptions import ValidationError
from django.forms.models import BaseInlineFormSet

from .models import Competition, Entry, Fixture, PlayerLine, ScoreSheet, Stage, Team, TeamIdentity


class IdentityInline(admin.TabularInline):
    model = TeamIdentity
    extra = 0


@admin.register(Team)
class TeamAdmin(admin.ModelAdmin):
    list_display = ("name", "category", "season", "pilot")
    list_filter = ("season", "pilot")
    search_fields = ("name", "category")
    inlines = (IdentityInline,)


@admin.register(Fixture)
class FixtureAdmin(admin.ModelAdmin):
    list_display = ("date", "time", "home_name", "away_name", "status", "provider", "external_id")
    list_filter = ("provider", "status", "date", "stage__competition")
    search_fields = ("external_id", "home_name", "away_name")
    autocomplete_fields = ("home_team", "away_team")


class PlayerLinesFormset(BaseInlineFormSet):
    def clean(self):
        super().clean()
        if any(self.errors) or not self.instance.verified:
            return
        fixture = self.instance.fixture
        sums, count = Counter(), Counter()
        for form in self.forms:
            row = getattr(form, "cleaned_data", {})
            if not row or row.get("DELETE"):
                continue
            sums[row["side"]] += row["points"]
            count[row["side"]] += 1
        for side, team, score in (
            (PlayerLine.Side.HOME, fixture.home_team, fixture.home_score),
            (PlayerLine.Side.AWAY, fixture.away_team, fixture.away_score),
        ):
            if team and team.pilot and (not count[side] or sums[side] != score):
                raise ValidationError("Para verificar el acta, los puntos del equipo piloto deben cuadrar con el marcador.")


class PlayerLinesInline(admin.TabularInline):
    model = PlayerLine
    formset = PlayerLinesFormset
    extra = 2


@admin.register(ScoreSheet)
class ScoreSheetAdmin(admin.ModelAdmin):
    list_display = ("fixture", "origin", "verified", "changed_at")
    list_filter = ("origin", "verified")
    autocomplete_fields = ("fixture",)
    search_fields = ("fixture__external_id", "fixture__home_name", "fixture__away_name")
    readonly_fields = ("fingerprint",)
    inlines = (PlayerLinesInline,)


admin.site.register(Competition)
admin.site.register(Stage)
admin.site.register(Entry)
