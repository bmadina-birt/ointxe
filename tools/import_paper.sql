-- Lote privado de actas transcritas y cotejadas. Ejecutar con psql -X -f.
-- Un único JSON compacto por la entrada estándar. No admite borradores OCR.
\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout = '4s';
CREATE TEMP TABLE sheets_input (payload jsonb NOT NULL) ON COMMIT DROP;
\copy pg_temp.sheets_input FROM pstdin
CREATE TEMP TABLE paper (
  game_id text, team_id text, hash text NOT NULL, at_home boolean NOT NULL,
  hs int NOT NULL, vs int NOT NULL, pencil jsonb NOT NULL, shirts jsonb NOT NULL,
  stops jsonb NOT NULL, players jsonb NOT NULL, swapped_bands jsonb, aligned_bands jsonb,
  CHECK (num_nonnulls(swapped_bands,aligned_bands)<=1),
  PRIMARY KEY (game_id, team_id)
) ON COMMIT DROP;
INSERT INTO pg_temp.paper
  SELECT s.* FROM pg_temp.sheets_input i
    CROSS JOIN LATERAL jsonb_populate_recordset(NULL::pg_temp.paper, i.payload) s;

-- Una identidad resuelta por plantilla. Se toma la grafía de una ficha digital.
CREATE TEMP TABLE labels ON COMMIT DROP AS
SELECT DISTINCT ON (a.team_id,a.player_id) a.team_id, a.player_id, a.player_name
FROM sport.appearances a
JOIN (SELECT DISTINCT team_id FROM pg_temp.paper) t USING (team_id)
WHERE a.club_id='ointxe' AND a.season='2025/26' AND NOT a.disputed
  AND a.origin IN ('digital','feb','fvb') AND NOT a.linked AND NOT a.paused
  AND a.player_id IS NOT NULL AND sport.name_key(a.player_name)=a.name_key
ORDER BY a.team_id,a.player_id,a.game_id DESC;

DO $$
DECLARE
  c constant text := 'ointxe';
  y constant text := '2025/26';
  item record;
  target int;
  names jsonb;
  bands jsonb;
  people int := (SELECT count(*) FROM sport.players WHERE club_id=c);
  added int := 0;
