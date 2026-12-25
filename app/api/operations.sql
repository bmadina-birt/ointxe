-- Aplicar después de schema.sql, portal.sql y management.sql. Base exclusiva del club.
CREATE SCHEMA IF NOT EXISTS sport;
CREATE SCHEMA IF NOT EXISTS continuity;
REVOKE ALL ON SCHEMA sport, continuity FROM PUBLIC;

-- Las vistas no duplican las actas ni cambian el formato de la web. El identificador
-- de equipo siempre va unido a la temporada. Conservar los nulos de las actas en papel.
CREATE OR REPLACE VIEW sport.seasons WITH (security_invoker=true) AS
 SELECT season, updated_at, jsonb_array_length(data->'games') AS game_count
 FROM public.club_calendar;
CREATE OR REPLACE VIEW sport.teams WITH (security_invoker=true) AS
 SELECT c.season, t.key AS team_id, t.value->>'name' AS name, t.value->>'category' AS category
 FROM public.club_calendar c CROSS JOIN LATERAL jsonb_each(c.data->'teams') t;
CREATE OR REPLACE VIEW sport.games WITH (security_invoker=true) AS
 SELECT c.season,g->>'id' AS game_id,g->>'stage' AS stage_id, NULLIF(g->>'day','')::date AS game_day,
        g->>'hour' AS tipoff,g->>'home' AS home,g->>'away' AS away,
        NULLIF(g->>'homeId','') AS home_team_id,NULLIF(g->>'awayId','') AS away_team_id,
        (g->'score'->>0)::int AS home_points,(g->'score'->>1)::int AS away_points,
        g->>'status' AS status,g->>'venue' AS venue
 FROM public.club_calendar c CROSS JOIN LATERAL jsonb_array_elements(c.data->'games') g;
CREATE OR REPLACE VIEW sport.team_games WITH (security_invoker=true) AS
 SELECT g.season,g.game_id,t.team_id,(g.home_team_id=t.team_id) IS TRUE AS at_home,
        CASE WHEN g.home_team_id IS NOT NULL AND g.away_team_id IS NOT NULL
             THEN g.game_id||'@'||t.team_id ELSE g.game_id END AS report_key
 FROM sport.games g JOIN sport.teams t ON t.season=g.season AND t.team_id IN(g.home_team_id,g.away_team_id);
-- Los registros previos a esta ampliación son de 2026/27. Nunca cruzarlos por ID
-- con calendarios de otras temporadas. Mantener el número de línea original.
CREATE OR REPLACE VIEW sport.player_game_stats WITH (security_invoker=true) AS
 SELECT g.season,g.game_id,g.team_id,p.line,p.v->>'number' AS jersey,p.v->>'name' AS player_name,
        (p.v->>'played')::boolean AS played,(p.v->>'started')::boolean AS started,
        (p.v->>'points')::int AS points,(p.v->>'fouls')::int AS fouls,
        (p.v->>'free_throws')::int AS free_throws,(p.v->>'twos')::int AS twos,(p.v->>'threes')::int AS threes,
        r.data->>'origin' AS origin, r.revision, r.updated_at
 FROM sport.team_games g JOIN public.club_reports r ON r.game_id=g.report_key
   AND g.season=coalesce(r.data->>'season','2026/27')
   AND coalesce(r.data->>'team',g.team_id)=g.team_id
 CROSS JOIN LATERAL jsonb_array_elements(r.data->'players') WITH ORDINALITY p(v,line);

CREATE TABLE IF NOT EXISTS continuity.imports (
 run_id bigint NOT NULL, attempt integer NOT NULL,
 started_at timestamptz NOT NULL DEFAULT now(), finished_at timestamptz,
 phase text NOT NULL CHECK(phase IN ('start','done','error')), sources jsonb, saved integer,
 PRIMARY KEY (run_id,attempt)
);
CREATE TABLE IF NOT EXISTS continuity.recovery (
 id integer PRIMARY KEY CHECK(id=1), material bytea NOT NULL CHECK(octet_length(material)=32)
);
INSERT INTO continuity.recovery(id,material)
 VALUES (1,sha256(uuid_send(gen_random_uuid())||uuid_send(gen_random_uuid())||uuid_send(gen_random_uuid())))
 ON CONFLICT DO NOTHING;
-- Los ficheros que ya residan en Neon se siguen leyendo. Para R2 solo hay metadatos.
CREATE TABLE IF NOT EXISTS public.club_objects (
 id text PRIMARY KEY, section text NOT NULL, mime text NOT NULL, size integer NOT NULL CHECK(size BETWEEN 32 AND 8388608),
 digest text NOT NULL CHECK(digest ~ '^[0-9a-f]{64}$'), uploaded_at timestamptz NOT NULL DEFAULT now(),
 CHECK(mime IN ('application/pdf','image/webp','image/jpeg'))
);
REVOKE ALL ON ALL TABLES IN SCHEMA sport,continuity FROM PUBLIC;
REVOKE ALL ON public.club_objects FROM PUBLIC;
