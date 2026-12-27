-- Solo para decisiones ya contrastadas con el original, nunca salida directa del OCR.
-- psql -X -f tools/confirm_lineups.sql < confirmaciones.csv
\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout = '4s';
CREATE TEMP TABLE approved (
  season text, team_id text NOT NULL, game_id text, revision int NOT NULL,
  hash text NOT NULL, jersey text NOT NULL, line int NOT NULL, points int NOT NULL,
  person uuid NOT NULL, digest text NOT NULL,
  PRIMARY KEY (season, game_id, team_id, line),
  UNIQUE (season, game_id, person)
) ON COMMIT DROP;
\copy pg_temp.approved FROM pstdin WITH (FORMAT csv, HEADER true)

-- Se respeta el mismo orden de bloqueo que en la edición de una ficha.
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_temp.approved) THEN
    RAISE EXCEPTION 'Lote vacío';
  END IF;
  PERFORM FROM sport.team_games t
    JOIN (SELECT DISTINCT season, game_id FROM pg_temp.approved) a USING (season, game_id)
    WHERE t.club_id = 'ointxe' ORDER BY t.season, t.game_id, t.team_id FOR UPDATE OF t;
  PERFORM FROM sport.reports r
    JOIN (SELECT DISTINCT season, game_id FROM pg_temp.approved) a USING (season, game_id)
    WHERE r.club_id = 'ointxe' ORDER BY r.season, r.game_id, r.team_id FOR UPDATE OF r;
  PERFORM FROM sport.sheet_checks q
    JOIN (SELECT DISTINCT season, game_id FROM pg_temp.approved) a USING (season, game_id)
    WHERE q.club_id = 'ointxe' ORDER BY q.season, q.game_id, q.team_id FOR UPDATE OF q;
END $$;

-- El nombre procede del propio equipo en la temporada de la ficha. Exigimos la
-- grafía principal del UUID activo, también si se reconoció a través de un alias.
CREATE TEMP TABLE matched ON COMMIT DROP AS
WITH history AS MATERIALIZED (
  SELECT a.season, a.game_id, a.team_id, a.player_id, a.player_name, a.name_key,
         a.linked, a.paused, a.origin, a.disputed
  FROM sport.appearances a
  JOIN (SELECT DISTINCT season FROM pg_temp.approved) s USING (season)
  WHERE a.club_id = 'ointxe'
), labels AS (
  SELECT DISTINCT ON (season, team_id, player_id, name_key)
    season, team_id, player_id AS person, player_name, name_key
  FROM history
  WHERE NOT linked AND NOT paused AND NOT disputed AND origin IN ('digital','feb','fvb')
    AND name_key = sport.name_key(player_name)
  ORDER BY season, team_id, player_id, name_key, game_id DESC
)
SELECT a.*, x.player_name, x.name_key
FROM pg_temp.approved a
JOIN labels x USING (season, team_id, person)
JOIN sport.reports r USING (season, game_id, team_id)
JOIN sport.sheet_checks q USING (club_id, season, game_id, team_id)
JOIN sport.player_game_stats s USING (club_id, season, game_id, team_id, line)
WHERE r.club_id = 'ointxe' AND r.origin = 'hand' AND r.verified IS FALSE
  AND r.revision = a.revision AND r.hash = a.hash AND q.hash = a.hash
  AND q.status IN ('photo','scan') AND q.conflict IS NULL AND q.source = r.source
  AND s.name_key IS NULL AND s.jersey = a.jersey AND s.player_name = '#' || a.jersey
  AND s.points = a.points AND s.played IS DISTINCT FROM false
  AND encode(sha256(convert_to(x.name_key,'UTF8')), 'hex') = a.digest
  AND NOT EXISTS (SELECT FROM history h
    WHERE (h.season, h.game_id, h.player_id) = (a.season, a.game_id, a.person));

DO $$
DECLARE
  expected int := (SELECT count(*) FROM pg_temp.approved);
  changed int;
BEGIN
  IF (SELECT count(*) FROM pg_temp.matched) <> expected THEN
    RAISE EXCEPTION 'Cambió una ficha, una identidad o la evidencia. No se aplicó el lote';
  END IF;
  UPDATE sport.player_game_stats s
    SET name_key = m.name_key, player_name = m.player_name
    FROM pg_temp.matched m
    WHERE s.club_id = 'ointxe' AND s.name_key IS NULL
      AND (s.season,s.game_id,s.team_id,s.line) = (m.season,m.game_id,m.team_id,m.line);
  GET DIAGNOSTICS changed = ROW_COUNT;
  IF changed <> expected THEN RAISE EXCEPTION 'Fila modificada'; END IF;

  UPDATE sport.reports r SET revision = r.revision + 1, updated_at = now(), automatic = false
  FROM (SELECT DISTINCT season, game_id, team_id, revision FROM pg_temp.matched) m
  WHERE r.club_id = 'ointxe'
    AND (r.season,r.game_id,r.team_id,r.revision) = (m.season,m.game_id,m.team_id,m.revision);

  SELECT count(*) INTO changed
    FROM sport.appearances s JOIN pg_temp.matched m USING (season, game_id, team_id, line)
    WHERE s.club_id = 'ointxe' AND NOT s.disputed AND NOT s.paused
      AND s.revision = m.revision + 1 AND s.player_id = m.person AND s.points = m.points;
  IF changed <> expected THEN RAISE EXCEPTION 'No cuadra la trayectoria'; END IF;
END $$;

SELECT season, count(DISTINCT game_id) AS games, count(*) AS identified,
       count(DISTINCT person) AS people, sum(points) AS points
FROM pg_temp.matched GROUP BY season ORDER BY season;
COMMIT;
