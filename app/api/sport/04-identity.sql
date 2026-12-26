CREATE VIEW sport.link_feed WITH (security_invoker=true) AS
 SELECT v.club_id,v.season,v.team_id,v.revision,v.updated_at,
  coalesce(jsonb_agg(jsonb_build_array(l.alias_key,l.target_key) ORDER BY l.ordinal)
    FILTER(WHERE l.alias_key IS NOT NULL),'[]') AS links
 FROM sport.identity_versions v LEFT JOIN sport.player_links l USING(club_id,season,team_id)
 GROUP BY v.club_id,v.season,v.team_id;

CREATE FUNCTION sport.put_links(c text,y text,t text,links jsonb,expected int,
 stamp timestamptz DEFAULT now(),initial_revision int DEFAULT 1) RETURNS int
LANGUAGE plpgsql SET search_path=pg_catalog,sport AS $$
DECLARE current_rev int; next_rev int;
BEGIN
  PERFORM 1 FROM sport.teams WHERE (club_id,season,team_id)=(c,y,t) FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Plantilla no disponible'; END IF;
  SELECT revision INTO current_rev FROM sport.identity_versions
    WHERE (club_id,season,team_id)=(c,y,t) FOR UPDATE;
  IF expected IS DISTINCT FROM coalesce(current_rev,0) THEN RETURN NULL; END IF;
  next_rev:=coalesce(current_rev+1,initial_revision);
  INSERT INTO sport.identity_versions VALUES(c,y,t,next_rev,stamp)
    ON CONFLICT(club_id,season,team_id) DO UPDATE SET revision=excluded.revision,updated_at=excluded.updated_at;
  DELETE FROM sport.player_links WHERE (club_id,season,team_id)=(c,y,t);
  INSERT INTO sport.player_links SELECT c,y,t,p->>0,p->>1,i FROM jsonb_array_elements(links) WITH ORDINALITY z(p,i);
  IF EXISTS(SELECT 1 FROM sport.player_links a JOIN sport.player_links b USING (club_id,season,team_id)
    WHERE (a.club_id,a.season,a.team_id)=(c,y,t) AND a.target_key=b.alias_key)
    THEN RAISE EXCEPTION 'Las equivalencias deben apuntar a una única raíz'; END IF;
  RETURN next_rev;
END
$$;

-- Igual que mapping() del panel. Una coincidencia en un partido o un nombre que ha desaparecido
-- detiene el grupo completo. No se modifica la grafía de ningún acta.
CREATE VIEW sport.resolved_roster WITH (security_invoker=true) AS
 WITH candidates AS (
   SELECT a.club_id,a.season,a.team_id,a.name_key,a.player_id,a.confirmed,
     coalesce(l.target_key,a.name_key) AS root
   FROM sport.roster a LEFT JOIN sport.player_links l
     ON (a.club_id,a.season,a.team_id,a.name_key)=(l.club_id,l.season,l.team_id,l.alias_key)
 ), groups AS (
   SELECT a.club_id,a.season,a.team_id,a.root,
     count(DISTINCT a.name_key)=count(DISTINCT s.name_key) AND count(s.line)=count(DISTINCT s.game_id) AS active
   FROM candidates a LEFT JOIN sport.player_game_stats s USING(club_id,season,team_id,name_key)
   GROUP BY a.club_id,a.season,a.team_id,a.root
 )
 SELECT a.club_id,a.season,a.team_id,a.name_key,CASE WHEN g.active THEN r.player_id ELSE a.player_id END AS player_id,
   CASE WHEN g.active THEN r.confirmed ELSE a.confirmed END AS confirmed,
   a.root<>a.name_key AND g.active AS linked,a.root<>a.name_key AND NOT g.active AS paused
 FROM candidates a JOIN groups g USING(club_id,season,team_id,root)
 JOIN sport.roster r ON (r.club_id,r.season,r.team_id,r.name_key)=(a.club_id,a.season,a.team_id,a.root);

