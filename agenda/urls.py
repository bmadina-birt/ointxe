from django.urls import path

from . import views


app_name = "agenda"
urlpatterns = [
    path("", views.weekend, name="weekend"),
    path("equipos/", views.teams, name="teams"),
    path("equipos/<slug:code>/", views.team_detail, name="team"),
    path("competiciones/<slug:code>/", views.competition_detail, name="competition"),
    path("partidos/<int:pk>/", views.fixture_detail, name="fixture"),
    path("partidos/<int:pk>/acta/", views.upload_acta, name="upload_acta"),
]
