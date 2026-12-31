# Ointxe Saskibaloia · Arrasate

Web del club para móvil y escritorio, en euskera y castellano. Desde la portada se puede consultar la actualidad, localizar partidos de la semana, exportar eventos de calendario, guardar equipos favoritos en el dispositivo y compartir una jornada o un partido. Las fichas incluyen resultados, clasificaciones, balance por equipo y fases de competición. Las denominaciones de las competiciones y los resúmenes de las bases están traducidos en la app.

**Temporada 2026/27** · La copia de partida de la app se verificó el 22 de diciembre con 349 partidos, 208 marcadores y 29 equipos. En la web, el pie muestra la fecha de la última sincronización disponible. Los resultados sin confirmar nunca cuentan como un 0–0.

**Archivo 2025/26** · [Resultados](https://ointxe.pages.dev/?temporada=2025-26#resultados) · [Clasificaciones](https://ointxe.pages.dev/?temporada=2025-26#clasificaciones) · [Jugadores y actas](https://ointxe.pages.dev/?temporada=2025-26#estadisticas/actas)

El selector permite volver a la campaña en curso. El archivo de 2025/26 reúne 516 partidos de 28 equipos. Hay 477 resultados publicados y uno reconstruido a partir de la clasificación, identificado en la ficha. Los otros 38 encuentros quedan sin marcador. Cuando difieren el tanteo del acta y el resultado oficial, se conserva cada uno para su uso deportivo.

El acceso del club permite seguir la trayectoria de una misma persona por equipo y temporada. Cada deportista identificado tiene un UUID interno. Si solo se conoce el dorsal, la anotación se conserva sin atribuirla a nadie. El [modelo relacional](app/api/sport/README.md) explica cómo comprobar y deshacer asociaciones.

### Cómo interpretar las estadísticas privadas

A 29 de diciembre de 2026, [las estadísticas privadas de 2025/26](https://ointxe.pages.dev/?temporada=2025-26#estadisticas/actas) incluyen 428 de los 472 partidos con marcador que admiten estadísticas individuales (90,7 %). Hay 338 fichas completas y 90 parciales. De los 44 partidos pendientes, 29 tienen foto y 15 carecen de acta disponible. Los seis partidos de 3x3 y los 38 sin marcador quedan fuera. Despliega el resumen del club para consultar la cobertura actual de cada equipo y las máximas anotaciones registradas.

- **PTS/PJ · PTU/J** divide los puntos entre los partidos jugados que constan en las actas. La media conjunta pondera cada etapa por sus partidos. La ficha desglosa las competiciones de copa y permite comparar temporadas.
- **Participaciones**. Un partido registrado con cero puntos sí cuenta. Una convocatoria por sí sola no acredita una participación. Si faltan partidos sin anotar, la media observada puede ser superior a la real.
- **Manuscritas**. El lector comprueba los saltos de uno a tres puntos y el marcador final. Al transcribir un tanteo, `reviewed_lines` comprueba también los parciales disponibles, los dorsales de esa jornada y las identidades duplicadas. Las entradas en pista legibles permiten recuperar participaciones con cero puntos. Una ficha parcial puede carecer de tiros, faltas o quinteto.
- **Máximos**. Se excluyen los dorsales sin identificar y las actas con discrepancias pendientes. Se conservan los empates del club y del equipo. Las marcas describen lo que consta en el archivo.

El histórico empieza en **2025/26**. La web abre la campaña activa, salvo que se comparta un enlace a una temporada publicada como `?temporada=2025-26`. Nire Ointxe se centra en el curso actual. El catálogo de `app/seasons.mjs` incorpora cada nueva campaña al activarla y conserva todas las anteriores desde 2025/26. Las fichas de 2024/25 se mantienen fuera del catálogo, de las consultas de trayectorias y máximos, y de la sincronización. No se piden entregas de actas a las federaciones.

En **Estadísticas → Jugadores y actas**, una cuenta de Dirección con permiso de actas puede abrir un partido histórico sin ficha y transcribir el original. Deben coincidir los puntos. La ficha manual se puede rectificar con control de versión. Las importaciones históricas quedan protegidas. Nunca subir al repositorio originales, listados individuales, guías, correspondencias ni copias de la base de datos.

## Portal de Ointxe

[Portada](https://ointxe.pages.dev/) · [Nire Ointxe](https://ointxe.pages.dev/#favoritos) · [Agenda](https://ointxe.pages.dev/#agenda) · [Acceso del club](https://ointxe.pages.dev/#acceso) · [Administración](https://ointxe.pages.dev/#admin)

La portada, los equipos, los partidos, las clasificaciones y los datos colectivos se consultan directamente. Para consultar las fichas individuales de todos los equipos con actas, entra en **Estadísticas → Jugadores y actas**. Usa el correo autorizado por el club y el código de seis cifras. Los enlaces antiguos a jugadoras abren esta misma vista. Se mantienen los datos reales y las imágenes del club.

### Consultar el acta de un resultado

Las familias pueden abrir **Ver acta oficial** desde un resultado sin identificarse en Ointxe. Gisaski abre el documento de ese encuentro, Basketbasko abre su ficha pública y FEB mantiene la ficha de partido. Si la fuente ya no lo ofrece, el resultado sigue disponible. Solo quienes ya han iniciado sesión con permiso deportivo ven el botón interno **Consultar acta** en la ficha del partido. En un derbi cada equipo tiene su propia ficha.

El visitante recibe únicamente el localizador oficial de un partido. No se entrega la copia privada ni un listado de actas. Las referencias provienen del calendario de la federación y se comprueba que correspondan al número del partido, o al grupo, fecha, condición de local o visitante, visibilidad y marcador de Basketbasko. Las bajas confirmadas se retiran en la siguiente comprobación, con hasta cinco minutos de caché. Sin nuevas confirmaciones caducan a los 21 días. Una incidencia entre dos comprobaciones puede dejar un enlace temporalmente inaccesible.

### Originales privados y recuperación histórica

En [Administración → Archivo de actas](https://ointxe.pages.dev/#admin/archivo) entra una cuenta de Dirección con permiso deportivo. La descarga de una copia desde la ficha exige permiso de actas. Los permisos se vuelven a comprobar en el servidor.

El archivo se alimenta automáticamente. Si el club ya tiene originales propios, el apartado opcional **Añadir copias del club desde un ZIP** permite incorporarlos.

1. Elige la temporada del ZIP. Se admiten hasta 100 documentos PDF, JPG o PNG, con un máximo de 8 MiB cada uno, 40 MiB de ZIP y 64 MiB descomprimidos. Usa un ZIP normal sin contraseña, almacenado o con compresión Deflate.
2. El navegador revisa el contenido, la integridad y los límites. Reconoce nombres como `L3278104.jpg`, `C3278104.pdf`, `3278104.jpg` y `gisaski-3278104.pdf`. Para otros nombres se puede elegir un partido. Se excluyen identificadores de otras campañas, partidos sin marcador y categorías sin ficha individual.
3. Comprueba el lote y pulsa **Guardar en privado**. Solo se envían los documentos seleccionados. Repetir el ZIP conserva las copias anteriores. Una versión diferente o una huella asociada a otro partido se marca como conflicto. Un ZIP nunca publica un enlace, altera una ficha ni acredita por sí mismo la anotación individual. Desde **Originales guardados** se puede descargar el documento y abrir su ficha para completar los datos pendientes.

La sincronización habitual ejecuta `agenda.vault` después de los resultados, las estadísticas y el respaldo. Reutiliza los bytes disponibles del lector y completa por turnos hasta 22 originales de la temporada activa, 26 de la anterior y, cuando haya más años publicados, 12 de cada campaña más antigua, con un máximo de 260 segundos para el conjunto. La publicación continúa si R2 no responde. Las sesiones del panel y la identidad temporal de GitHub Actions están separadas. Solo se admite el flujo de agenda de `main` con audiencia `ointxe-vault`. Los originales, las URLs temporales y los datos de las plantillas quedan fuera de Git y de los registros del trabajo.

El prefijo privado `originals/v1/` de `ointxe-media` en la UE usa R2 Standard. El control de almacenamiento reserva capacidad antes de cada alta con escritura condicional por ETag. La huella SHA-256 evita duplicados. Una interrupción mantiene la reserva para reanudarla con el mismo documento. Los topes conjuntos del archivo son **2 GB, 2.500 originales y 1.200 altas por mes UTC**. Se detienen las altas al llegar al primer límite. Se mantienen consultas y resultados. La [franquicia de R2](https://developers.cloudflare.com/r2/pricing/) es compartida con todos los demás usos de la cuenta. Estos topes no limitan la factura de otros proyectos.

### Instalar Ointxe en el móvil

Entra en [Ointxe](https://ointxe.pages.dev/) y pulsa **Instalar** o **Instalatu** en la cabecera. En tabletas táctiles con la navegación de escritorio se encuentra al pie de página. Si el navegador ofrece la instalación se abre su diálogo. Si ya lo descartaste o no está disponible, el mismo botón explica cómo añadir el icono en Chrome para Android o en Safari para iPhone y iPad. No hay que iniciar sesión. El acceso se oculta al abrir Ointxe como aplicación.

Los iconos de instalación usan el balón blanco del escudo sobre el fondo morado de Ointxe. Android recibe tamaños de 192 y 512 px con `purpose: maskable`, el resto tiene variantes convencionales y Apple usa la de 180 px. Las rutas nuevas permiten renovar el icono manteniendo la identidad de la aplicación.

### Nire Ointxe · Mi Ointxe

Pulsa la estrella de la cabecera y elige uno o varios equipos. Las estrellas que ya habías marcado en Equipos siguen disponibles. En [Mi Ointxe](https://ointxe.pages.dev/#favoritos) verás tu próxima jornada con indicaciones para llegar, el último resultado de cada equipo, sus fases y las noticias relacionadas. Si aún falta el calendario de un equipo, su ficha sigue accesible. Puedes cambiar la selección en **Editar equipos**.

La selección se guarda en cada navegador (`oi-stars`) y cada temporada archivada conserva su lista independiente. La web compara cada actualización de la agenda con la anterior de ese navegador. En Agenda y Nire Ointxe, los avisos de nuevas citas y de cambios de fecha, hora, pista o estado se mantienen hasta el día del partido incluido. Si el partido cambia de día, cuenta la nueva fecha. El aviso desaparece antes si se marca como visto o se publica el resultado. Si se publica una fase completa de un equipo conocido, solo se destaca su primer partido pendiente. Los demás forman parte del calendario habitual y pueden generar avisos si cambian más adelante. La primera visita sin una copia previa inicia la comparación. Los avisos se consultan dentro de la web.

En **Calendario** puedes descargar los próximos partidos una vez o suscribirte a los equipos que hayas seleccionado. La suscripción sigue el calendario publicado durante la temporada. Si cambias de equipos, sustituye la suscripción. Cada aplicación de calendario decide cuándo vuelve a consultar el enlace.

El enlace `/api/calendario.ics?equipos=…` incluye los identificadores públicos de los equipos elegidos. El Worker filtra la misma agenda colectiva validada y almacenada en caché, sin enviar la selección ni las credenciales al origen. Cada partido conserva su UID en las rectificaciones. Las suspensiones, los aplazamientos y las cancelaciones se comunican con `STATUS:CANCELLED`. Las fechas se convierten de la hora peninsular a UTC.

### Qué se juega cada equipo

Para probarlo en cinco minutos con dirección o con una familia, abre la web desde el móvil y sigue estos pasos.

1. En [Nire Ointxe](https://ointxe.pages.dev/#favoritos/elegir), marca los tres cadetes femeninos. Comprueba que se distinguen Oro, Participación del grupo 1 y Participación del grupo 4. Cambia de idioma y vuelve a entrar.
2. En [Oro](https://ointxe.pages.dev/#clasificaciones/jma-ointxe-oro-2026), compara la tabla con los cruces previstos. Comprueba que el rival hipotético nunca aparece como una cita en el calendario.
3. En [Participación G1](https://ointxe.pages.dev/#clasificaciones/gisaski-29-618-748), abre el resultado del cruce. En [Participación G4](https://ointxe.pages.dev/#clasificaciones/gisaski-29-618-747), comprueba qué puestos llevan a A-2. Son los ejemplos del 28 de diciembre de 2026. La web avanzará cuando se publiquen las siguientes fases.
4. Abre [la jornada](https://ointxe.pages.dev/#agenda), localiza un partido, comprueba la pista y comparte su enlace. Verifica desde una ventana privada que la agenda sea accesible y las actas y los carteles sigan protegidos.

La prueba funciona si la familia identifica a su equipo, explica qué está confirmado y encuentra su próximo partido o entiende por qué falta. Anota cualquier confusión por idioma y equipo, sin recoger nombres de menores ni capturas del área privada.

La web identifica como publicados los datos de la agenda y el marcador federativo. «Si acabara hoy» utiliza el orden de la tabla provisional. «Según las bases» aplica el reglamento a un grupo con todos los partidos disputados. Los cruces dependen de la elegibilidad y del calendario oficial. El resultado de un cruce prevalece sobre la situación al terminar el grupo. Un amistoso no sustituye la fase de liga. El aviso de nueva fase aparece con el primer partido nuevo al actualizar la web en el mismo navegador y permanece hasta el día del partido incluido, salvo que se marque como visto o se publique el resultado.

Los criterios de `app/competition.mjs` se revisan por temporada y código de fase. Para extenderlos, comprueba la página de las [bases guipuzcoanas](https://www.gisaski.eus/site/contenido/media/sistemas-de-juego-2026-2027-5.pdf) o de la [FEB](https://www.feb.es/Documentos/Enlaces/%5B6548%5DBBCC%20Liga%20Femenina%202%2026-27%20-%20Versi%C3%B3n%20Web.pdf#page=15), el tamaño real del grupo, los descansos, posibles excepciones y el tipo de cruce. Añade pruebas de clasificación incompleta y de calendario posterior. Si faltan bases verificadas o hay una fase desconocida se muestran los datos disponibles sin inferir un ascenso. Una renuncia o vacante puede alterar el cuadro previsto. La fase y los cruces publicados prevalecen sobre los cálculos. Las resoluciones que solo aparezcan en circulares requieren contraste con la federación. En las jornadas de escuela se priorizan las citas.

### Amistosos en la agenda

En cada actualización se revisan la semana en curso, la siguiente y la anterior en [Jornada actual de Gisaski](https://www.gisaski.eus/es/competicion/jornada-actual/). Se consultan los tres índices de la referencia 618 y hasta seis fichas de grupo 0 por semana, con prioridad para las selecciones. Solo entran partidos marcados expresamente como amistosos. La comprobación de Basketbasko sigue centrada en los grupos de competición.

Los equipos se reconocen por nombre completo, categoría y género. Entre homónimos se puede usar una pista exclusiva con al menos dos partidos como local. La ficha avisa cuando se ha deducido la plantilla por el pabellón. Una coincidencia ambigua se descarta. Ejemplo de [Ibarra el 30 de diciembre de 2026](https://www.gisaski.eus/es/competicion/jornada-actual/?referencia=618&jornada=2027-01-03&categoria=170).

Cuando Gisaski publica ambos tanteos se muestra el marcador en Resultados, la agenda, las fichas, la portada y Mi Ointxe. La semana anterior se repasa para recoger marcadores tardíos. Un marcador completo corrige otro anterior. Si falta un tanteo o el marcador es 0–0 se conserva el último resultado válido.

Los amistosos también aparecen en las suscripciones de calendario. No generan estadísticas, clasificaciones, actas pendientes ni cambios de fase. El identificador federativo permite corregir un horario sin duplicarlo. Dos lecturas completas distintas sin el partido antes de su inicio indican cancelación. Una caída o lectura parcial no cancela partidos. Los encuentros publicados solo en redes no se detectan.

### Seguimiento de la agenda

**Para dirección.** Una jornada normal no requiere abrir el panel, introducir resultados, aprobar cada acta ni redactar una noticia. La web actualiza agenda, clasificaciones, resultados, estadísticas a partir de las fichas que puede validar y el resumen deportivo de portada. Las cinco revisiones semanales siguen el horario de Madrid. La publicación puede llegar con retraso respecto a la federación. Un acta pendiente queda fuera de las medias.

En [Administración](https://ointxe.pages.dev/#admin), con el rol de Dirección, enséñale al club estas tres cosas.

1. **Sin tareas para el club** muestra las últimas fechas de agenda, revisión de actas y respaldo, junto a la próxima revisión prevista. Es el estado de los controles automáticos. No certifica que se hayan publicado todos los horarios y actas.
2. **Qué sigue comprobando la web** agrupa las esperas normales, como una fase sin calendario o dos fechas diferentes a semanas vista. La web vuelve a consultarlas. Sin obligación de marcarlas como leídas.
3. **Revisar** enlaza el partido si detecta un posible duplicado, marcadores contradictorios entre fuentes o un problema de horario o pista a tres días vista. Si basta con esperar a la corrección federativa, el aviso se retira al actualizarse. Un fallo de fuente no se interpreta como una confirmación. Si se interrumpe el lector, o pasan más de 60 horas sin una actualización, revisión o copia válida, consulta **Ver ejecuciones**. Las alertas del panel se consultan al abrirlo. No se envían correos desde el sitio.

| Quién | Cuándo hace falta intervenir |
| --- | --- |
| Responsable deportivo | Si persiste una discrepancia relevante, confirmar con el delegado o la federación. La web mantiene la fuente de origen y no inventa marcadores. |
| Comunicación y secretaría | Cuando hay novedades propias, como un campus, una cuota, publicaciones o fotos autorizadas. Se pueden programar y retirar anuncios. |
| Dirección | Conceder y retirar permisos, nombrar un segundo responsable y custodiar la clave de recuperación fuera de la base de datos. |
| Soporte técnico | Comprobar un fallo persistente, cambios de formato o grupos sin equivalencia. Al cambiar de temporada, revisar inscripciones, reglas, fuentes y accesos. |

**Si se para la actualización.** En [Renovar calendario y clasificaciones](https://github.com/bmadina-birt/ointxe/actions/workflows/agenda.yml), comprueba la última ejecución. Si está desactivado, habilita el flujo y lánzalo en `main`. Si solo falló un trabajo, reintenta los fallidos. Confirma la fecha en el panel y el mensaje de reserva en el trabajo de publicación. [GitHub puede desactivar los flujos programados de repositorios públicos tras 60 días sin actividad](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/disable-and-enable-workflows). Conviene comprobarlo a la vuelta de un parón largo. La reserva permite seguir consultando la agenda, pero no la actualiza por sí misma.

**Funcionamiento.** En la lectura del calendario, se reintentan los errores de transporte y algunos códigos transitorios una vez por consulta y hasta cuatro por servidor. Se respeta un 401, 403 o 429. El contraste con Basketbasko se hace por grupo autonómico y separado de las actas. El artefacto colectivo de un día incluye un parte con horas e identificadores públicos. Se separa antes de publicar en Neon. Después, el flujo de `main` con identidad temporal para `ointxe-continuity` envía el parte a `/api/seguimiento`. El Worker obtiene de Neon la agenda colectiva aceptada, valida la versión y guarda solo dos objetos rotativos en el contenedor privado `OINTXE_MEDIA`.

- `continuity/v1/calendar.json` permite servir la última agenda validada en la web y la suscripción al calendario si falla la lectura principal. Conserva su fecha real. No contiene actas, permisos ni estadísticas individuales y no sustituye la [copia cifrada](#copias-y-recuperación).
- `continuity/v1/review.json` conserva el contraste para Dirección. Solo se recuperan discrepancias anteriores si siguen coincidiendo los participantes, la fase, fecha, hora y resultado de la agenda original. Un error de este control no bloquea la publicación principal.

Pruebas específicas con `python -m unittest agenda.test_calendar_client agenda.test_fixture_check agenda.test_sync_club` desde la raíz y `node --test tests/competition.test.mjs tests/continuity.test.mjs tests/sync.test.mjs` desde `app`.

### Autonomía de Dirección

**Una vez en cada dispositivo de confianza.** Inicia sesión con un permiso de Dirección, abre [Administración](https://ointxe.pages.dev/#admin) y pulsa **Activar avisos**. Acepta el permiso en el dispositivo. En iPhone o iPad, añade antes la web a la pantalla de inicio y ábrela desde el icono. Nadie recibe avisos por defecto. El club puede suscribir hasta seis dispositivos.

**Cuándo se avisa.** El control de Cloudflare funciona cada media hora, independientemente de GitHub. Si detecta una incidencia en dos pasadas seguidas, envía un aviso genérico entre las 08:00 y las 21:00 de Madrid. Agrupa las incidencias, espera al menos doce horas entre entregas a un mismo dispositivo y deja de repetir las que siguen abiertas. Al tocar el aviso se abre el panel. Hace falta identificarse para ver los detalles. Una fecha lejana o un acta en espera de publicación no bastan para generar una notificación.

- **Deporte** confirma con la federación las discrepancias próximas de fecha, hora y pista, posibles duplicados o marcadores distintos. El aviso desaparece si las fuentes se corrigen.
- **Dirección** comprueba el panel si se detiene la actualización, falla una ejecución, faltan copias o aparece la próxima campaña. La hora prevista puede retrasarse. El sistema espera nueve horas antes de señalar una publicación tardía si el trabajo ya no está en marcha.
- **Cambio de responsable o teléfono perdido.** En **Supervisión y dispositivos**, retira las suscripciones y vuelve a activar solo los dispositivos autorizados. Cerrar sesión deja los avisos genéricos activados. Las suscripciones caducan a los 180 días y se retiran si el proveedor devuelve 404 o 410. Se puede desactivar este dispositivo desde el mismo panel.
- **Si falla el propio supervisor**, el panel avisa a las tres horas sin señal. Si tampoco hay red o Cloudflare no responde, los avisos pueden no llegar. El funcionamiento de la web pública no depende de activar las notificaciones.

#### Continuidad de las actualizaciones

Hay cinco turnos principales y un segundo intento programado 90 minutos después de cada uno. El control de turno lee la fecha de la agenda colectiva en horario de Madrid. Si la publicación ya se ha completado, se ahorra la segunda descarga federativa. Si la consulta falla, prevalece la actualización. Las ejecuciones manuales y por cambios de código no se omiten. El grupo de concurrencia mantiene un solo proceso a la vez. Los dos turnos dependen del programador de GitHub.

En los tres primeros días de cada mes, el trabajo aislado `continuidad` consulta el estado y solicita la habilitación preventiva únicamente si el flujo ya está activo. Usa el permiso temporal de Actions, sin descargar el repositorio ni ejecutar los importadores. Esto reduce el riesgo de inactividad. GitHub no garantiza el reinicio de su contador por esa solicitud. Una tarea detenida no puede reactivarse a sí misma.

El Worker `ointxe-guardia` consulta el estado público del flujo y comprueba la copia colectiva, las discrepancias y el respaldo en el R2 europeo incluso si GitHub deja de ejecutarse. Si la API de GitHub no responde, sigue controlando las fechas de los datos. El permiso de escritura externo es opcional y no se habilita durante la instalación normal. Sin él, una suspensión completa requiere que alguien con acceso a GitHub habilite y ejecute el flujo. Una pausa manual se respeta siempre.

#### Preparación de la campaña siguiente

1. El supervisor guarda la agenda colectiva de cada campaña con su propia clave. Consulta diariamente las temporadas publicadas en Gisaski. Busca la temporada consecutiva y las cinco competiciones por su denominación, sin sumar uno a los identificadores. Ante un cambio de formato conserva el último catálogo reconocido.
2. Cuando hay cinco referencias inequívocas, el trabajo `pretemporada` del lunes, miércoles y viernes identifica equipos del club por su escudo, separa grupos y comprueba las fechas. Guarda un inventario privado con recuentos, equipo, categoría y primer partido. Si desaparece un grupo o pierde partidos, el panel conserva la última lista válida y avisa, aunque el total aumente. El aviso se retira al recuperar la cobertura. La lectura no solicita actas.
3. En **Próxima temporada**, Dirección contrasta los equipos y abre los enlaces federativos. Antes de pasar a producción hay que confirmar inscripciones, grupos de Basketbasko y FEB, bases y permisos. La activación deportiva de la nueva temporada todavía requiere actualizar los identificadores y las reglas por PR y comprobar la importación. Un cambio de patrocinador no reasigna jugadores ni permisos.
4. El archivo colectivo no sustituye las copias cifradas ni la custodia de la clave de recuperación.

#### Instalación técnica del supervisor

En `app`, ejecuta `npm ci` y `npm run build:guard`. Despliega `portal/dist/guard.js` como módulo con un evento programado, sin dominio público ni rutas HTTP, con la misma vinculación privada `OINTXE_MEDIA` de la UE y el cron UTC `11,41 * * * *`. Verifica la fecha de supervisión al abrir Dirección. El despliegue de Pages se hace por separado. Tras cambiar las funciones compartidas se deben reconstruir ambos.

El prefijo privado `operations/v1/` de R2 contiene el estado, el catálogo, el inventario, las copias de temporadas y, al activar la función, las claves de notificación y suscripciones de dispositivo. No publiques estos objetos ni copies sus contenidos en incidencias. Las operaciones de gestión requieren permiso de Dirección. El inventario acepta exclusivamente el flujo de agenda en `main` con la audiencia OIDC `ointxe-season`. Los detalles de usuarios, claves de suscripción y enlaces de actas no forman parte del aviso.

Si el club decide habilitar un segundo programador con escritura, el secreto opcional `AGENDA_ACTIONS_TOKEN` se configura únicamente en el Worker de supervisión, restringido a este repositorio y Actions con escritura. No debe estar en Pages, Git ni el navegador. El control permite una solicitud por turno ante retrasos o un fallo y solo reactiva una suspensión identificada por GitHub como inactividad. Antes de habilitarlo, el club debe valorar el acceso de escritura y la renovación de esa credencial.

### Agenda de jornada

El recuento responde a los filtros de equipo, localía, día y favoritos. La vista por pabellón reúne las distintas denominaciones de Ibarra y Musakola y conserva la pista concreta en cada partido. Los aplazamientos y las citas pendientes de confirmación se muestran por separado. **Compartir resumen** prepara el texto de la selección y un enlace a la agenda pública. La creación de carteles sigue requiriendo permisos.

## Administración del club

Entra en [Administración del club](https://ointxe.pages.dev/#admin) con tu correo autorizado y el código de seis cifras. El panel muestra las herramientas y las páginas que puedes gestionar. El servidor comprueba cada operación. La sesión dura como máximo ocho horas. Para salir, abre **Mi cuenta → Cerrar sesión**.

| Perfil | Herramientas |
| --- | --- |
| Dirección | Las ocho páginas del club, noticias, portada, carteles y gestión de permisos. Para gestionar las actas se requiere además el permiso de Deporte. |
| Administración | Tienda, abonos, campus y documentos. |
| Comunicación | Noticias, portada, carteles, club, escuela, archivo de fotos, patrocinadores y campus. |
| Cuerpo técnico | Carteles y consulta de estadísticas individuales de los equipos asignados. Recibe los totales por jugador, sin documentos originales ni permisos de edición de actas. |
| Deporte | Consulta y edición de actas, noticias, portada y carteles. Se configura en la función de acceso. |

### Autorizar a una persona

En [Personas y permisos](https://ointxe.pages.dev/#admin/permisos), Dirección introduce el correo, elige el perfil y, para el cuerpo técnico, selecciona uno o varios equipos. Revisa los datos antes de confirmar. La persona solicita su código al entrar en la web. Dar de alta un correo no envía invitaciones. Cambiar o retirar un permiso invalida las sesiones de esa persona. Cada usuario tiene un perfil. Nadie puede modificar su propio acceso ni el de las cuentas fijas desde el panel.

En instalaciones anteriores, aplica [la actualización de perfiles](app/api/retire-posters-role.sql) tras revisar los permisos de Carteles. La migración se detiene si aún hay cuentas de ese perfil. El alta en Comunicación debe ser explícita porque permite editar noticias y páginas del club.

**Si falla el envío del código.** En Neon, revisa en «Settings → Better Auth» que [el acceso por correo esté activo](https://neon.com/docs/auth/guides/plugins/email-otp), con verificación obligatoria y método OTP. Los dos puntos de acceso al código requieren esta opción. Permite el alta de identidades para que pueda entrar por primera vez cada persona autorizada. Solo una cuenta con permisos vigentes en Ointxe puede abrir una sesión del club. Los cambios de permisos se hacen desde la web.

En la web solicita el código una vez y espera un minuto antes de repetir. Revisa el remitente Neon Auth y la carpeta de spam. Si hay un error de servicio, contrasta la hora de la solicitud con los estados HTTP en los registros de Neon Auth. Nunca compartas el código ni lo incluyas en una incidencia.

Las cuentas fijas se configuran mediante secretos de la función `acceso`, con los correos separados por comas. `CLUB_DIRECTOR_EMAIL` define Dirección. Si está vacío, la primera dirección de `CLUB_EDITOR_EMAIL` asume también Dirección. `CLUB_EDITOR_EMAIL` mantiene el acceso deportivo completo. `CLUB_NEWS_EDITORS` concede Comunicación, incluida la creación de carteles. La cookie usa Secure, HttpOnly y SameSite. La base guarda la huella de la sesión. El navegador excluye de la caché sin conexión las actas, los borradores y los módulos privados.

### Editar una página

1. En **Páginas del club**, elige una ficha. Cambia de apartado en el menú lateral o en el selector del móvil. Los datos comunes, como precios y fotos, se editan una vez. Usa **Castellano** y **Euskara** para cada texto traducible.
2. Usa **Guardar borrador** y **Vista previa**. Los visitantes siguen viendo la última versión publicada. Si otra persona ha guardado cambios, el sistema evita sobrescribirlos. Conserva tus textos y vuelve a abrir la página para incorporar la revisión más reciente.
3. Pulsa **Publicar** para actualizar ambos idiomas o indica la fecha y hora de Madrid y pulsa **Programar**. Se mantiene la edición vigente hasta la hora elegida. Puedes cancelar la programación. Una nueva publicación sustituye la programación pendiente de esa página.
4. En **Historial**, elige **Recuperar** para revisar una versión anterior, incluida la original de la web. Guarda como borrador o confirma la publicación. Recuperar por sí solo conserva la página pública tal y como está.

- **Tienda** permite editar fotos, precios, tallas y disponibilidad. Separa las tallas con comas, sin añadir «años». Para las prendas sin talla desactiva «Pedir talla». Un producto agotado queda visible y uno oculto se conserva en el panel. «Consultar disponibilidad» permite preparar una consulta sin prometer existencias. Los conjuntos admiten una segunda foto y precio propio.
- **Campus y abonos** permiten fijar el cierre de solicitudes independientemente de la publicación. Se puede conservar el programa y cerrar el enlace de inscripción. Los formularios externos deben configurarse también en su servicio de origen.
- **Patrocinadores** permite cambiar la categoría, el orden, la visibilidad, el enlace y el logotipo. Portada y carteles utilizan los principales activos.
- **Documentos y fotografías** admiten PDF en Documentos (hasta 8 MiB) y fotos autorizadas que se optimizan en el dispositivo. Los archivos nuevos se guardan en Neon al subirlos. El historial conserva los anteriores. Los visitantes pueden acceder a los nuevos archivos solo mientras formen parte del contenido público visible. El material original de Pages sigue siendo público en sus URL originales. Revisa el almacenamiento de Neon al incorporar archivos pesados.

## Cloudflare Pages y Neon

Desde `app`, con Node 24, ejecuta `npm ci`, `npm run build` y `npm test`. Para la publicación directa de Pages ejecuta `npm run build:pages`. Sube únicamente `app/portal/dist/Ointxe.zip` al proyecto de [Workers & Pages](https://dash.cloudflare.com/?to=/:account/workers-and-pages). El ZIP contiene los recursos del club, las cabeceras, las rutas y el Worker para `/api/*`. El comando `npm run build:portal` genera la versión de un solo módulo para el alojamiento alternativo. Ambos usan el mismo cliente, los mismos permisos y la misma temporada.

1. En Neon, activa Managed Better Auth en la base `ointxe` y sigue la [instalación del modelo deportivo](app/api/sport/README.md#instalación-y-paso-desde-v1). Incluye los cuatro scripts iniciales, la migración en dos fases y la comprobación previa al corte. La función `club` recibe el calendario y las actas de GitHub Actions.
2. Desde `app`, empaqueta `api/portal.mjs` con `npx esbuild api/portal.mjs --bundle --platform=node --format=esm --minify --target=node24 --outfile=dist/acceso/index.mjs`. Despliega `index.mjs` en la raíz del ZIP de la función `acceso`. Configura allí los permisos. Neon proporciona la conexión y la URL de autenticación. Repite el empaquetado con `api/index.mjs` para la función `club`. Comprueba los orígenes en `portal/worker.mjs` y `bridge.mjs`. En Pages vincula un contenedor R2 Standard privado con jurisdicción UE como `OINTXE_MEDIA` en producción antes de subir el ZIP. No habilites el dominio público de R2. Mantén fuera de producción los permisos y contenedores reales.
3. Comprueba sin sesión la portada, las fichas de equipo y la agenda. Los accesos a `/api/actas`, `/api/edicion`, `/api/carteles.js`, `/api/panel.js`, `/api/permisos`, `/api/operaciones`, `/api/respaldo` y `/api/gestion` deben devolver 403. Con la cuenta autorizada comprueba la selección de equipo y el cierre de sesión.
4. Vuelve a desplegar si cambian código o fotografías estáticas. El calendario, los resultados y las actas se actualizan con los procesos existentes. El Worker solo sirve recursos a visitantes sin sesión cuando la función de acceso confirma su publicación. El contenido público de noticias y páginas se puede reutilizar en el centro de datos de Cloudflare hasta 90 segundos, con caducidad anticipada si hay una publicación programada. Las sesiones y el contenido privado quedan fuera de esa caché.

El alojamiento de respaldo privado usa la identidad de Sites y su propio almacén de fotografías. Su Worker requiere autenticación de la plataforma y no debe subirse directamente a Pages. Las rutas del antiguo visor aislado se conservan solo para pruebas de regresión.

### Visibilidad antes de la aprobación del club

El enlace de Pages se puede abrir sin cuenta. Mientras la dirección revisa la web, `app/public/robots.txt` pide a los rastreadores que eviten todo el sitio. El HTML y la cabecera `X-Robots-Tag` también indican `noindex`. Un buscador que respeta el bloqueo de rastreo no llega a leer esa indicación y podría mostrar solo la dirección si la descubre en otra web. Para mantener contenido confidencial se exige autenticación en el servidor.

Cuando la dirección autorice la indexación, habrá que revisar las reglas del dominio que se elija, mantener protegidas las copias de revisión y comprobar la respuesta HTTP después del despliegue. Los permisos de actas, administración y carteles son independientes de estas reglas.

## Portada del club

El morado identifica a Ointxe. Los detalles de portada, agenda, favoritos, estadísticas, administración y carteles usan el turquesa de la equipación 2026/27 (`#8DC3D9`, aproximado a partir de las fotos). Los botones turquesa llevan texto morado oscuro. Sobre fondo claro, las estrellas y las barras tienen un contorno más oscuro. El ámbar identifica avisos, borradores y actas pendientes.

La variable `--turquoise` de `app/public/club.css` y la paleta de `app/poster-art.mjs` comparten el mismo tono. Al cambiarlo, comprueba los carteles con `npm test` desde `app/` y actualiza la versión de caché en `app/public/sw.js`.

En `/` o `/#inicio` aparecen los destacados, el siguiente encuentro de LF2, la actualidad, la jornada, la cantera y los patrocinadores. Se cambia de destacado con las flechas, el teclado o deslizando el dedo. La barra de navegación conserva los accesos directos a la agenda, los resultados y el resto de secciones. Durante el parón, desde Inicio se abre la próxima semana con partidos. **Hoy** permite volver a la semana actual.

- **Deporte.** `app/home.mjs` prepara en el dispositivo los resúmenes de LF2, cantera y Ondoan con la misma copia colectiva que usa la agenda. El liderato requiere que la posición, los partidos jugados y las victorias de la clasificación concuerden con los resultados de esa fase. La jornada omite citas aplazadas, suspendidas o canceladas y puede filtrarse por favoritos. La ficha de cada partido conserva el marcador federativo. La portada no solicita actas ni incorpora datos individuales.
- **Actualidad.** `/#actualidad` reúne la selección vigente. Las noticias deportivas enlazan con el partido, el equipo y la clasificación de esa fase. El panel de Comunicación permite cambiar las noticias sin desplegar código. La sincronización deportiva funciona por separado.
- **Cantera y club.** Las categorías llevan al directorio filtrado, por ejemplo `/#equipos/cadete`. Los enlaces del club llevan a las secciones internas en ambos idiomas. Las solicitudes de abono y los pedidos se tramitan por correo. La preinscripción escolar utiliza el formulario oficial.

El pie de portada agrupa los enlaces en **El club**, **Competición**, **Participa** y **Síguenos**. El correo queda junto al escudo. Las familias pueden localizar la agenda y los resultados en el mismo bloque, o encontrar la escuela, el campus, la opción de asociarse y la tienda en Participa.

El directorio, favoritos, filtros, estadísticas, actas, administración y carteles usan el orden deportivo de `app/team-order.mjs`. Primero va LF2, después las divisiones vascas y las territoriales por nivel, y cierran el bloque sénior las veteranas. Siguen júnior, cadete, infantil, mini y benjamín. Dentro de cada edad se ordena por nivel de competición y, a igualdad de nivel, primero el femenino. La agenda mantiene el horario y usa este criterio para resolver empates. Las tablas de competición conservan el orden federativo.

### Información del club y conservación del archivo

Las páginas internas ofrecen los contenidos de [Ointxe.eus](https://ointxe.eus/) en euskera y castellano. La revisión de ambas versiones se hizo el 25/12/2026. Para una campaña nueva hay que contrastar los datos con el club y comprobar también la versión en el otro idioma.

| Página | Contenido que se mantiene |
|---|---|
| [Conoce Ointxe](https://ointxe.pages.dev/#club/club) | Historia desde 1966, formación, competición, 3×3 y Ointxapeldunak. Las 301 licencias y los 22 equipos de la presentación institucional se identifican como cifras de archivo sin temporada indicada. El contador de la agenda se calcula aparte. |
| [Archivo fotográfico](https://ointxe.pages.dev/#club/archivo) | 45 fotografías en seis categorías. Algunas denominaciones y equipaciones son de temporadas anteriores. Las fichas de los equipos actuales se consultan en Equipos. |
| [Patrocinadores](https://ointxe.pages.dev/#club/patrocinadores) | Seis principales, siete oficiales, seis colaboradores y cuatro amigos. La portada destaca a los seis principales y enlaza la relación completa. |
| [Documentos](https://ointxe.pages.dev/#club/documentos) | Protocolo LOPIVI y estatutos en PDF, además de las bases federativas. Se ha comprobado el contenido de cada PDF porque en el sitio de origen la ficha de estatutos también enlaza al protocolo. |
| [Saskieskola](https://ointxe.pages.dev/#club/saskieskola) | Proyecto educativo, fotografías, preinscripción oficial de Playoff y contacto. |
| [Campus](https://ointxe.pages.dev/#club/campus) | Horarios, programa, edades, precios, camiseta, teléfono, formulario, cartel y galería. El botón de inscripción se oculta al terminar el 30/12/2026. El formulario del club conserva las instrucciones de pago. |
| [Abonos](https://ointxe.pages.dev/#club/socios) | Precios 2026/27, mensaje de las jugadoras, procedimiento, mapa y partidos de casa actualizados con la agenda. El correo inicial pide a administración un canal para completar el alta. El portal no recoge DNI ni IBAN. |
| [Tienda](https://ointxe.pages.dev/#club/tienda) | Colección 2026/27 con nueve artículos y dos chándales, cesta familiar y consulta conjunta por correo. Los modelos anteriores siguen en «Otras temporadas». |

El [formulario de Navidad de 2026](https://docs.google.com/forms/d/e/1FAIpQLSdYgXoiF4elASAAYvjVVBXLsSheHcRNnPOQPOLo0-VrWDQfUg/viewform) es la referencia de tallas y precios de esta colección. Para consultar el chándal de 65 € elige el conjunto. Si eliges por separado la sudadera y el pantalón, cada prenda cuesta 35 €. Una nueva campaña se puede preparar desde **Administración → Tienda** y publicar al confirmar sus condiciones.

La cesta conserva artículos, tallas y cantidades durante la sesión de la pestaña. Al volver se contrasta con el catálogo publicado. **Preparar correo** abre un borrador con el total de los artículos y una pregunta sobre el pago y la recogida y **Copiar lista** permite usar otro correo. La familia decide si lo envía. La web no registra pedidos, reservas ni pagos. La tienda confirma la disponibilidad e indica cómo pagar y cuándo recoger el pedido. Las fotos de esta campaña se sirven desde Pages y no requieren operaciones en R2.

La edición inicial bilingüe se conserva en `app/club-seed.mjs`. Las versiones publicadas desde el panel tienen prioridad sobre esa edición en Pages. Los cambios de contenido se realizan sin despliegue. Los cambios de código se revisan mediante PR. La edición de noticias y la actualización automática de los datos deportivos siguen siendo independientes.

**Archivo multimedia de Pages.** El repositorio público contiene un inventario con la procedencia de los recursos y sus sumas SHA-256 en `app/portal/club-media.json`. El campo `source` identifica el archivo en `https://ointxe.eus/wp-content/uploads/` o la posición en el formulario de la tienda. Se conservan los PDF, el vídeo y las fotos JPEG del formulario. Las fotos de los equipos se sirven en WebP con miniaturas. El navegador solo solicita los archivos cuando se necesitan, fuera de la precarga del servicio sin conexión.

Desde `app`, `npm run build:pages` comprueba los ficheros de `portal/dist/archivo/` y recupera los que falten de la publicación de Ointxe en Pages. También admite `OINTXE_ARCHIVE_HOST` con el dominio de un despliegue anterior del mismo proyecto. Una discrepancia detiene la compilación. Conserva una copia del ZIP de producción en el almacenamiento del club. Para restaurarla sin red, extrae su carpeta `archivo/` en `app/portal/dist/` antes de compilar. Para añadir o sustituir un recurso, actualiza el archivo local, su entrada en el inventario y los textos de ambos idiomas. Las copias locales de trabajo, los originales y los datos de las familias quedan fuera de Git.

## Panel de Comunicación

Abre **Mi cuenta → Noticias y portada** con una cuenta autorizada. La zona de publicación se puede usar desde el móvil.

1. **Noticias.** Pulsa **Nueva noticia** para un aviso de tienda, un campus, inscripciones o actividades. También puedes buscar, editar o archivar las noticias actuales. El icono del ojo lleva a la versión que ven los lectores.
2. **Redacción.** Escribe el titular, la entradilla y el contenido. Puedes utilizar negritas, cursivas, subtítulos y listas. Cambia de pestaña entre **Castellano** y **Euskara** para preparar ambas versiones, cada una con su propio enlace HTTPS y texto de botón. Si falta un idioma, el panel lo advierte antes de publicar y muestra el texto disponible en los dos idiomas.
3. **Fotografía.** Elige una del club o sube una foto autorizada en JPG, PNG o WebP de hasta 20 MB. La aplicación reduce la imagen en el dispositivo y sube una copia de hasta 1,6 MB. Se pueden añadir créditos y seis fotos de galería. Las fotos se suben al seleccionarlas. Quitarlas de una noticia las desvincula y conserva el archivo.
4. **Guardar y revisar.** Guardar un borrador conserva la versión publicada. La vista previa muestra la noticia o el destacado en ES y EU. Si otra persona ha editado la misma noticia, copia tus cambios antes de volver a abrirla.
5. **Publicación.** En **Fechas y horarios** indica la hora de Madrid de inicio y retirada. Por defecto se publica al confirmar y sin fecha de fin. Programar una nueva versión de una noticia ya publicada retira la anterior al confirmar. Para mantener la anterior, prepara otra noticia. Archivar oculta el contenido y permite recuperarlo como borrador.
6. **Portada.** Elige una de las tres posiciones y confirma la publicación. Si hay varias noticias vigentes para un mismo puesto tiene prioridad la última que se publicó. Los huecos se completan automáticamente. **Sin fijar** permite que la selección dependa de la actualidad.
7. **Crónicas.** Busca un partido terminado por equipo o rival. **Crear crónica** genera un borrador bilingüe con el marcador federativo. Puede destacar un duelo anterior, una victoria por la mínima o una racha contrastada en la misma fase. Los puntos acumulados quedan fuera de las crónicas. Ante un 20–0 se reproduce el resultado oficial sin atribuir causas. Es un texto editable que refleja los datos del momento. La ficha vinculada sí se actualiza al cambiar el resultado oficial. Revisa el texto si se rectifica un marcador.
8. **Eliminar una noticia.** En el [listado de noticias](https://ointxe.pages.dev/#admin/noticias) pulsa la papelera o abre la noticia y pulsa **Eliminar**. Comprueba el titular antes de confirmar. Se eliminan la noticia y su borrador, incluida la versión publicada o programada. Para poder recuperarla más adelante, utiliza **Archivar**. Las dos noticias originales incluidas en la web solo admiten el archivo.
9. **Eliminar una foto.** En [Fotos](https://ointxe.pages.dev/#admin/fotos) elige **Sin usar**. Comprueba la vista previa y confirma **Eliminar**. Quitar una foto de una galería, sustituirla o borrar la noticia conserva el archivo hasta este paso. Las fotos en uso indican qué noticias las necesitan. Si modificas una noticia publicada, publica el cambio para liberar la versión anterior. Si está archivada, recupera su borrador para editarlo o elimina la noticia. Las fotos que vienen con el sitio quedan protegidas.


### Preparar el próximo campus

1. En [Noticias y portada](https://ointxe.pages.dev/#admin/noticias), busca el campus anterior y pulsa **Nueva edición**. Puedes consultar el texto anterior mientras redactas. El borrador recibe su propio identificador y parte sin formularios, fechas, fotos subidas ni traducciones antiguas. Guarda el borrador con un título.
2. Prepara ambos idiomas, la foto autorizada y el enlace de inscripción. En **Fechas y horarios** fija el inicio y la retirada. Elige la posición en portada si procede. Revisa la vista previa y pulsa **Programar**. **Editar** sirve para corregir una misma convocatoria.
3. [Campus](https://ointxe.pages.dev/#club/campus) destaca la convocatoria publicada más reciente. Si basta la noticia, el programa anterior se conserva plegado con su formulario inactivo. Si también cambian las tarifas, horarios, cartel o álbum, programa la ficha **Páginas del club → Campus** con el mismo título en los dos idiomas. Su historial permite recuperar la versión previa. La ficha admite una fecha de cierre de inscripciones propia.
4. Al llegar la retirada, la noticia se conserva en administración y deja de estar disponible al público. Para conservar una crónica pública, publica el resumen sin el formulario de inscripción. Los borradores y las noticias programadas quedan fuera de la web hasta su publicación.

### Acceso y almacenamiento

- La web es pública y el panel es privado. La variable opcional `CLUB_NEWS_EDITORS` admite correos separados por comas para personas de Comunicación. Esta opción no concede acceso a las actas ni invita a usuarios. La comprobación se realiza en el servidor.
- La función `club` en Neon guarda `draft` y `live` con control de revisión en `club_news`. Para instalar en otro entorno, aplica la sección correspondiente de `app/api/schema.sql` y despliega la función según las instrucciones de la API. `/edicion` requiere permiso de publicación y `/noticias` devuelve a los lectores únicamente las noticias vigentes. Los permisos temporales se limitan a una ruta y operación concretas. Las fechas se evalúan al leer los datos, sin tareas programadas adicionales.
- Con `OINTXE_MEDIA`, las fotos y los PDF nuevos se guardan en `media/v1/` dentro de R2. Neon conserva sección, tipo, tamaño, huella SHA-256 e identificador en `club_objects`. Se mantiene la lectura de `club_media` y `club_files`, que también sirven para instalaciones sin R2. Dirección, Comunicación y Deporte pueden subir imágenes y ver las de los borradores. Los visitantes reciben las fotos incluidas en noticias vigentes. La copia privada de Sites usa su propio almacén de imágenes con `"r2": "BUCKET"`.

### Fotografías y escudos

El catálogo inicial se sirve desde `app/public/img/home` en WebP. Las fotos de archivo del club pueden corresponder a otra jornada. Para cambiar la foto de una noticia usa el panel. Antes de difundir la web públicamente, confirma con el club los permisos de uso de las imágenes, especialmente las de cantera.

- [Smartlog Ointxe](https://es.linkedin.com/posts/ointxe-arrasate-saskibaloi-taldea_preparaci%C3%B3n-innovaci%C3%B3n-actitud-activity-7529072255243472896-yO0b) (portada y noticia), [Ondoan](https://es.linkedin.com/posts/ointxe-arrasate-saskibaloi-taldea_hay-derrotas-que-no-restan-ense%C3%B1an-fortalecen-activity-7518945346710859777-_eo-) y [Ointxapeldunak](https://es.linkedin.com/posts/ointxe-arrasate-saskibaloi-taldea_smartlog-group-ointxapeldunak-berriro-activity-7518559647386042369-IcSA), de las publicaciones de Ointxe.
- [Campus](https://ointxe.eus/wp-content/uploads/2026/11/ointxe-kanpusa-2025-01-tiroa.jpg), [cantera](https://ointxe.eus/wp-content/uploads/2026/09/ANG_9195f.jpg) y [escuela](https://ointxe.eus/wp-content/uploads/2026/09/ANG_1516f.jpg), del sitio del club. [Programa del campus](https://ointxe.eus/gabonetako-kanpusa/).
- [Escudo del Basket Almeda](https://imagenes.feb.es/Imagen.aspx?i=1008887&ti=1), de la FEB.

Los escudos de los rivales proceden de las fichas y calendarios de Gisaski, Basketbasko y FEB. La web consulta la propia fase, el resto de la temporada cuando hay una coincidencia inequívoca y el catálogo de nombres comprobados. Se omiten escudos genéricos del organizador. Si falta la copia de Pages, se intenta la imagen original antes de mostrar las iniciales. Los originales verificados tienen URL y huella en `app/portal/escudos.json`. Al preparar la publicación, `app/portal/club-media.mjs` verifica cada copia en `archivo/escudos/`.

Para identificar nuevas ausencias, ejecuta `node app/scripts/check-crests.mjs` con una o varias agendas públicas guardadas como archivos JSON. Por defecto lee la agenda incluida. Una ausencia no bloquea la importación deportiva. Añade solo equivalencias verificadas a `app/crests.mjs`. La revisión del 29 de diciembre cubre 347 de 347 partidos contra otros clubes en 2026/27 y 513 de 516 en 2025/26. Los dos derbis de la campaña actual usan el escudo local en ambos lados.

### Cabeceras de las secciones

Las fotografías de archivo proceden de publicaciones oficiales de Ointxe en LinkedIn y se sirven desde `app/public/img/headers`. El encuadre se adapta al ancho de pantalla con CSS. La agenda y los carteles mantienen sus propias imágenes.

| Sección | Fotografía y publicación de origen |
| --- | --- |
| Resultados | [Abrazo tras el partido de Smartlog Ointxe](https://es.linkedin.com/posts/ointxe-arrasate-saskibaloi-taldea_preparaci%C3%B3n-innovaci%C3%B3n-actitud-activity-7529072255243472896-yO0b) |
| Equipos | [Foto de familia del club](https://es.linkedin.com/posts/ointxe-arrasate-saskibaloi-taldea_elkartasuna-ahalegina-pasioa-activity-7318529132672221185-5eqz) |
| Clasificaciones | [Celebración con el trofeo](https://es.linkedin.com/posts/ointxe-arrasate-saskibaloi-taldea_apoyomoral-compromiso-colaboraci%C3%B3n-activity-7341386400207925248-Ur0B) |
| Estadísticas | [Contraataque de Ondoan Ointxe](https://es.linkedin.com/posts/ointxe-arrasate-saskibaloi-taldea_hay-derrotas-que-no-restan-ense%C3%B1an-fortalecen-activity-7518945346710859777-_eo-) |

Para sustituir una foto, actualiza el archivo WebP y su referencia en `app/public/club.css` y `app/public/sw.js`. Incrementa la versión de caché. El logotipo de la barra superior muestra solo el balón mediante un recorte CSS del escudo, que se conserva completo en las fichas.

## Carteles de jornada

Con una cuenta autorizada, en **Agenda** y **Resultados**, pulsa **Crear cartel** (icono de imágenes en móvil). En la ficha de cada partido hay un acceso al cartel individual. La ruta directa es `/#carteles`. La interfaz conserva su idioma y cada cartel se puede generar en euskera o castellano.

1. Elige la semana, los partidos en casa o fuera, el equipo o un encuentro concreto. Si hay parón, la agenda propone la próxima semana con partidos y los resultados muestran la última con marcadores.
2. Selecciona publicación de 1080 × 1350 o historia de 1080 × 1920. La vista previa muestra el recorte real. Puedes cambiar la foto, elegir una propia o prescindir de la imagen y ocultar la franja de patrocinio.
3. Descarga el PNG visible o el carrusel numerado en ZIP con el texto de la jornada. **Copiar texto** incluye todos los partidos de la selección. Los carteles se exportan en el dispositivo y la publicación en redes queda en manos del club.

Las imágenes contienen hasta seis partidos, en orden local y visitante. La agenda distingue aplazamientos, suspensiones y horarios pendientes. Los resultados usan el marcador federativo aunque el acta difiera. La fuente es la misma copia colectiva que usa la agenda. Comprueba la fecha de actualización antes de publicar y vuelve a generar los archivos si cambia un horario.

`app/posters.mjs` selecciona los partidos y prepara el texto, `app/poster-art.mjs` dibuja el cartel y `app/poster-studio.mjs` gestiona la vista previa y la descarga. Las fotos propias permanecen en memoria mientras se edita. Usa imágenes autorizadas por el club. Para renovar los logotipos, edita y publica [Patrocinadores](https://ointxe.pages.dev/#admin/pagina/partners). Abre de nuevo el cartel para incorporar los cambios.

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
| Worker de la aplicación | Cloudflare Pages y Sites | Entrega la copia de partida, solicita actualizaciones y controla el acceso a la zona privada |
| API del club | Neon Functions, Node 24, Frankfurt | Lee la agenda, recibe actualizaciones del flujo autorizado y valida la edición de actas |
| Base de datos | PostgreSQL 17 en Neon, base `ointxe` | El esquema privado `sport` contiene las veintiuna tablas deportivas. Los datos editoriales y las sesiones siguen separados de las actas |
| Archivos del panel y copias cifradas | Cloudflare R2, jurisdicción UE | Contenedor privado `ointxe-media`. La entrega de fotos y PDF se autoriza en cada solicitud |
| Importadores | Python 3.12 y Django 5.2 | Leen páginas federativas, validan los datos y generan la copia colectiva. El lector de actas se ejecuta en un entorno privado |
| Actualización | GitHub Actions | Regenera la agenda con una base efímera y envía el JSON colectivo con una credencial OIDC de corta duración |

La web del piloto está limitada a su propietario. El área privada exige además identidad verificada y autorización del servidor. Los datos individuales no se incluyen en el repositorio, el manifiesto, el almacenamiento local ni la caché sin conexión. El servidor de desarrollo no acepta cabeceras de identidad proporcionadas por el cliente.

## Fuentes y competiciones

- [Gisaski](https://www.gisaski.eus/es/competicion/jornada-actual/) aporta el calendario territorial, las escuelas y las competiciones vascas que reproduce. El lector reconoce cambios de fecha vinculados a una jornada.
- [FEB](https://baloncestoenvivo.feb.es/equipo/1008896) aporta el calendario, las fichas y la clasificación de Liga Femenina 2, grupo B. El balance acumulado de Smartlog también cuenta la Euskal Kopa. La tabla de LF2 se limita a su liga. En **Estadísticas → Comparar LF2** se puede seleccionar un rival del grupo B y comparar las medias por partido, los aciertos y los porcentajes de tiro. La tabla compara datos publicados con el mismo número de partidos y puntos que la clasificación de cada equipo.
- [Basketbasko](https://basketbasko.com/es/competicion-esf/) permite contrastar los encuentros vascos de Gisaski. Se usan el grupo, la temporada, el identificador de Ointxe, los dos nombres, la fecha, la localía y el marcador. Para consultar el acta se exige que el servicio habilite su visibilidad pública. La agenda conserva un único partido. El seguimiento del calendario y de las bases de competición continúa en [#4](https://github.com/bmadina-birt/ointxe/issues/4).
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

## Actas del piloto local de Django

Una cuenta con permiso puede importar un PDF desde la ficha de un partido finalizado de Django. El lector comprueba equipos, fecha, tanteo y parciales. Guarda puntos, libres anotados, canastas de dos y triples, faltas, participación y titularidad cuando el acta permite leerlos. Las actas escaneadas o manuscritas se pueden transcribir desde Gestión. Las fichas importadas quedan pendientes de revisión.

```bash
python manage.py importar_acta NUMERO_DE_PARTIDO /ruta/al/acta.pdf
python manage.py sincronizar_actas
```

El segundo comando revisa los partidos del piloto con enlace a acta. Estos enlaces se recuperan al sincronizar con Gisaski. Si hay una discrepancia de fecha, comprueba que el acta corresponde al partido antes de usar `--aceptar-fecha-distinta`. Volver a importar el mismo documento conserva la ficha.

La agenda estática publica datos colectivos de partidos, equipos y competiciones. Los documentos originales, sus enlaces, licencias, firmas y estadísticas de cantera se gestionan en el entorno privado. El PDF se usa durante la importación. Las fichas individuales de la FEB se incluyen en el panel privado.


## Actas y estadísticas en la web privada

En **Estadísticas → Jugadores y actas** o en la pestaña **Actas** de un equipo, elige una plantilla con resultados. La ampliación [#21](https://github.com/bmadina-birt/ointxe/issues/21) cubre los 22 equipos con marcador del 21 de diciembre de 2026. Las siete escuelas sin tanteo siguen en la agenda. El grupo y la categoría distinguen equipos con nombres similares. Cada opción indica cuántas actas se han guardado sobre el total de partidos con resultado. El botón de recarga vuelve a consultar Neon. Se mantienen los 10 PDF y las 4 transcripciones de Cadete Oro.

- La tabla y el perfil individual se calculan solo con las fichas del equipo elegido. La cobertura indica cuántos partidos se han incluido. Las lecturas válidas se incluyen sin intervención. La marca de cotejo manual es opcional e independiente de la inclusión. Un partido pendiente no añade un cero a una media.
- Los filtros separan PDF y FEB, Basketbasko, papel, imágenes sin tanteo legible e incidencias. Abre un partido para contrastar el original, introducir o cambiar los datos de Ointxe y marcar la revisión. Si otra persona ha modificado la ficha, recarga antes de editar.
- Una discrepancia de equipo, fecha, parciales o resultado exige comprobación. La clasificación siempre usa el resultado oficial. Una rectificación posterior de una ficha protegida se indica como incidencia y queda fuera de los acumulados hasta resolverla. Si el acta y el tanteo oficial difieren, no fuerces anotaciones para cuadrarlos. Los tanteos de acta contrastados en `app/scoreboard.mjs` se usan para la anotación individual. Por ejemplo, el 28 de noviembre el 74–74 de la liga y el 84–90 del acta tras la prórroga se muestran por separado.
- En Gisaski se leen actas digitales de Sénior, Júnior, Cadete e Infantil de cuatro periodos y de Mini de seis periodos. Cada derbi tiene una sola cita y una ficha independiente para cada equipo. En Infantil Txiki contra Bergara se conserva el 20–0 oficial y se comprueba la suma individual con el 34–41 del acta.
- **Estadísticas FEB** muestra los encuentros de Liga Femenina 2, sin mezclar la Euskal Kopa. Se puede ordenar por columna y abrir la ficha de cada jugadora. En una tabla ancha, los botones Resumen, Tiro, Rebotes y Más desplazan las columnas manteniendo a la vista el nombre o la fecha. Los minutos se promedian entre los partidos jugados. Cada porcentaje se calcula sobre el total de intentos. Un guion indica que falta información o que no hubo intentos. Al revisar la ficha, se conservan los datos avanzados de las filas que no cambian.
- Las lecturas de Basketbasko y los tanteos de papel con suma válida entran en la tabla y en los perfiles automáticamente. Un nombre pendiente, representado con # y el dorsal, aparece en **Anotación por dorsal** con el partido y los aciertos. La aplicación no agrupa esos dorsales entre jornadas ni los trata como jugadores.
- Para corregir una ficha, usa **Elegir de otras actas del equipo** para añadir nombre y dorsal a partir de otra jornada. Comprueba los dos datos. Elegir el nombre de una fila con # conserva sus puntos y tiros. El contador de puntos contrasta el total del equipo con el tanteo del acta.

La agregación utiliza el nombre normalizado, con independencia del dorsal. En **Unificar nombres** se comparan variantes de la misma plantilla y temporada, con sus dorsales y fechas. Elige la grafía visible y confirma o deshaz la unión. Las sugerencias nunca se aplican solas. Si las dos grafías figuran en la misma acta, se impide la unión. Si coinciden más adelante, el grupo se pausa. Se conservan las actas originales y las estadísticas de tiro. Las equivalencias se guardan en `sport.player_links` y se versionan por plantilla mediante `sport.identity_versions`. Los tiros son aciertos. La aplicación no deduce minutos, porcentajes de tiro, asistencias o rebotes de las actas de cantera.

## Operación

1. La API requiere el [modelo deportivo relacional](app/api/sport/README.md). La función `club` recibe `DATABASE_URL` del proveedor y su propia clave de servicio `CLUB_API_KEY` como secreto. El código de la función está en `app/api/index.mjs`. Se empaqueta con `npx esbuild api/index.mjs --bundle --platform=node --format=esm --minify --target=node24 --outfile=dist/api/index.mjs` desde `app` y se despliega ese módulo como `index.mjs` en la raíz del ZIP. La ruta `GET /health` comprueba la lectura de la temporada. La conexión de PostgreSQL permanece en Neon.
2. En Cloudflare sigue las instrucciones de **Cloudflare Pages y Neon**. Las fichas de LF2 se consultan en el mismo panel privado que las de cantera. Comprueba que `GET /lf2` devuelve 404 en ambas funciones y que `GET /actas` sin sesión devuelve 403. Conserva los secretos de la función `club` al actualizar su código. La copia privada de Sites utiliza `dist/server/index.js`, la identidad de la plataforma y los secretos `CLUB_API_KEY`, `CLUB_TRANSFER_KEY` y `CLUB_EDITOR_EMAIL`.
3. [Renovar calendario y clasificaciones](https://github.com/bmadina-birt/ointxe/actions/workflows/agenda.yml) está programado los sábados y domingos a las 21:37, y los lunes, miércoles y viernes a las 18:17 (hora de Madrid). Puede lanzarse manualmente en main. La publicación valida la firma de GitHub, la audiencia, el repositorio, la rama y la ruta del flujo. Una respuesta incompleta o más antigua conserva la edición anterior en Neon. El trabajo de agenda solo exporta datos colectivos. Las concentraciones de escuelas retiradas después de suspenderse quedan como histórico y fuera de las incidencias de resultados.
4. El navegador presenta los datos empaquetados y busca en segundo plano una versión más reciente. Solo guarda la copia colectiva y preferencias. La actualización de datos es independiente de los despliegues de código. La gestión Django local y el editor web tienen almacenes distintos. Las revisiones web se guardan en Neon. La gestión de las actas requiere la cuenta editora.

### Estado de los datos

En **Administración → Actividad → Datos deportivos**, Dirección ve cuántas fichas hay por partido y equipo con resultado, cuántas faltan, las fechas de la agenda y de la revisión de actas y la última copia de R2. Al desplegar la revisión se ven los fallos de acceso por federación y los reintentos recuperados. Una consulta sin respuesta puede corresponder a una ficha que ya conservamos. Un derbi admite dos fichas.

### Modelo deportivo relacional

El esquema privado `sport` de la base `ointxe` contiene veintiuna tablas conectadas por claves foráneas. El [diagrama y la guía de migración](app/api/sport/README.md) explican las relaciones, las consultas históricas y la recuperación. El JSON deportivo se genera para la aplicación a partir de las tablas. El esquema `sport_v1` conserva la copia anterior al corte.

En el editor SQL de Neon se puede consultar el resumen de cada temporada y los marcadores que difieren del acta.

```sql
SELECT * FROM sport.season_overview WHERE club_id = 'ointxe';
SELECT * FROM sport.report_scores WHERE club_id = 'ointxe' AND different;
```

Para el historial individual, `sport.appearances` conserva cada línea y su identidad resuelta, `sport.player_seasons` agrupa por plantilla y `sport.player_careers` calcula la trayectoria. El equipo y la temporada delimitan la identidad provisional. Solo se reúnen trayectorias de distintas plantillas tras una confirmación expresa. Los dorsales sin nombre quedan sin asignar.

### Copias y recuperación

El trabajo de actas solicita una copia al terminar, incluso si hay fuentes sin respuesta. La identidad temporal de GitHub usa la audiencia `ointxe-backup` y solo vale para el flujo autorizado de `main`. La función `club` obtiene una lectura consistente, comprime, cifra con AES-256-GCM y comprueba el descifrado en memoria. El Worker escribe la copia con SHA-256 en `recovery/v1/club-NN.bin` y solo devuelve una confirmación al flujo. Los 28 destinos se eligen según el día UTC módulo 28. Varias ejecuciones el mismo día reemplazan la copia de ese día. Un fallo de comprobación se señala en Actions. El panel muestra la fecha del último fichero disponible.

La versión 2 incluye las veintiuna tablas deportivas del club, los identificadores de las plantillas y de jugadores, las noticias, las versiones, los permisos y las referencias a los archivos. También se incluyen los binarios antiguos de Neon. Las fotos y los PDF nuevos se conservan por separado en `media/v1/`. Hay que conservar esos objetos junto a las copias. Las imágenes estáticas de la web forman parte del despliegue. Quedan fuera las sesiones, los códigos, las credenciales de autenticación y la clave de recuperación.

1. **Guardar la clave fuera de Neon.** Como propietario, abre el editor SQL privado de la base `ointxe` y ejecuta `SELECT encode(material,'hex') FROM continuity.recovery WHERE id = 1`. Guarda el resultado en el gestor de contraseñas del club, en una entrada de acceso restringido. No lo compartas por chat, correo, Git, incidencias ni registros. Si se pierde la base y no queda la clave, las copias cifradas serán irrecuperables.
2. Desde la cuenta autorizada de Cloudflare, descarga una copia de `recovery/v1/` a un equipo de confianza. Inyecta la clave desde el gestor como `OINTXE_RECOVERY_KEY` en el entorno del proceso. Desde `app`, con las dependencias instaladas, ejecuta `node scripts/restore.mjs --check /ruta/copia.bin`. Solo imprime fecha y recuentos.
3. Para ensayar la recuperación, prepara una base local vacía `ointxe_restore` siguiendo la [guía de recuperación](app/api/sport/README.md#instalación-y-paso-desde-v1). Las copias v1 se cargan antes de la migración deportiva y las v2 después de aplicarla sobre una base vacía. Configura `OINTXE_RESTORE_URL` solo para esa base local y ejecuta `node scripts/restore.mjs --restore-empty /ruta/copia.bin`. La carga es transaccional y rechaza tablas de destino con datos. Revisa recuentos, referencias de archivos y permisos antes de cualquier puesta en servicio. El nuevo esquema genera su propia clave para futuras copias. Conserva la antigua mientras queden copias que dependan de ella. Retira ambas variables del entorno al terminar.

### Frecuencia y correcciones

La importación colectiva se ejecuta en GitHub Actions con el ejecutor estándar de Linux del repositorio público, sin contratar servicios adicionales. Se hacen cinco revisiones programadas a la semana. La hora indica el inicio previsto, que puede retrasarse. El viernes se revisan pistas y horarios, el sábado y el domingo los resultados y el lunes y miércoles las correcciones y nuevas fases. En cada pasada se comprueba la temporada completa. Las ejecuciones manuales y los cambios de los importadores pueden iniciar revisiones adicionales.

El navegador comprueba si hay novedades al abrir o volver a la app. Reutiliza una consulta correcta durante 30 minutos y no consulta periódicamente mientras está abierta. El Worker puede reutilizar la agenda colectiva durante 10 minutos en el centro de datos. El botón del pie comprueba la última copia de Neon omitiendo ambas esperas. Si se pulsa varias veces en 30 segundos, Pages reutiliza la comprobación del mismo centro de datos. No inicia una nueva descarga federativa. El perfil y las actas quedan fuera de ambas cachés.

La clasificación y el balance usan el resultado publicado por la federación. Si el tanteo final de un acta contrastada es distinto, la ficha muestra también ese tanteo. Las revisiones colectivas se añaden a `app/scoreboard.mjs` por identificador, equipos, fecha y fase. Si ambos marcadores vuelven a coincidir, la indicación desaparece. Nunca se deducen sanciones de un 20–0 ni se publican observaciones arbitrales, enlaces a actas o datos personales de cantera. Los partidos de competición ya pasados sin resultado y las suspensiones se agrupan en Resultados. Las jornadas de escuelas sin tanteo siguen en la agenda.

### Importación incremental

El trabajo `actas` de `.github/workflows/agenda.yml` usa las mismas cinco ejecuciones. Tras la publicación, toma el calendario validado en Neon. Si se rechaza una actualización, conserva la última agenda válida. Para comprobarla bajo demanda, ejecuta el flujo en main. Si solo falla el lector, reintenta los trabajos fallidos en GitHub Actions.

El código del lector es público. El trabajo se ejecuta en una máquina Linux efímera independiente, sin cachés ni artefactos de actas. Usa una identidad temporal OIDC con audiencia `ointxe-sheets` para pedir el plan y enviar lotes de hasta ocho fichas. El plan solo incluye datos colectivos y validadores técnicos. La salida se limita a recuentos. No se incluyen credenciales permanentes, actas, nombres ni URLs de documentos en Git o los registros.

El proceso consulta los enlaces de cada grupo y descarga en memoria PDF e imágenes de hasta 8 MB del servidor federativo permitido. Los documentos recientes se revalidan tras 16 horas y los de más de diez días tras siete días, o antes si cambian el enlace, el contexto del partido o la versión del lector. Cuando Gisaski confirma un partido sin enlace o un documento con huella que el lector no puede validar, la comprobación dura como máximo 16 horas, incluso en partidos antiguos. Los fallos de conexión siguen pendientes de reintento. Se aprovechan los validadores HTTP y la huella del contenido. El lector de imágenes de Gisaski se actualiza con `HAND_VERSION`. El lector admite hojas de tamaño A4 y Carta y plantillas de hasta 14 integrantes. Si las marcas de titularidad son incompletas, todo el quinteto figura como desconocido en el borrador. Los nombres alternativos de rivales se limitan al encuentro verificado. En la misma ejecución hay una segunda pasada para fallos transitorios tras una pausa de 65 segundos, si queda tiempo, empezando por los partidos más recientes. Al modificar la interpretación de la plantilla, incrementa `VERSION` en `agenda/sync_club.py` para volver a procesar los PDF. El lector territorial v3 reutiliza las lecturas compatibles. Ante una respuesta incompleta de un grupo se reintenta hasta dos veces conservando las filas obtenidas. Un fallo de transporte conserva la última comprobación válida y se señala en el resumen del trabajo. Se evita abrir grupos completos con las fichas vigentes. Un resultado nuevo o el cambio de fecha, participantes, fase o tanteo invalida la comprobación anterior. Se revisan FEB y Basketbasko antes de las actas territoriales. Cuatro errores consecutivos de conexión o de servidor pausan las solicitudes a ese servidor hasta la segunda pasada o la ejecución siguiente. Un 401, 403 o 429 detiene las peticiones a ese servidor y excluye a la federación del segundo intento. El resto de fuentes se sigue procesando.

El lector FEB comprueba cabeceras, equipos, fecha, parciales, tiros y totales de la ficha. Para los grupos vascos configurados en `agenda/importers/basque.py`, el lector v4 intenta reconocer el impreso digital JPG de 2480 × 3509. El trabajo instala OpenCV, NumPy, Liberation Sans y Tesseract con el modelo inglés. Solo se envían a Tesseract local los recortes de nombres del equipo del club. Los dorsales y el tanteo se comprueban con la cuadrícula del impreso. Las URL temporales y las imágenes se descartan. Si no se reconoce la plantilla o no cuadra la suma, la ficha queda para revisión manual. Las nuevas fases con identificador de grupo distinto requieren actualizar la correspondencia con Basketbasko.

Neon valida los datos, guarda solo las líneas de Ointxe y protege las transcripciones, los registros del piloto y las ediciones manuales. Un cambio solo reemplaza una lectura automática sin editar ni cotejar. Antes del primer despliegue aplica `app/api/schema.sql`, publica la función y verifica el trabajo con los recuentos de la zona privada.

### Actas en papel

El lector v6 de Gisaski sigue la inclinación de las columnas, busca el sombreado de los minutos y separa el tanteo del lado de Ointxe en pares de casillas. Admite fotos horizontales y la primera página de un PDF escaneado. La red local de 242 kB analiza cada lote de casillas en CPU con OpenCV. Prueba las dos ordenaciones de dorsal y tanteo y trata los guiones y los tiros libres agrupados. Los acumulados de tres dígitos, los ceros iniciales y los cambios de plantilla requieren especial atención.

El flujo habitual procesa originales en memoria. Guarda la guía numérica en Neon y reutiliza la lectura si coinciden documento, contexto y versión. No envía las imágenes a un servicio de IA. La comprobación de la huella SHA-256 del modelo forma parte de las pruebas del lector.

- **Borrador interno**. `guide.draft` contiene bloque, altura, dorsal y acumulado candidatos y dos intensidades de la red, entre 0 y 1000. Un hueco puede tener valor `null`. Las intensidades sirven para ordenar el cotejo y carecen de calibración probabilística. El servidor elimina el borrador de la respuesta al navegador. La v6 ignora cualquier `marks` recibido, aunque la suma cuadre.
- **Ficha parcial**. Una transcripción contrastada conserva su secuencia en `pencil`. `reviewed_lines` exige incrementos de 1 a 3, total exacto, concordancia con los cierres disponibles y dorsales de esa jornada. La identidad exige evidencia independiente. Una fila `#7` solo aporta datos de ese partido y se excluye de las trayectorias personales. Las fichas existentes y las correcciones manuales tienen prioridad.
- **Visor**. En **Jugadores y actas** se distingue **En papel** de **Sin tanteo leído**. El visor amplía las columnas de fotos compatibles directamente desde la federación al solicitarlo. La edición permite introducir parejas como `7/2 4/5`. **Pasar a la tabla** calcula los aciertos. La secuencia de edición es temporal y se guarda únicamente la ficha al pulsar **Guardar**.

#### Cotejo de un archivo histórico

En una carpeta privada fuera del repositorio, `originales/` contiene ficheros locales nombrados por su SHA-256 hexadecimal, sin extensión. La entrada estándar es una lista JSON de objetos con `hash`, `side` (`home` o `away`), `score` (dos enteros en orden local y visitante, usando el tanteo del acta) y la marca del partido `stamp` cuando exista. El comando solo imprime recuentos. La caché incluye también lado, tanteo, versión del lector y del modelo. Los originales corruptos se contabilizan aparte.

```sh
python -m agenda.hand_batch /ruta/privada/originales /ruta/privada/cache < /ruta/privada/lote.json
python -m agenda.hand_batch /ruta/privada/originales /ruta/privada/cache --laminas doubts --limite 8 < /ruta/privada/lote.json
```

El límite prioriza las secuencias que llegan al total y tienen más lecturas claras. La primera generación de láminas abre solo los originales seleccionados si ya hay caché. `doubts` recorta las dudas detectadas, `all` incluye también filas que el lector pudo omitir. Hay que contrastar la secuencia completa con el acta antes de incorporarla. Los recortes pueden incluir texto contiguo si se desplaza la cuadrícula. Mantén todo el directorio en privado y elimina los temporales al acabar. Las láminas son opcionales y no se generan en GitHub Actions.

**Prueba del 27 de diciembre de 2026**. Sobre 38 secuencias usadas para ajustar la lectura, se propusieron 715 parejas de las que 501 coincidieron en dorsal y tanteo con las 1.015 anotaciones de referencia. De las 130 con ambas intensidades de al menos 980, coincidieron 120. Solo una secuencia coincidió de principio a fin. En otras 20 actas con totales por dorsal, ninguna quedó íntegramente reconstruida de forma automática. Por eso las propuestas no modifican las medias. Con los 103 originales del archivo disponibles localmente, la primera pasada produjo 102 borradores en 20,2 s y la segunda reutilizó los 103 resultados en 0,5 s. Son tiempos de esta prueba, sin red.

**Modelo**. Para reproducir el entrenamiento local, descarga únicamente [las imágenes de entrenamiento MNIST](https://ossci-datasets.s3.amazonaws.com/mnist/train-images-idx3-ubyte.gz), [sus etiquetas](https://ossci-datasets.s3.amazonaws.com/mnist/train-labels-idx1-ubyte.gz) y [digits.png de OpenCV 4.12](https://github.com/opencv/opencv/blob/4.12.0/samples/data/digits.png). `tools/train_digits.py` valida sus huellas, genera cuadrículas y trazos sintéticos y exporta `digits.onnx` al directorio de trabajo. Se usaron PyTorch 2.8, ONNX 1.17 y OpenCV 4.12. Las actas del club se usan exclusivamente para evaluación y cotejo. El entrenamiento es independiente del flujo del club. Tras reentrenar, vuelve a medir, actualiza la huella en `digits.py` e incrementa `HAND_VERSION` si se sustituye el modelo.

#### Identificación de dorsales en papel

El proceso privado de cotejo empieza después de reconstruir el tanteo. `agenda.lineup_batch` reconoce la cuadrícula de tres tipos de impreso y separa el dorsal de la casilla de nombre del lado del club. Compara dos lecturas del número. Solo ejecuta el reconocimiento de nombres en las filas aprovechables. No necesita un servicio de IA, conexión de red durante el reconocimiento ni cambios en el Worker.

Para proponer un UUID deben coincidir la escritura de esa fila y el historial digital del equipo en esa temporada. Se comparan variantes de los apellidos y la inicial, agrupadas por identidad. Dos versiones de la casilla deben superar los mínimos de similitud (60 y 50 sobre 100), con 7 puntos de margen frente al siguiente UUID. Son umbrales de selección, no probabilidades. El dorsal debe aparecer en al menos otros dos partidos digitales distintos sin otro titular. Se excluyen el propio encuentro, las actas de papel, las incidencias, los alias pausados, los empates, las colisiones y los dorsales 0 y 00. Se descartan los UUID ya ocupados en el encuentro. Las identidades ya asignadas en el acta de destino se mantienen fuera del cálculo y se utilizan para el control posterior.

1. Prepara un entorno privado con los requisitos del proyecto, NumPy 2.2, OpenCV headless 4.12.0.88 y `onnxruntime==1.22.1`. Guarda [rec.onnx](https://huggingface.co/monkt/paddleocr-onnx/resolve/7b02d0a30a07ba2b92ad1ff5a8941ae2c633de65/languages/latin/rec.onnx) y [dict.txt](https://huggingface.co/monkt/paddleocr-onnx/resolve/7b02d0a30a07ba2b92ad1ff5a8941ae2c633de65/languages/latin/dict.txt) del reconocedor latino en `modelo/`. El lector comprueba ambas huellas antes de usarlos. Los pesos externos se mantienen fuera del repositorio.
2. Usa la carpeta de originales del cotejo histórico. Con la conexión privada de PostgreSQL ya configurada y una ruta protegida fuera de Git, genera el manifiesto y ejecuta el cotejo. El manifiesto contiene datos personales. La salida de consola solo incluye recuentos.

```sh
umask 077
priv=/ruta/privada
psql -XAt -v ON_ERROR_STOP=1 -f tools/lineup_export.sql > "$priv/plantillas.json"
python -m agenda.lineup_batch "$priv/originales" "$priv/propuestas" "$priv/modelo" < "$priv/plantillas.json"
```

3. La consulta limita el lote a fichas parciales con filas pendientes. Cada objeto contiene `game` y `references`. Para cotejar un dorsal difícil, añade a ese objeto `"checked": ["4", null, "12"]` con los números por fila física desde la primera, incluidos los huecos. En ese modo solo se consideran las filas indicadas. Nunca se rellena la lista a partir del histórico. La caché privada separa las dos modalidades e incluye la revisión, el original, los modelos y las referencias. Conserva propuestas con UUID, fila, número y evidencia numérica. Descarta los recortes y las transcripciones al terminar cada acta. Un error de control o de procesamiento da un código de salida distinto de cero.
4. Contrasta las propuestas con el original antes de aceptarlas. Los cambios de dorsal y las abreviaturas dudosas requieren cotejo adicional. Una coincidencia de dorsal aislada nunca se convierte en asignación. Para decisiones ya confirmadas, `tools/confirm_lineups.sql` recibe desde la entrada estándar un CSV privado con cabecera `season,team_id,game_id,revision,hash,jersey,line,points,person,digest`. `line` es la línea de `sport.player_game_stats` y puede diferir de la fila física. `person` es el UUID existente y `digest` es el SHA-256 hexadecimal de la clave principal `name_key` en UTF-8. La transacción comprueba original, revisión, fila, plantilla y conflictos antes de completar exclusivamente identidades pendientes. Incrementa la revisión una vez por ficha y protege la edición sin marcar el acta como verificada. Si falta una coincidencia, se cancela todo el lote. Elimina los temporales al terminar.

**Medición inicial del 27 de diciembre de 2026**. Se incluyeron las 62 fichas de papel de ambas temporadas para medir el lector, también las ya identificadas. Sobre 365 filas conocidas, ocultando la solución de cada partido, hubo 41 propuestas correctas desde la imagen y 119 con los dorsales cotejados, sin discrepancias entre las propuestas y la referencia. Son dos mediciones del mismo archivo de ajuste. Las demás filas quedaron sin propuesta. El primer recorrido automático tardó 63 s en CPU y la repetición con caché 1 s. De las 108 filas pendientes se confirmaron 40 mediante 12 propuestas directas, 10 adicionales con dorsal cotejado y 18 comprobaciones adicionales del original. Se atribuyeron 241 puntos que ya figuraban en los tanteos. La cobertura de partidos sigue siendo la misma.

#### Incorporación de actas de papel de 2025/26

Para revisar la hoja entera con menos recortes, utiliza `--laminas compact`. La lámina de 218 × 900 píxeles muestra las tres columnas de tanteo del lado elegido y la columna de dorsales con margen para la última fila. Un signo de interrogación indica que falta localizar la plantilla. La tercera columna se prolonga desde la cuadrícula de las dos primeras. Ante un desplazamiento, comprueba el original. El modo compacto funciona incluso si el lector localiza la cuadrícula pero no propone ninguna canasta.

```sh
umask 077
priv=/ruta/privada
python -m agenda.hand_batch "$priv/originales" "$priv/cache" --laminas compact < "$priv/lote.json"
```

Si el tanteo continúa, usa `--laminas extended` en el subconjunto afectado. Incluye hasta cinco columnas y los dorsales en 334 × 900 píxeles. La proyección de las columnas más alejadas puede desviarse en fotos oblicuas. Se guarda una lámina distinta por modo para no repetir el trabajo.

El manifiesto de importación es una lista JSON privada de fichas cotejadas. Cada ficha incluye los siguientes campos.

| Campo | Contenido |
| --- | --- |
| `game` | `id`, `team`, `season` (`2025/26`), `hash`, `side` y `score` según el calendario oficial. |
| `marks` | Pares de dorsal en texto y acumulado entero, en el orden de anotación. |
| `checkpoints` | Acumulados de cierre legibles, en orden. Admite una lista vacía. |
| `roster` | Pares de dorsal leído en la plantilla del partido y UUID corroborado o `null`. Conserva `0` y `00` como dorsales distintos. |
| `reviewed` | `true` una vez contrastada la transcripción. La ficha sigue siendo parcial. |
| `reversedScore` | Solo si la cabecera confirma que A y B están intercambiados respecto al calendario. Incluye los dos tanteos en el orden del papel para recalcular los recortes y el lado de la plantilla. |
| `columns` | Opcional para fotos con el tanteo desplazado o con distinto orden de A y B entre bloques. Indica el inicio de las dos primeras tiras en la cuadrícula detectada. Los pares de posiciones posibles por bloque son 0 y 3, 5 y 8, 10 y 13. Por ejemplo, `[0,8]` selecciona la izquierda del primero y la derecha del segundo. Solo corrige el recorte del visor. Es incompatible con `reversedScore`. |

Genera un fichero nuevo a partir de los originales y del manifiesto. Ensaya primero en una copia de Neon, con los UUID de esa base. Repite la preparación con los UUID de destino antes de importar en producción. La conexión de PostgreSQL se configura fuera del repositorio.

```sh
python -m agenda.paper_batch "$priv/originales" "$priv/listo.json" < "$priv/cotejadas.json" &&
  psql -X -f tools/import_paper.sql < "$priv/listo.json"
```

La importación conserva la secuencia en `pencil`. PostgreSQL bloquea los partidos seleccionados y vuelve a comprobar huellas, marcador, lado, incrementos, cierres y plantilla. Obtiene las grafías de fichas digitales del equipo y comprueba los UUID resultantes. Ante una discrepancia o una ficha ya existente se cancela todo el lote. Se mantienen los resultados oficiales y se omiten los ceros sin evidencia de participación. Los puntos sin identidad quedan en la ficha del partido. Elimina las imágenes, los manifiestos y la caché privada al terminar.

**Cotejo del 27 de diciembre de 2026**. Las 95 imágenes pendientes dieron 95 láminas en 26,45 s con los originales locales. La repetición con caché tardó 0,01 s. Estos tiempos solo cubren el lector numérico y la generación de láminas. Se incorporaron 45 actas parciales de 13 equipos con 1.261 anotaciones y 2.279 puntos. De ellos, 1.682 se atribuyeron a 97 perfiles existentes y 597 se conservaron por dorsal. En las 45 transcripciones seleccionadas, con el lado del acta corregido cuando procedía, el borrador acertó 630 de las 917 parejas de dorsal y tanteo que propuso. Ninguna secuencia coincidió de principio a fin. Esta muestra sirve para mejorar el lector y no mide la precisión sobre las hojas pendientes.

**Cotejo del 28 de diciembre de 2026**. De las 48 fotos y los dos escaneos pendientes se incorporaron 16 fotos y los dos escaneos. Las 18 fichas parciales de 11 equipos suman 629 anotaciones y 1.170 puntos. Tras contrastar las plantillas, 141 de 148 filas aportan 1.138 puntos a 87 perfiles existentes. Las siete filas restantes conservan 32 puntos por dorsal. Las 32 fotos pendientes incluyen dorsales ausentes de la plantilla del día, cifras ambiguas y saltos del tanteo. Para revisar una de estas hojas hay que resolver la discrepancia antes de cargarla. La cobertura incluye fichas parciales y no mide la precisión de las medias individuales.

### Conexión de las actas

El Worker comprueba la identidad antes de leer o modificar las actas. Si la conexión con Neon falla, el navegador puede completar la operación directamente. Para ello, la función `club` y el Worker comparten un segundo secreto aleatorio independiente, `CLUB_TRANSFER_KEY`, de al menos 32 bytes. Hay que configurarlo en los dos servicios como secreto de ejecución. La clave permanece en los servidores.

El permiso de respaldo dura 45 segundos, viaja en una cabecera y cubre origen, ruta, método y contenido exacto. Los cambios también requieren la revisión vigente del acta. La aplicación no entrega este permiso ante un 401 o 403. Si se cambia de dominio, hay que actualizar `clubOrigin` en `app/bridge.mjs` y volver a desplegar ambos servicios. Las actas se sirven con `private, no-store` o `no-store` y no se añaden a la caché sin conexión.

### Idiomas y portada

Las fechas en euskera y las etiquetas federativas se traducen en `app/language.mjs`. Las traducciones de las bases están en `app/rules-eu.mjs`, asociadas al texto íntegro de cada regla. Al actualizar la temporada hay que revisar las nuevas denominaciones y los textos que hayan cambiado.

La portada de la agenda utiliza la segunda foto de [la publicación de Ointxe Saskibaloi Kluba del 9 de noviembre de 2026](https://es.linkedin.com/posts/ointxe-arrasate-saskibaloi-taldea_ointxe-smartlogointxe-smartloggroup-activity-7525454648271601664-uRf_). Se sirve en formato WebP desde la propia aplicación, sin cargar recursos de LinkedIn. Para renovar la portada, usa un nombre de archivo nuevo, actualiza el estilo de la agenda en `app/public/club.css`, la precarga en `app/public/index.html` y la lista y versión de caché en `app/public/sw.js`. Comprueba el encuadre en móvil y escritorio.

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
