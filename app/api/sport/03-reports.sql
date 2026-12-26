-- Misma clave de búsqueda que domain.mjs. Un dorsal sin nombre no identifica a una persona.
CREATE FUNCTION sport.name_key(label text) RETURNS text
LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE AS $$
 SELECT CASE WHEN btrim(label) ~ '^#[[:space:]]*[0-9]+$' THEN NULL
 ELSE nullif(btrim(regexp_replace(lower(regexp_replace(normalize(label,NFD),
   U&'[\0300-\036f]','','g') COLLATE "C"),'[^a-z0-9]+',' ','g')),'') END
$$;

CREATE VIEW sport.report_feed WITH (security_invoker=true) AS
SELECT r.club_id,r.season,r.game_id,r.team_id,t.report_key,r.revision,r.updated_at,
 jsonb_strip_nulls(jsonb_build_object('origin',r.origin,'verified',r.verified,'hash',r.hash,'source',r.source,
    'automatic',r.automatic,'note',r.note,'exception',r.exception,'team',CASE WHEN r.explicit_team THEN r.team_id END))
 || jsonb_build_object('periods',coalesce((
    SELECT jsonb_agg(jsonb_build_array(p.home_points,p.away_points) ORDER BY p.period)
    FROM sport.periods p WHERE (p.club_id,p.season,p.game_id,p.team_id)=(r.club_id,r.season,r.game_id,r.team_id)),'[]'),
 'players',coalesce((
    SELECT jsonb_agg(jsonb_build_object('name',s.player_name,'number',s.jersey,'played',s.played,'started',s.started,
      'points',s.points,'fouls',s.fouls,'free_throws',s.free_throws,'twos',s.twos,'threes',s.threes)
     || CASE WHEN b.line IS NULL THEN '{}'::jsonb ELSE jsonb_build_object('box',jsonb_build_object(
      'seconds',b.seconds,'ftAttempts',b.ft_attempts,'twoAttempts',b.two_attempts,'threeAttempts',b.three_attempts,
      'offensive',b.offensive,'defensive',b.defensive,'rebounds',b.rebounds,'assists',b.assists,'steals',b.steals,
      'turnovers',b.turnovers,'blocks',b.blocks,'against',b.against,'received',b.received,
      'rating',b.rating,'plusMinus',b.plus_minus)) END ORDER BY s.line)
    FROM sport.player_game_stats s LEFT JOIN sport.box_scores b USING(club_id,season,game_id,team_id,line)
    WHERE (s.club_id,s.season,s.game_id,s.team_id)=(r.club_id,r.season,r.game_id,r.team_id)),'[]')) AS data
FROM sport.reports r JOIN sport.team_games t USING(club_id,season,game_id,team_id);

-- expected=0 crea. Para editar, comparar la revisión mientras se mantiene el bloqueo del encuentro.
CREATE FUNCTION sport.put_report(c text,y text,k text,doc jsonb,expected int,
  stamp timestamptz DEFAULT now(),initial_revision int DEFAULT 1) RETURNS int
