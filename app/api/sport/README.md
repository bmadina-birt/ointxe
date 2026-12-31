# Modelo deportivo de Ointxe

En Neon, elige la base `ointxe` y el esquema privado `sport`. Las veintiuna tablas son el origen de la agenda, las actas, las estadísticas y las comprobaciones del lector. La web y las federaciones siguen usando sus formatos de intercambio. `sport_v1` conserva la versión anterior al cambio.

## Calendario y competición

`club_id` y `season` delimitan una temporada del club. Los identificadores de equipo, competición, fase y partido solo tienen significado dentro de ese ámbito. Los nombres comerciales se conservan por temporada. Los rivales se guardan con el nombre publicado por la federación. Un cambio de patrocinador no atribuye la identidad de un rival a otra entidad.

```mermaid
erDiagram
  clubs ||--o{ seasons : disputa
  seasons ||--o{ teams : inscribe
  seasons ||--o{ competitions : participa
  competitions ||--o{ rules : regula
  competitions ||--o{ stages : incluye
  teams ||--o{ entries : compite
  stages ||--o{ entries : admite
  stages ||--o{ standings : clasifica
  standings ||--o| standing_totals : desglosa
  stages ||--o{ games : programa
  games ||--|{ team_games : enfrenta
  teams ||--o{ team_games : juega
  teams ||--o{ friendlies : participa
```

- `entries` enlaza una misma plantilla con todas sus fases, incluida una segunda liga, una fase de ascenso o una copa. `rules` conserva el texto de cada regla en el orden de la federación.
- `standings` conserva la posición y el balance de cada participante, también de los rivales. `standing_totals` almacena las estadísticas avanzadas que publica FEB.
- `friendlies` guarda los amistosos del grupo 0 de Gisaski por club, temporada e identificador federativo. `sport.friendly_feed` solo se une a la lectura de la agenda. No existen claves desde actas ni clasificaciones hacia estos partidos.
- `games` recoge una sola vez el partido y el resultado oficial. `team_games` identifica el lado de Ointxe. Un derbi admite dos filas, una por equipo. El orden, las suspensiones y la hora todavía desconocida se conservan.
- `report_scores` compara ambos marcadores cuando existen parciales. La clasificación siempre usa el resultado oficial. Si no hay parciales, la comparación queda sin determinar.

## Actas e identidad

```mermaid
erDiagram
  team_games ||--o| sheet_checks : comprueba
  team_games ||--o| reports : documenta
  reports ||--o{ periods : desglosa
  reports ||--|{ player_game_stats : registra
  player_game_stats ||--o| box_scores : amplia
  teams ||--o{ roster : inscribe
  clubs ||--o{ players : identifica
  players ||--o{ roster : pertenece
  roster o|--o{ player_game_stats : participa
  teams ||--o| identity_versions : revisa
  identity_versions ||--o{ player_links : agrupa
  roster ||--o{ player_links : relaciona
```

Cada ficha tiene una clave compuesta por `club_id`, `season`, `game_id` y `team_id`. La revisión evita que una edición tardía sustituya otra más reciente. `periods` conserva parciales y prórrogas. `player_game_stats` conserva la línea original, la grafía, el dorsal como texto, la participación, la titularidad, los puntos, los tiros convertidos y las faltas. `box_scores` amplía las líneas que disponen de desglose FEB. `NULL` significa que el dato se desconoce. Las guías y marcas del reconocimiento de imágenes permanecen en JSON dentro de `sheet_checks`.

Cada persona se identifica por `(club_id, player_id)` en `players`. El UUID es independiente del nombre, el dorsal, el equipo y la temporada. Las variantes se guardan en `roster`. Una grafía nueva recibe un UUID provisional dentro de la plantilla. Una línea con solo dorsal conserva sus puntos y carece de identidad asignada. Dos homónimos exactos en la misma plantilla requieren una distinción explícita en la ficha.

