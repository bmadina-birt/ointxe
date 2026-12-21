# Ointxe Saskibaloia · Arrasate

Agenda del club para móvil y escritorio. La aplicación permite consultar partidos de la semana, pistas y horarios, exportar eventos de calendario, guardar equipos favoritos en el dispositivo y compartir una jornada o un partido. Las fichas incluyen resultados, clasificaciones, balance por equipo y fases de competición. La navegación está en castellano y euskera. Las denominaciones de las competiciones y los resúmenes de las bases están traducidos en la app.

**Temporada 2026/27** · La copia de partida de la app se verificó el 21 de diciembre con 349 partidos, 208 marcadores y 29 equipos. En la web, el pie muestra la fecha de la última sincronización disponible. Los resultados sin confirmar nunca cuentan como un 0–0.

## Abrir la app localmente

Se necesita Node.js 24. La vista de familias funciona con la copia colectiva incluida. No requiere acceso a la base de datos.

```bash
cd app
npm ci
npm run dev
```

[Ver agenda local](http://127.0.0.1:5173/). Para probar la aplicación empaquetada, ejecuta `npm run build` y `npm test` desde esa carpeta. Después de editar el código, reinicia el servidor de desarrollo. Los enlaces de calendario son descargas puntuales de dos horas en horario peninsular. Si cambia un horario, vuelve a descargar el partido.

| Componente | Dónde se ejecuta | Responsabilidad |
|---|---|---|
| Interfaz instalable | Navegador | Agenda, perfiles, partidos, resultados, clasificaciones, estadísticas y favoritos |
| Worker de la aplicación | Cloudflare a través de Sites | Entrega la copia de partida, solicita actualizaciones y controla el acceso a la zona privada |
| API del club | Neon Functions, Node 24, Frankfurt | Lee la agenda, recibe actualizaciones del flujo autorizado y valida la edición de actas |
| Base de datos | PostgreSQL 17 en Neon, base `ointxe` | `club_calendar` conserva la última temporada publicada y `club_reports` las actas del piloto con revisión y control de versiones |
| Importadores | Python 3.12 y Django 5.2 | Leen páginas federativas, validan los datos y generan la copia colectiva. El lector de actas se ejecuta en un entorno privado |
| Actualización | GitHub Actions | Regenera la agenda con una base efímera y envía el JSON colectivo con una credencial OIDC de corta duración |

La web del piloto está limitada a su propietario. El área privada exige además identidad verificada y autorización del servidor. Los datos individuales no se incluyen en el repositorio, el manifiesto, el almacenamiento local ni la caché sin conexión. El servidor de desarrollo no acepta cabeceras de identidad proporcionadas por el cliente.

## Fuentes y competiciones

- [Gisaski](https://www.gisaski.eus/es/competicion/jornada-actual/) aporta el calendario territorial, las escuelas y las competiciones vascas que reproduce. El lector reconoce cambios de fecha vinculados a una jornada.
- [FEB](https://baloncestoenvivo.feb.es/equipo/1008896) aporta el calendario, las fichas y la clasificación de Liga Femenina 2, grupo B. El balance acumulado de Smartlog también cuenta la Euskal Kopa. La tabla de LF2 se limita a su liga. En **Estadísticas → Comparar LF2** se puede seleccionar un rival del grupo B y comparar las medias por partido, los aciertos y los porcentajes de tiro. La tabla compara datos publicados con el mismo número de partidos y puntos que la clasificación de cada equipo.
- [Basketbasko](https://basketbasko.com/es/competicion-esf/) consta como organizador en las competiciones vascas. Falta integrar directamente su servicio y contrastar duplicados y bases en [#4](https://github.com/bmadina-birt/ointxe/issues/4).
- La identidad visual y las imágenes de las secciones interiores proceden de [Ointxe](https://ointxe.eus/es/inicio/). Los escudos de equipos provienen de las fichas federativas. Los derechos se mantienen con sus titulares. Las licencias de Inter, Barlow Condensed y Lucide se incluyen en `app/public/fonts`.

| Cadete femenino | Id de Gisaski | Situación a 17 de diciembre |
|---|---|---|
| JMA Ointxe · Rendimiento Oro | 87 | Ha disputado sus 14 encuentros y figura 4.º. El acceso a Liga Vasca depende del cierre de la fase y de la elegibilidad. |
| Ointxe JMA · Participación G1 | 748 | Ganó 64–74 a The Big Zast Theory en el cruce de acceso a Rendimiento Plata. |
| JMA Ointxe · Participación G4 | 747 | Terminó 4.º y le corresponde A-2. |

[Bases de Rendimiento](https://www.gisaski.eus/site/contenido/media/sistemas-de-juego-2026-2027-4.pdf#page=16) · [Bases de Participación](https://www.gisaski.eus/site/contenido/media/sistemas-de-juego-2026-2027-4.pdf#page=19). La app distingue equipo, competición, fase y grupo. Muestra qué se sabe sobre la copa y enlaza las bases cuando están disponibles. Los cambios de temporada requieren revisar identificadores, fuentes y formatos.

## Importación y gestión local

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

Como alternativa sin JavaScript, exporta la agenda estática y abre [la versión estática](http://localhost:8080/). Usa una carpeta de salida nueva para generar otra edición completa.

```bash
python manage.py exportar_agenda
python -m http.server 8080 --bind 127.0.0.1 --directory dist
```


```bash
python manage.py sincronizar_agenda --descubrir
python manage.py exportar_club
```

El fichero inicial de Django conserva la foto histórica de noviembre. La última orden genera `app/public/temporada.json` a partir de la base de trabajo. Evita sustituir la copia de diciembre por una inicialización sin sincronizar.

## Actas y estadísticas del piloto

Una cuenta con permiso puede importar un PDF desde la ficha de un partido finalizado de Django. El lector comprueba equipos, fecha, tanteo y parciales. Guarda puntos, libres anotados, canastas de dos y triples, faltas, participación y titularidad cuando el acta permite leerlos. Las actas escaneadas o manuscritas se pueden transcribir desde Gestión. Las fichas importadas quedan pendientes de revisión.

```bash
python manage.py importar_acta NUMERO_DE_PARTIDO /ruta/al/acta.pdf
python manage.py sincronizar_actas
```

El segundo comando revisa los partidos del piloto con enlace a acta. Estos enlaces se recuperan al sincronizar con Gisaski. Si hay una discrepancia de fecha, comprueba que el acta corresponde al partido antes de usar `--aceptar-fecha-distinta`. Volver a importar el mismo documento conserva la ficha.

La agenda estática publica datos colectivos de partidos, equipos y competiciones. Los documentos originales, sus enlaces, licencias, firmas y estadísticas nominales se gestionan en el entorno privado. El PDF se usa durante la importación y las estadísticas nominales solo son visibles con permiso de consulta.


En la aplicación, la pestaña **Estadísticas → Jugadoras y actas** permite al propietario consultar los acumulados de Oro, ordenar las columnas, abrir la evolución de cada jugadora y revisar cada partido. El piloto incluye 10 actas digitales y 4 manuscritas. Todas entran como borradores. El selector de revisadas permite excluirlas hasta que se contrasten con los originales. Las notas de los borradores indican ambigüedades en los parciales. El guion indica dato desconocido. Una jugadora que no participó no suma un partido.

La agregación utiliza el nombre normalizado, independiente del dorsal. Cuando hay dos grafías distintas se corrige el nombre en cada acta. Si hubiera homónimas, hay que desambiguarlas antes de validar los acumulados. Los tiros son aciertos. La aplicación no deduce minutos, porcentajes de tiro, asistencias o rebotes de las actas de cantera.

## Operación

1. El esquema mínimo para la API está en `app/api/schema.sql`. La función `club` recibe `DATABASE_URL` del proveedor y su propia clave de servicio `CLUB_API_KEY` como secreto. El código de la función está en `app/api/index.mjs`. Se empaqueta con `npx esbuild api/index.mjs --bundle --platform=node --format=esm --minify --target=node24 --outfile=dist/api/index.mjs` desde `app` y se despliega ese módulo como `index.mjs` en la raíz del ZIP. La ruta `GET /health` comprueba la lectura de la temporada. La conexión de PostgreSQL permanece en Neon.
2. El Worker se compila con `npm run build`. El sitio utiliza `dist/server/index.js` y los secretos de ejecución `CLUB_API_KEY`, `CLUB_TRANSFER_KEY` y `CLUB_EDITOR_EMAIL`. El Worker usa la identidad de Sites. Para desplegarlo en una cuenta de Cloudflare independiente hay que sustituir esa verificación por la de un proveedor de identidad de confianza antes de activar las rutas privadas.
3. [Renovar calendario y clasificaciones](https://github.com/bmadina-birt/ointxe/actions/workflows/agenda.yml) está programado los sábados y domingos a las 21:37, y los lunes, miércoles y viernes a las 18:17 (hora de Madrid). Puede lanzarse manualmente en main. La publicación valida la firma de GitHub, la audiencia, el repositorio, la rama y la ruta del flujo. Una respuesta incompleta o más antigua conserva la edición anterior en Neon. No se descargan actas en el flujo público.
4. El navegador presenta los datos empaquetados y busca en segundo plano una versión más reciente. Solo guarda la copia colectiva y preferencias. La actualización de datos es independiente de los despliegues de código. La gestión Django local y el editor web tienen almacenes distintos. Las revisiones web se guardan en Neon. La carga automática de nuevas actas al editor y los permisos para más cuentas se mantienen separados del calendario público.

### Frecuencia y correcciones

La importación colectiva se ejecuta en GitHub Actions con el ejecutor estándar de Linux del repositorio público, sin contratar servicios adicionales. Se hacen cinco revisiones programadas a la semana. La hora indica el inicio previsto, que puede retrasarse. El viernes se revisan pistas y horarios, el sábado y el domingo los resultados y el lunes y miércoles las correcciones y nuevas fases. En cada pasada se comprueba la temporada completa. Las ejecuciones manuales y los cambios de los importadores pueden iniciar revisiones adicionales.

El navegador comprueba si hay novedades al abrir o volver a la app. Reutiliza una consulta correcta durante 30 minutos y no consulta periódicamente mientras está abierta. El Worker puede reutilizar la agenda colectiva durante 10 minutos en el centro de datos. El botón del pie comprueba la última copia de Neon omitiendo ambas esperas. No inicia una nueva descarga federativa. El perfil y las actas quedan fuera de ambas cachés.

La clasificación y el balance usan el resultado publicado por la federación. Si el tanteo final de un acta contrastada es distinto, la ficha muestra también ese tanteo. Las revisiones colectivas se añaden a `app/scoreboard.mjs` por identificador, equipos, fecha y fase. Si ambos marcadores vuelven a coincidir, la indicación desaparece. Nunca se deducen sanciones de un 20–0 ni se publican observaciones arbitrales, enlaces a actas o datos personales. Los partidos de competición ya pasados sin resultado y las suspensiones se agrupan en Resultados. Las jornadas de escuelas sin tanteo siguen en la agenda.

### Conexión de las actas

El Worker comprueba la identidad antes de leer o modificar las actas. Si la conexión con Neon falla, el navegador puede completar la operación directamente. Para ello, la función `club` y el Worker comparten un segundo secreto aleatorio independiente, `CLUB_TRANSFER_KEY`, de al menos 32 bytes. Hay que configurarlo en los dos servicios como secreto de ejecución. La clave permanece en los servidores.

El permiso de respaldo dura 45 segundos, viaja en una cabecera y cubre origen, ruta, método y contenido exacto. Los cambios también requieren la revisión vigente del acta. La aplicación no entrega este permiso ante un 401 o 403. Si se cambia de dominio, hay que actualizar `clubOrigin` en `app/bridge.mjs` y volver a desplegar ambos servicios. Las actas se sirven con `private, no-store` o `no-store` y no se añaden a la caché sin conexión.

### Idiomas y portada

Las fechas en euskera y las etiquetas federativas se traducen en `app/language.mjs`. Las traducciones de las bases están en `app/rules-eu.mjs`, asociadas al texto íntegro de cada regla. Al actualizar la temporada hay que revisar las nuevas denominaciones y los textos que hayan cambiado. La foto de la agenda procede de la [crónica del Smartlog Ointxe publicada en Goiena el 15 de noviembre de 2026](https://goiena.eus/debagoiena/1794764245156-asteburuan-jokatutako-bi-partiduak-irabazi-ditu-smartlog-ointxek). El pie de la aplicación enlaza a la fuente.

## Pruebas y contribuciones

```bash
python manage.py check
python manage.py makemigrations --check --dry-run
python manage.py test
npm ci --prefix app
npm run build --prefix app
npm test --prefix app
```

La integración continua comprueba Django sobre PostgreSQL, la exportación estática alternativa de Cloudflare y la aplicación. Documenta cambios en [Issues](https://github.com/bmadina-birt/ointxe/issues), usa una rama por cambio y abre un pull request hacia `main` con las comprobaciones realizadas. No adjuntes actas, capturas de la zona privada, bases locales ni secretos a una incidencia o PR.
