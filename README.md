# Agenda de Ointxe

Calendario, resultados y competiciones de Ointxe Saskibaloi Taldea (Arrasate). La agenda agrupa los partidos por semana, permite filtrar por equipo y localía y enlaza a las fichas de los equipos, partidos y competiciones. El piloto de actas corresponde al **JMA Ointxe de Cadete Femenina Rendimiento Oro de Gipuzkoa**.

| Pieza | Tecnología | Función |
|---|---|---|
| Agenda pública | [Cloudflare Workers Static Assets](https://developers.cloudflare.com/workers/static-assets/) | Sirve el HTML ya generado. El calendario funciona sin JavaScript y los filtros se aplican en el navegador. |
| Base de datos | [PostgreSQL en Neon](https://neon.com/docs/introduction/regions) | Guarda los partidos, las inscripciones y las estadísticas privadas. Para el piloto se propone Neon Free en Frankfurt. |
| Gestión | Django y Python 3.12 | Importa fuentes y actas, valida resultados y permite revisar estadísticas con una cuenta del club. Se puede usar en local con Neon. |
| Actualizaciones | GitHub Actions | Sincroniza las fuentes, exporta la agenda pública y publica la nueva edición cuando el proceso termina correctamente. |

## Probar en local

Ejecuta los comandos desde la raíz del repositorio. En Windows, activa el entorno virtual con `.venv\Scripts\Activate.ps1` en PowerShell.

```bash
python -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python manage.py migrate
python manage.py cargar_temporada
python manage.py createsuperuser
python manage.py runserver
```

Abre [la agenda Django](http://localhost:8000/) y entra en [Gestión](http://localhost:8000/gestion/) con la cuenta creada. La instalación local usa SQLite. Si defines `DATABASE_URL` en el entorno de la terminal, Django usa esa conexión PostgreSQL.

Para ver qué se publicará en Cloudflare, exporta la agenda y abre [la versión estática](http://localhost:8080/). Usa una carpeta de salida nueva para generar otra edición completa.

```bash
python manage.py exportar_agenda
python -m http.server 8080 --bind 127.0.0.1 --directory dist
```

## Fuentes y fases de competición

La copia inicial tiene **334 partidos, 28 equipos y 25 competiciones** a 29 de noviembre de 2026. Las actualizaciones leen las páginas públicas de Gisaski para competiciones territoriales, escuelas y la programación vasca que reproduce. El calendario y las fichas de Liga Femenina 2 se leen directamente de la FEB. La [integración directa de Basketbasko](https://github.com/bmadina-birt/ointxe/issues/4) está en seguimiento. Las fichas de competición indican si las bases contemplan copa, cómo funcionan las fases y qué datos quedan pendientes de confirmar.

| Equipo | Inscripción en 2026/27 | Identificador en Gisaski |
|---|---|---|
| JMA Ointxe | Cadete Femenina Rendimiento Oro | 87 |
| Ointxe JMA | Cadete Femenina Participación, grupo 1 | 748 |
| JMA Ointxe | Cadete Femenina Participación, grupo 4 | 747 |

- **Rendimiento Oro.** El JMA Ointxe continúa en la liga de 14 jornadas. La segunda plaza vasca se decide entre el 2.º y el 5.º tras la liga, según los criterios de las bases. El 7.º y el 8.º continúan en Plata. [Bases de Rendimiento Oro](https://www.gisaski.eus/site/contenido/media/sistemas-de-juego-2026-2027-1.pdf#page=16).
- **Participación, grupo 1.** Ointxe JMA terminó 2.º y le corresponde el cruce de acceso a Plata con The Big Zast Theory, 1.º del grupo 2. La fecha figura como pendiente en el piloto porque el texto de las bases indica el 20 de diciembre y la tabla marca el 13. [Bases de Participación](https://www.gisaski.eus/site/contenido/media/sistemas-de-juego-2026-2027-1.pdf#page=19) · [Grupo 1](https://www.gisaski.eus/es/competicion/resultados-clasificaciones/?temporada=29&referencia=618&categoria=168&grupo=1) · [Grupo 2](https://www.gisaski.eus/es/competicion/resultados-clasificaciones/?temporada=29&referencia=618&categoria=168&grupo=2).
- **Participación, grupo 4.** El JMA Ointxe terminó 4.º y le corresponde la segunda fase A-2. Cadete Femenina Participación también prevé una final de liga. [Bases](https://www.gisaski.eus/site/contenido/media/sistemas-de-juego-2026-2027-1.pdf#page=19) · [Grupo 4](https://www.gisaski.eus/es/competicion/resultados-clasificaciones/?temporada=29&referencia=618&categoria=168&grupo=4).

`python manage.py sincronizar_agenda` actualiza horarios, sedes y resultados de la temporada. Con `--descubrir` también busca nuevas fases, equipos, cuadros de copa y jornadas de escuelas. Cada partido se actualiza por proveedor e identificador.

## Actas y estadísticas del piloto

Una cuenta con permiso puede importar un PDF desde la ficha de un partido finalizado de Django. El lector comprueba equipos, fecha, tanteo y parciales. Guarda puntos, libres anotados, canastas de dos y triples, faltas, participación y titularidad cuando el acta permite leerlos. Las actas escaneadas o manuscritas se pueden transcribir desde Gestión. Las fichas importadas quedan pendientes de revisión.

```bash
python manage.py importar_acta NUMERO_DE_PARTIDO /ruta/al/acta.pdf
python manage.py sincronizar_actas
```

El segundo comando revisa los partidos del piloto con enlace a acta. Estos enlaces se recuperan al sincronizar con Gisaski. Si hay una discrepancia de fecha, comprueba que el acta corresponde al partido antes de usar `--aceptar-fecha-distinta`. Volver a importar el mismo documento conserva la ficha.

La agenda estática publica datos colectivos de partidos, equipos y competiciones. Los documentos originales, sus enlaces, licencias, firmas y estadísticas nominales se gestionan en el entorno privado. El PDF se usa durante la importación y las estadísticas nominales solo son visibles con permiso de consulta.

## Publicar la agenda

La ruta inicial usa Neon Free, GitHub Actions y alojamiento de archivos estáticos en Cloudflare. Las visitas de las familias se atienden desde Cloudflare sin despertar el servidor Django ni iniciar conexiones a Neon. [Límites de Neon](https://neon.com/docs/introduction/plans) · [Facturación de los archivos estáticos de Cloudflare](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/).

1. **Neon.** Crea un proyecto PostgreSQL en Frankfurt y usa la cadena de conexión TLS de la opción **Connect**. Define `DATABASE_URL` en tu terminal y ejecuta `python manage.py migrate` y `python manage.py cargar_temporada`. `python manage.py createsuperuser` crea la cuenta de gestión si vas a usar Django con esa base.
2. **Cloudflare.** Activa el subdominio gratuito `workers.dev` de la cuenta si es su primer Worker. Crea un token limitado a esa cuenta con la plantilla **Edit Cloudflare Workers** y copia el identificador de la cuenta. El sitio se publica con el nombre `ointxe-agenda`. [Cloudflare CLI en integración continua](https://developers.cloudflare.com/cf/ci/).
3. **GitHub.** En **Settings → Secrets and variables → Actions**, guarda los secretos `DATABASE_URL` y `CLOUDFLARE_API_TOKEN` y crea la variable `CLOUDFLARE_ACCOUNT_ID`.
4. **Primera publicación.** En **Actions → Actualizar y publicar la agenda**, ejecuta el modo `publicar` en `main` para usar los datos ya cargados en Neon. El paso de publicación muestra el enlace HTTPS que se puede compartir con las familias.
5. **Actualizaciones.** Guarda la variable `OINTXE_SYNC` con el valor `true`. El flujo se programa cada día a las 06:23 y los domingos a las 19:41 vuelve a buscar fases nuevas, en horario de Madrid. Los modos manuales son `sincronizar`, `descubrir` y `publicar`. Si falla la obtención de una fuente, el flujo conserva la última edición que llegó a Cloudflare.

El flujo de publicación genera la agenda. La importación de actas se ejecuta en Python desde el panel o con los comandos de gestión. El [alojamiento del panel para las cuentas del club](https://github.com/bmadina-birt/ointxe/issues/2) está en seguimiento.

## Pruebas y contribuciones

```bash
python manage.py check
python manage.py makemigrations --check --dry-run
python manage.py test
```

Con Node.js 24 actualizado, ejecuta `npm ci` y `npm run verificar:cloudflare` tras generar `dist/` para comprobar el paquete de publicación sin credenciales. GitHub Actions repite estas comprobaciones con PostgreSQL en los PRs a `main`.

Registra cambios y nuevas funcionalidades en [Issues](https://github.com/bmadina-birt/ointxe/issues). Crea una rama por cambio y abre un pull request hacia `main` con el issue vinculado y las comprobaciones realizadas.