BEGIN
  IF NOT EXISTS (SELECT FROM pg_temp.paper) THEN RAISE EXCEPTION 'Lote vacío'; END IF;
  FOR item IN
    SELECT p.*, t.report_key, q.source, q.status
    FROM pg_temp.paper p
    JOIN sport.team_games t USING (game_id,team_id)
    JOIN sport.games g USING (club_id,season,game_id)
    JOIN sport.sheet_checks q USING (club_id,season,game_id,team_id)
    WHERE t.club_id=c AND t.season=y AND p.at_home=t.at_home
      AND (g.home_points,g.away_points)=(p.hs,p.vs)
      AND q.source IS NOT NULL AND q.status IN ('photo','scan')
      AND q.conflict IS NULL AND q.pencil IS NULL AND q.hash=p.hash
      AND NOT EXISTS (SELECT FROM sport.reports r WHERE
        (r.club_id,r.season,r.game_id,r.team_id)=(c,y,p.game_id,p.team_id))
    ORDER BY t.game_id,t.team_id FOR UPDATE OF t,g,q
  LOOP
    target := CASE WHEN item.at_home THEN item.hs ELSE item.vs END;
    IF target NOT BETWEEN 1 AND 200 OR jsonb_array_length(item.pencil) NOT BETWEEN 1 AND target
      OR jsonb_array_length(item.players) NOT BETWEEN 1 AND 18
      OR jsonb_array_length(item.shirts) NOT BETWEEN 1 AND 18
      OR (SELECT count(DISTINCT n) FROM jsonb_array_elements_text(item.shirts) j(n)
          WHERE n ~ '^(0|00|[1-9][0-9]{0,2})$') <> jsonb_array_length(item.shirts)
      THEN RAISE EXCEPTION 'Plantilla o tanteo incorrecto'; END IF;

    bands := coalesce(item.swapped_bands,item.aligned_bands);
    IF bands IS NOT NULL AND (
      item.status <> 'photo' OR (item.swapped_bands IS NOT NULL AND item.hs=item.vs)
      OR jsonb_array_length(bands)<>2
      OR EXISTS (SELECT FROM jsonb_array_elements(bands) b(track)
                 WHERE jsonb_array_length(track)<>28)
      OR EXISTS (SELECT FROM jsonb_array_elements(bands) b(track)
                 CROSS JOIN LATERAL jsonb_array_elements(track) a(pair)
                 WHERE pair::text !~ '^\[[0-9]{4}, [0-9]{4}\]$'
                    OR (pair->>0)::int < 3000 OR (pair->>1)::int > 9950
                    OR (pair->>1)::int-(pair->>0)::int NOT BETWEEN 100 AND 950)
    ) THEN RAISE EXCEPTION 'Comprobar el orden del acta'; END IF;

    -- Volver a calcular la anotación por dorsal en el servidor.
    WITH seq AS (
      SELECT m->>0 AS shirt,(m->>1)::int AS score,
        (m->>1)::int-lag((m->>1)::int,1,0) OVER (ORDER BY i) AS delta
      FROM jsonb_array_elements(item.pencil) WITH ORDINALITY a(m,i)
    ), totals AS (
      SELECT shirt, sum(delta) AS points FROM seq GROUP BY shirt
    ), requested AS (
      SELECT p->>0 AS shirt,(p->>1)::int AS points,(p->>2)::uuid AS person
      FROM jsonb_array_elements(item.players) j(p)
    )
    SELECT jsonb_agg(jsonb_build_object('number',t.shirt,'name',coalesce(l.player_name,'#'||t.shirt),
      'played',true,'started',NULL,'fouls',NULL,'points',t.points,
      'free_throws',NULL,'twos',NULL,'threes',NULL) ORDER BY t.shirt::int,t.shirt)
    INTO names
    FROM totals t FULL JOIN requested d USING (shirt)
    LEFT JOIN pg_temp.labels l ON l.team_id=item.team_id AND l.player_id=d.person
    HAVING count(*)=jsonb_array_length(item.players) AND count(DISTINCT t.shirt)=count(*)
      AND bool_and(d.points IS NOT NULL AND t.points IS NOT NULL AND t.points=d.points)
      AND bool_and(item.shirts ? t.shirt) AND sum(t.points)=target
      AND count(d.person)=count(l.player_id) AND count(DISTINCT d.person)=count(d.person)
      AND NOT EXISTS (SELECT FROM seq WHERE delta IS NULL OR delta NOT BETWEEN 1 AND 3)
      AND NOT EXISTS (
        SELECT FROM (SELECT stop::int AS n,lag(stop::int,1,0) OVER (ORDER BY i) AS prev
                     FROM jsonb_array_elements_text(item.stops) WITH ORDINALITY v(stop,i)) ends
        WHERE n IS NULL OR n<prev OR (n<>0 AND NOT EXISTS (SELECT FROM seq WHERE score=n)));
    IF names IS NULL THEN RAISE EXCEPTION 'Revisar el tanteo, los cierres y las identidades'; END IF;

    IF sport.put_report(c,y,item.report_key,
        jsonb_build_object('team',item.team_id,'origin','hand','verified',false,'automatic',false,
          'source',item.source,'hash',item.hash,'players',names,'periods','[]'::jsonb),0)
       IS DISTINCT FROM 1 THEN RAISE EXCEPTION 'La ficha ya existe'; END IF;
    UPDATE sport.sheet_checks SET pencil=item.pencil,
      guide=CASE WHEN item.aligned_bands IS NOT NULL THEN
        jsonb_build_object('bands',item.aligned_bands,'marks','[]'::jsonb)
        WHEN item.swapped_bands IS NULL THEN guide ELSE
        jsonb_build_object('reversedTeams',true,'bands',item.swapped_bands,'marks','[]'::jsonb) END
      WHERE (club_id,season,game_id,team_id)=(c,y,item.game_id,item.team_id);
    added := added+1;
  END LOOP;
  IF added<>(SELECT count(*) FROM pg_temp.paper)
    OR people<>(SELECT count(*) FROM sport.players WHERE club_id=c)
    THEN RAISE EXCEPTION 'Cambió una ficha, el marcador o la plantilla'; END IF;

  IF EXISTS (
    SELECT FROM pg_temp.paper p CROSS JOIN LATERAL jsonb_array_elements(p.players) j(v)
    LEFT JOIN sport.appearances a ON (a.club_id,a.season,a.game_id,a.team_id,a.jersey)=
      (c,y,p.game_id,p.team_id,v->>0)
    WHERE a.line IS NULL OR a.disputed OR a.paused OR a.player_id IS DISTINCT FROM (v->>2)::uuid
       OR a.points IS DISTINCT FROM (v->>1)::int
  ) OR EXISTS (
    SELECT FROM sport.appearances a JOIN (SELECT DISTINCT game_id FROM pg_temp.paper) g USING (game_id)
    WHERE a.club_id=c AND a.season=y AND a.player_id IS NOT NULL
    GROUP BY a.game_id,a.player_id HAVING count(*)>1
  ) THEN RAISE EXCEPTION 'No cuadran los perfiles'; END IF;
END $$;
SELECT count(*) AS sheets, sum(jsonb_array_length(players)) AS lines,
       sum(CASE WHEN at_home THEN hs ELSE vs END) AS points FROM pg_temp.paper;
COMMIT;