Las equivalencias de `player_links` se aplican sin alterar el acta. Si dos variantes coinciden en un partido o una deja de aparecer, la equivalencia queda suspendida. `player_seasons` y `player_careers` omiten líneas sin identificar, fichas en conflicto y jugadores que constan como ausentes. Desglosan las participaciones conocidas y las de participación incierta. La media de carrera se calcula sobre todas las apariciones incluidas.

Al confirmar una variante, `reconcile` mantiene el mismo UUID en todas las filas asociadas. `alias_origin` permite separar grafías y `prior_player` conserva la última identidad de la raíz para deshacer un cruce de plantillas. Solo se retira de `players` un UUID que ya no tenga referencias activas. Las líneas originales se conservan. El servidor calcula las trayectorias por UUID y solo sirve el desglose con permiso para leer actas.

## Carga de 2025/26

1. Reunir los calendarios de Gisaski, Basketbasko y FEB, cotejar los partidos compartidos y deduplicar las fases. Comprobar los dos balances para cualquier reconstrucción. En el partido `gisaski-3283744`, único sin tanteo en su grupo, ambos balances dan 20–0. Se marca expresamente en la presentación.
2. Ensayar en una rama privada. Aplicar `put_calendar`, `put_report` y `put_check` con las claves del archivo. Contrastar la suma de las líneas con los parciales del equipo. Las fotos y los escaneos ilegibles conservan el estado de lectura. Mantener las actas, los nombres y los lotes de trabajo fuera de Git y de los recursos públicos.
3. Contrastar nombres y apellidos completos, iniciales, abreviaturas, plantillas y progresión de categoría. Una coincidencia de dorsal aislada no identifica a una persona. Comprobar que ninguna pareja propuesta haya jugado en la misma acta. Conservar, siempre que sea posible, el UUID de la ficha vigente.
4. `sport.apply_rosters(club_id, lote_jsonb)` recibe una lista privada de personas. Cada una aporta `season`, `team`, `root`, `name` y una lista `rows` con `season`, `team`, `root`, `keys` y el UUID previo opcional `prior`. La operación valida las plantillas completas, las equivalencias existentes y la ausencia de coincidencias en un partido. Ejecutarla una sola vez en la transacción de carga. Ante un conflicto, rehacer el contraste con los datos vigentes.
5. Antes de confirmar, verificar `season_overview`, los casos de `report_scores`, las equivalencias pendientes y la ausencia de filas repetidas por persona y partido. Para restaurar el archivo, usar una copia v2 posterior a la importación. Así se conservan los mismos identificadores.

## Consultas para Dirección

Vista de conjunto de cada temporada del club

```sql
SELECT * FROM sport.season_overview
WHERE club_id = 'ointxe' ORDER BY season DESC;
```

Diferencias entre el marcador oficial y la suma de parciales

```sql
SELECT season, game_id, home_points, away_points, sheet_home_points, sheet_away_points
FROM sport.report_scores
WHERE club_id = 'ointxe' AND different ORDER BY season, game_id;
```

Trayectoria por equipo y temporada. Sustituye el parámetro por un UUID comprobado en el ámbito privado del club

```sql
SELECT p.season, t.name, p.appearances, p.games_unknown, p.points, p.points_per_game
FROM sport.player_seasons p JOIN sport.teams t USING (club_id, season, team_id)
WHERE p.club_id = 'ointxe' AND p.player_id = $1::uuid
ORDER BY p.season, t.name;
```

Para unir dos temporadas, el propietario verifica la identidad con el club y elige el UUID de destino. `sport.confirm_player(club, temporada, equipo, clave_normalizada, uuid_actual, uuid_destino)` solo asocia una fila concreta y comprueba el identificador de partida. Devuelve falso si cambió desde la consulta. Conserva el UUID anterior para poder invertir la asociación. Una variante ya agrupada se gestiona desde su raíz. Para otra entidad se requiere un despliegue que aísle también permisos, editorial, automatizaciones y almacenamiento. Los dos identificadores del modelo por sí solos no autorizan acceso.