CREATE VIEW sport.appearances WITH (security_invoker=true) AS
 SELECT s.*,p.player_id,p.display_name,r.confirmed,r.linked,r.paused,g.game_day,g.stage_id,
    a.origin,a.verified,a.revision,a.updated_at,q.conflict IS NOT DISTINCT FROM a.revision AS disputed
 FROM sport.player_game_stats s
 JOIN sport.reports a USING(club_id,season,game_id,team_id)
 JOIN sport.games g USING(club_id,season,game_id)
 LEFT JOIN sport.sheet_checks q USING(club_id,season,game_id,team_id)
 LEFT JOIN sport.resolved_roster r USING(club_id,season,team_id,name_key)
 LEFT JOIN sport.players p ON p.club_id=s.club_id AND p.player_id=r.player_id;

CREATE VIEW sport.player_seasons WITH (security_invoker=true) AS
 SELECT club_id,player_id,display_name,season,team_id,count(*) AS appearances,
   count(*) FILTER(WHERE played IS TRUE) AS games_confirmed,
   count(*) FILTER(WHERE played IS NULL) AS games_unknown,
   sum(points) AS points,round(avg(points),2) AS points_per_game,sum(fouls) AS fouls,
   count(fouls) AS games_with_fouls_data,count(started) AS games_with_starter_data,
   count(*) FILTER(WHERE started) AS starts
 FROM sport.appearances WHERE player_id IS NOT NULL AND played IS DISTINCT FROM false AND NOT disputed
 GROUP BY club_id,player_id,display_name,season,team_id;

CREATE VIEW sport.player_careers WITH (security_invoker=true) AS
 SELECT club_id,player_id,display_name,count(DISTINCT season) AS seasons,
  min(season) AS first_season,max(season) AS last_season,sum(appearances)::bigint AS appearances,
  sum(games_confirmed)::bigint AS games_confirmed,sum(games_unknown)::bigint AS games_unknown,
  sum(points)::bigint AS points,round(sum(points)/nullif(sum(appearances),0),2) AS points_per_game
 FROM sport.player_seasons GROUP BY club_id,player_id,display_name;

CREATE VIEW sport.season_overview WITH (security_invoker=true) AS
 SELECT s.club_id,s.season,s.updated_at,
   (SELECT count(*) FROM sport.teams t WHERE (t.club_id,t.season)=(s.club_id,s.season)) AS teams,
   (SELECT count(*) FROM sport.games g WHERE (g.club_id,g.season)=(s.club_id,s.season)) AS games,
   (SELECT count(*) FROM sport.games g WHERE (g.club_id,g.season)=(s.club_id,s.season) AND home_points IS NOT NULL) AS results,
   (SELECT count(*) FROM sport.reports r WHERE (r.club_id,r.season)=(s.club_id,s.season)) AS reports,
   (SELECT count(*) FROM sport.player_game_stats p WHERE (p.club_id,p.season)=(s.club_id,s.season)) AS stat_lines
 FROM sport.seasons s;

-- Operación explícita de la propiedad de la base, sin acceso web. No asumir identidad por nombre o dorsal.
-- El UUID anterior sirve de control de concurrencia y permite deshacer una asociación.
CREATE FUNCTION sport.confirm_player(c text,y text,t text,n text,previous_id uuid,chosen_id uuid)
RETURNS boolean LANGUAGE plpgsql SET search_path=pg_catalog,sport AS $$
BEGIN
  PERFORM 1 FROM sport.teams WHERE (club_id,season,team_id)=(c,y,t) FOR UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;
  IF EXISTS(SELECT 1 FROM sport.player_links WHERE (club_id,season,team_id,alias_key)=(c,y,t,n))
    OR EXISTS(SELECT 1 FROM sport.roster WHERE (club_id,season,team_id,player_id)=(c,y,t,chosen_id)
         AND name_key<>n)
    THEN RAISE EXCEPTION 'Revisar las equivalencias de la plantilla'; END IF;
  UPDATE sport.roster SET player_id=chosen_id,confirmed=true
    WHERE (club_id,season,team_id,name_key,player_id)=(c,y,t,n,previous_id);
  RETURN FOUND;
END
$$;
REVOKE ALL ON ALL TABLES IN SCHEMA sport FROM PUBLIC;
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA sport FROM PUBLIC;
