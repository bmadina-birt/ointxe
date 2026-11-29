from django.contrib import admin
from django.contrib.auth import views as auth
from django.urls import include, path


admin.site.site_header = "Gestión de Ointxe"
admin.site.site_title = "Ointxe"
admin.site.index_title = "Agenda y actas"

urlpatterns = [
    path("gestion/", admin.site.urls),
    path("entrar/", auth.LoginView.as_view(), name="login"),
    path("salir/", auth.LogoutView.as_view(), name="logout"),
    path("", include("agenda.urls")),
]