## Instalación y paso desde v1

Se requiere PostgreSQL 17 con UTF-8 y el rol propietario de la base del club. Usar una conexión directa. Probar primero en una rama de Neon. Cada fase se ejecuta en una transacción. Antes del cambio comprobar que hay una copia recuperable y que no está ejecutándose la renovación de agenda.

1. Para una base nueva aplicar los scripts `schema.sql`, `portal.sql`, `management.sql` y `operations.sql` del directorio superior, en ese orden. Si ya existe el esquema v1 con cinco vistas se omite este paso.
2. En la primera transacción aplicar `01-model.sql`, `02-calendar.sql`, `03-reports.sql`, `04-identity.sql` y `05-migrate.sql` en orden. Los datos anteriores de 2026/27 se transforman dentro de la base. `sport_v1.check_import()` coteja cada calendario, cada ficha, cada revisión, los metadatos de los lectores y las equivalencias. Un error revierte el lote. Cuatro disparadores temporales trasladan escrituras de la versión antigua hasta el corte.
3. Desplegar las funciones `club` y `acceso` del mismo cambio, conservando sus secretos. Verificar `/health`, `/agenda` y la denegación de las rutas privadas sin sesión. Durante el corte mantener en pausa la edición. Los importadores envían el club y la temporada esperados junto con su identidad temporal.
4. En una segunda transacción aplicar `06-activate.sql`. Se cotejan de nuevo los dos modelos. Si no coinciden, revisar la escritura intermedia antes de continuar. Las tablas originales pasan a `sport_v1` y los disparadores temporales se retiran. Los scripts numerados se aplican una sola vez.
5. Aplicar `07-person.sql`, `08-rosters.sql`, `09-friendlies.sql` y `10-friendly-scores.sql` en orden y en una sola transacción. Con una base nueva vacía, cargar la copia v2 o crear la fila del club en `sport.clubs` y publicar el calendario validado mediante `sport.put_calendar`. El archivo de consulta usa `/agenda/2025-26` y mantiene separadas las claves de cada temporada. La actualización periódica solo escribe en la temporada vigente.
6. Comprobar la ejecución de GitHub Actions y la copia en R2. Una copia v2 incluye las veintiuna tablas deportivas, con sus UUID y claves, y las tablas del portal. Las copias v1 se restauran después del paso 1 y antes del paso 2. Para las v2 se deja vacía la base hasta aplicar los scripts del paso 5. El sobre cifrado conserva su formato y su ubicación en `recovery/v1/`.

Si ya está aplicada la migración 08, continuar con la 09. La migración 10 añade los dos tanteos opcionales y actualiza la vista de amistosos. Publicar primero el portal que acepta el nuevo campo `score`. Aplicar la migración en una transacción y actualizar la función `club`. Las copias v2 anteriores se restauran sin marcador o con la tabla vacía si aún no incluían amistosos.

### Vuelta atrás

Antes del corte, las tablas anteriores siguen en `public`. Si ya hay escrituras en el nuevo modelo, cotejarlas antes de volver a la API anterior. Tras el paso 4, detener las escrituras y ejecutar `rollback.sql` en una sola transacción. El script reconstruye las tablas que leía la API anterior con los datos vigentes, valida su igualdad y conserva ambos esquemas para revisión. Rechaza temporadas o identidades confirmadas que la versión anterior no podría representar. Volver a desplegar las dos funciones de la versión anterior antes de reanudar las escrituras. Tras una reversión, ambos esquemas quedan como archivo y es necesario preparar una migración nueva para volver al modelo relacional.

## Comprobaciones automáticas

Las pruebas de PostgreSQL se ejecutan en una base local de CI dentro de transacciones que se revierten al finalizar. Cubren la conversión completa, identidades, aislamiento entre clubes y temporadas, un derbi, correcciones manuales, conflictos de versión, permisos, reversión y restauración cifrada.