LANGUAGE plpgsql SET search_path=pg_catalog,sport AS $$
DECLARE g text; t text; current_rev int; next_rev int; row_data record; person uuid;
BEGIN
  SELECT game_id,team_id INTO STRICT g,t FROM sport.team_games
    WHERE club_id=c AND season=y AND report_key=k FOR UPDATE;
  SELECT revision INTO current_rev FROM sport.reports WHERE (club_id,season,game_id,team_id)=(c,y,g,t) FOR UPDATE;
  IF expected IS DISTINCT FROM coalesce(current_rev,0) THEN RETURN NULL; END IF;
  IF (doc?'team' AND doc->>'team' IS DISTINCT FROM t) OR jsonb_typeof(doc->'players') IS DISTINCT FROM 'array'
    OR jsonb_array_length(doc->'players') NOT BETWEEN 1 AND 18
    THEN RAISE EXCEPTION 'Ficha o equipo incorrectos'; END IF;
  next_rev:=coalesce(current_rev+1,initial_revision);
  INSERT INTO sport.reports VALUES(c,y,g,t,next_rev,stamp,doc->>'origin',doc->>'source',
    (doc->>'verified')::boolean,(doc->>'automatic')::boolean,doc->>'hash',doc->>'note',doc->>'exception',doc?'team')
    ON CONFLICT(club_id,season,game_id,team_id) DO UPDATE SET revision=excluded.revision,updated_at=excluded.updated_at,
      origin=excluded.origin,source=excluded.source,verified=excluded.verified,automatic=excluded.automatic,
      hash=excluded.hash,note=excluded.note,exception=excluded.exception,explicit_team=excluded.explicit_team;
  DELETE FROM sport.periods WHERE (club_id,season,game_id,team_id)=(c,y,g,t);
  INSERT INTO sport.periods SELECT c,y,g,t,i,(p->>0)::int,(p->>1)::int
    FROM jsonb_array_elements(doc->'periods') WITH ORDINALITY z(p,i);
  DELETE FROM sport.player_game_stats WHERE (club_id,season,game_id,team_id)=(c,y,g,t);
  -- Reutilizar la identidad solo en la misma plantilla. Resolver inserciones simultáneas sin huérfanos.
  FOR row_data IN SELECT sport.name_key(p->>'name') AS nk,p->>'name' AS label
    FROM jsonb_array_elements(doc->'players') p ORDER BY 1
  LOOP
    IF row_data.nk IS NOT NULL AND NOT EXISTS(SELECT 1 FROM sport.roster
       WHERE (club_id,season,team_id,name_key)=(c,y,t,row_data.nk)) THEN
      INSERT INTO sport.players(club_id,display_name) VALUES(c,row_data.label) RETURNING player_id INTO person;
      INSERT INTO sport.roster(club_id,season,team_id,name_key,player_id)
        VALUES(c,y,t,row_data.nk,person) ON CONFLICT DO NOTHING;
      IF NOT FOUND THEN DELETE FROM sport.players WHERE club_id=c AND player_id=person; END IF;
    END IF;
  END LOOP;
  INSERT INTO sport.player_game_stats
   SELECT c,y,g,t,i,sport.name_key(p->>'name'),p->>'name',p->>'number',(p->>'played')::boolean,
    (p->>'started')::boolean,(p->>'points')::int,(p->>'fouls')::int,(p->>'free_throws')::int,
    (p->>'twos')::int,(p->>'threes')::int
   FROM jsonb_array_elements(doc->'players') WITH ORDINALITY z(p,i);
  INSERT INTO sport.box_scores
   SELECT c,y,g,t,i,(b->>'seconds')::int,(b->>'ftAttempts')::int,(b->>'twoAttempts')::int,
     (b->>'threeAttempts')::int,(b->>'offensive')::int,(b->>'defensive')::int,(b->>'rebounds')::int,
     (b->>'assists')::int,(b->>'steals')::int,(b->>'turnovers')::int,(b->>'blocks')::int,
     (b->>'against')::int,(b->>'received')::int,(b->>'rating')::int,(b->>'plusMinus')::int
   FROM jsonb_array_elements(doc->'players') WITH ORDINALITY z(p,i)
   CROSS JOIN LATERAL (SELECT p->'box' b) x WHERE p?'box';
  IF doc IS DISTINCT FROM (SELECT data FROM sport.report_feed WHERE club_id=c AND season=y AND report_key=k)
    THEN RAISE EXCEPTION 'La transformación alteraría la ficha'; END IF;
  RETURN next_rev;
END
$$;

CREATE VIEW sport.check_feed WITH (security_invoker=true) AS
 SELECT q.club_id,q.season,q.game_id,q.team_id,t.report_key,q.checked_at,
   jsonb_strip_nulls(jsonb_build_object('status',q.status,'source',q.source,'stamp',q.stamp,'hash',q.hash,
     'etag',q.etag,'modified',q.modified,'version',q.version,'conflict',q.conflict))
   || CASE WHEN q.guide IS NOT NULL THEN jsonb_build_object('guide',q.guide) ELSE '{}'::jsonb END
   || CASE WHEN q.pencil IS NOT NULL THEN jsonb_build_object('pencil',q.pencil) ELSE '{}'::jsonb END AS meta
 FROM sport.sheet_checks q JOIN sport.team_games t USING(club_id,season,game_id,team_id);

CREATE FUNCTION sport.put_check(c text,y text,k text,m jsonb,stamp_at timestamptz DEFAULT now())
RETURNS void LANGUAGE plpgsql SET search_path=pg_catalog,sport AS $$
DECLARE g text; t text;
BEGIN
  SELECT game_id,team_id INTO STRICT g,t FROM sport.team_games
    WHERE club_id=c AND season=y AND report_key=k FOR UPDATE;
  INSERT INTO sport.sheet_checks VALUES(c,y,g,t,stamp_at,m->>'status',m->>'source',m->>'stamp',m->>'hash',
    m->>'etag',m->>'modified',(m->>'version')::int,(m->>'conflict')::int,m->'guide',m->'pencil')
    ON CONFLICT(club_id,season,game_id,team_id) DO UPDATE SET checked_at=excluded.checked_at,status=excluded.status,
      source=excluded.source,stamp=excluded.stamp,hash=excluded.hash,etag=excluded.etag,modified=excluded.modified,
      version=excluded.version,conflict=excluded.conflict,guide=excluded.guide,pencil=excluded.pencil;
  IF m IS DISTINCT FROM (SELECT meta FROM sport.check_feed WHERE club_id=c AND season=y AND report_key=k)
    THEN RAISE EXCEPTION 'La transformación alteraría los controles'; END IF;
END
$$;

-- Un resultado administrativo y los puntos jugados son medidas distintas.
CREATE VIEW sport.report_scores WITH (security_invoker=true) AS
 SELECT r.club_id,r.season,r.game_id,r.team_id,g.home_points,g.away_points,
  sum(p.home_points) AS sheet_home_points,sum(p.away_points) AS sheet_away_points,
  CASE WHEN count(p.period)>0 THEN (sum(p.home_points),sum(p.away_points))<>(g.home_points,g.away_points) END AS different
 FROM sport.reports r JOIN sport.games g USING(club_id,season,game_id)
 LEFT JOIN sport.periods p USING(club_id,season,game_id,team_id)
 GROUP BY r.club_id,r.season,r.game_id,r.team_id,g.home_points,g.away_points;
