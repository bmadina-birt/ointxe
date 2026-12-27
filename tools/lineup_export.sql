-- Salida privada para python -m agenda.lineup_batch. Ejecutar con psql -XAt.
-- Solo se exportan los equipos con actas pendientes de identificación.
WITH sheets AS (
  SELECT r.club_id, r.season, r.team_id, r.game_id, r.hash, r.revision,
         CASE WHEN q.guide->'reversedTeams' = 'true'::jsonb
              THEN NOT t.at_home ELSE t.at_home END AS at_home
  FROM sport.reports r
  JOIN sport.team_games t USING (club_id, season, team_id, game_id)
  JOIN sport.sheet_checks q USING (club_id, season, team_id, game_id)
  WHERE r.club_id = 'ointxe' AND r.origin = 'hand' AND r.verified IS FALSE
    AND q.status IN ('photo','scan') AND q.conflict IS NULL
    AND q.hash = r.hash AND q.source = r.source
    AND EXISTS (
      SELECT FROM sport.player_game_stats s
      WHERE (s.club_id,s.season,s.team_id,s.game_id) = (r.club_id,r.season,r.team_id,r.game_id)
        AND s.name_key IS NULL AND s.player_name = '#' || s.jersey
    )
), lines AS MATERIALIZED (
  SELECT a.season, a.game_id, a.team_id, a.line, a.jersey, a.name_key,
    a.player_id, a.paused, a.origin, a.disputed
  FROM sport.appearances a
  JOIN (SELECT DISTINCT club_id, season, game_id FROM sheets) g USING (club_id, season, game_id)
), evidence AS (
  SELECT a.season, a.team_id, a.player_id, a.name_key,
    jsonb_agg(jsonb_build_array(a.game_id, a.jersey, a.origin, a.disputed)
              ORDER BY a.game_id, a.line) AS games
  FROM sport.appearances a
  JOIN (SELECT DISTINCT club_id, season, team_id FROM sheets) t USING (club_id, season, team_id)
  WHERE a.origin IN ('digital','feb','fvb') AND NOT a.disputed
    AND NOT a.paused AND a.player_id IS NOT NULL
  GROUP BY a.season, a.team_id, a.player_id, a.name_key
), teams AS (
  SELECT season, team_id, jsonb_agg(jsonb_build_object(
    'season', season, 'team', team_id, 'person', player_id, 'key', name_key, 'games', games
  ) ORDER BY player_id, name_key) AS refs
  FROM evidence GROUP BY season, team_id
), items AS (
  SELECT s.season, s.team_id, s.game_id, jsonb_build_object(
    'id', s.game_id, 'season', s.season, 'team', s.team_id,
    'side', CASE WHEN s.at_home THEN 'home' ELSE 'away' END,
    'hash', s.hash, 'revision', s.revision,
    'shirts', jsonb_agg(l.jersey ORDER BY l.line),
    'known', coalesce(jsonb_object_agg(l.jersey, l.player_id)
                      FILTER (WHERE l.player_id IS NOT NULL), '{}'),
    'reserved', (SELECT coalesce(jsonb_agg(DISTINCT b.player_id), '[]')
                 FROM lines b WHERE (b.season,b.game_id) = (s.season,s.game_id)
                 AND b.team_id <> s.team_id AND b.player_id IS NOT NULL)
  ) AS game
  FROM sheets s JOIN lines l USING (season, team_id, game_id)
  GROUP BY s.season, s.team_id, s.game_id, s.at_home, s.hash, s.revision
  HAVING bool_or(l.paused OR (l.name_key IS NOT NULL AND l.player_id IS NULL)) IS NOT TRUE
)
SELECT coalesce(jsonb_agg(jsonb_build_object('game', game, 'references', refs)
       ORDER BY season, team_id, game_id), '[]')
FROM items JOIN teams USING (season, team_id);
