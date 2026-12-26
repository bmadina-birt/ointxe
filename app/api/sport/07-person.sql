-- Las grafías y las actas se conservan. Una sola fila de players por persona activa.
-- Los UUID desplazados permiten separar una variante sin cambiar el UUID de su titular.
ALTER TABLE sport.roster ADD COLUMN alias_origin uuid, ADD COLUMN prior_player uuid;

CREATE FUNCTION sport.release_id(c text, id uuid) RETURNS void
LANGUAGE sql SET search_path=pg_catalog,sport AS $$
  DELETE FROM sport.players p WHERE p.club_id=c AND p.player_id=id
    AND NOT EXISTS(SELECT FROM sport.roster r WHERE r.club_id=c AND r.player_id=id)
$$;

CREATE FUNCTION sport.reconcile(c text,y text,t text) RETURNS void
LANGUAGE plpgsql SET search_path=pg_catalog,sport AS $$
DECLARE v record;
BEGIN
  PERFORM 1 FROM sport.teams WHERE (club_id,season,team_id)=(c,y,t) FOR UPDATE;
  -- Separar primero. Puede ser una baja, una coincidencia en la misma acta
  -- o una antigua variante elegida como nueva cabecera de grupo.
  FOR v IN SELECT a.* FROM sport.roster a JOIN sport.resolved_roster r
    USING(club_id,season,team_id,name_key)
    WHERE (a.club_id,a.season,a.team_id)=(c,y,t) AND a.alias_origin IS NOT NULL AND NOT r.linked
  LOOP
    INSERT INTO sport.players(club_id,player_id,display_name)
      VALUES(c,v.alias_origin,coalesce((SELECT s.player_name FROM sport.player_game_stats s
        WHERE (s.club_id,s.season,s.team_id,s.name_key)=(c,y,t,v.name_key)
        ORDER BY s.game_id LIMIT 1),v.name_key)) ON CONFLICT DO NOTHING;
    UPDATE sport.roster SET player_id=v.alias_origin,alias_origin=NULL
      WHERE (club_id,season,team_id,name_key)=(c,y,t,v.name_key);
    PERFORM sport.release_id(c,v.player_id);
  END LOOP;
  FOR v IN SELECT a.name_key,a.player_id,r.player_id AS chosen
    FROM sport.roster a JOIN sport.resolved_roster r USING(club_id,season,team_id,name_key)
    WHERE (a.club_id,a.season,a.team_id)=(c,y,t) AND r.linked AND a.player_id<>r.player_id
  LOOP
    UPDATE sport.roster SET alias_origin=coalesce(alias_origin,player_id),player_id=v.chosen
      WHERE (club_id,season,team_id,name_key)=(c,y,t,v.name_key);
    PERFORM sport.release_id(c,v.player_id);
  END LOOP;
END
$$;

ALTER FUNCTION sport.put_links(text,text,text,jsonb,int,timestamptz,int) RENAME TO write_links;
CREATE FUNCTION sport.put_links(c text,y text,t text,links jsonb,expected int,
 stamp timestamptz DEFAULT now(),initial_revision int DEFAULT 1) RETURNS int
LANGUAGE plpgsql SET search_path=pg_catalog,sport AS $$
DECLARE rev int;
BEGIN
  rev:=sport.write_links(c,y,t,links,expected,stamp,initial_revision);
  IF rev IS NOT NULL THEN PERFORM sport.reconcile(c,y,t); END IF;
  RETURN rev;
END
$$;

ALTER FUNCTION sport.put_report(text,text,text,jsonb,int,timestamptz,int) RENAME TO write_report;
CREATE FUNCTION sport.put_report(c text,y text,k text,doc jsonb,expected int,
 stamp timestamptz DEFAULT now(),initial_revision int DEFAULT 1) RETURNS int
LANGUAGE plpgsql SET search_path=pg_catalog,sport AS $$
DECLARE rev int; t text;
BEGIN
  SELECT team_id INTO STRICT t FROM sport.team_games WHERE (club_id,season,report_key)=(c,y,k);
  PERFORM 1 FROM sport.teams WHERE (club_id,season,team_id)=(c,y,t) FOR UPDATE;
  rev:=sport.write_report(c,y,k,doc,expected,stamp,initial_revision);
  IF rev IS NOT NULL AND EXISTS(SELECT 1 FROM sport.player_links WHERE (club_id,season,team_id)=(c,y,t))
    THEN PERFORM sport.reconcile(c,y,t); END IF;
  RETURN rev;
END
$$;

CREATE OR REPLACE FUNCTION sport.confirm_player(c text,y text,t text,n text,previous_id uuid,chosen_id uuid)
RETURNS boolean LANGUAGE plpgsql SET search_path=pg_catalog,sport AS $$
DECLARE old sport.roster%ROWTYPE;
BEGIN
  PERFORM 1 FROM sport.teams WHERE (club_id,season,team_id)=(c,y,t) FOR UPDATE;
  SELECT * INTO old FROM sport.roster WHERE (club_id,season,team_id,name_key,player_id)=(c,y,t,n,previous_id) FOR UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;
  IF EXISTS(SELECT FROM sport.player_links WHERE (club_id,season,team_id,alias_key)=(c,y,t,n))
    OR (previous_id<>chosen_id AND EXISTS(SELECT FROM sport.roster
      WHERE (club_id,season,team_id,player_id)=(c,y,t,chosen_id)))
    THEN RAISE EXCEPTION 'Revisar las equivalencias de la plantilla'; END IF;
  IF chosen_id=old.prior_player THEN
    INSERT INTO sport.players(club_id,player_id,display_name)
      VALUES(c,chosen_id,coalesce((SELECT player_name FROM sport.player_game_stats
        WHERE (club_id,season,team_id,name_key)=(c,y,t,n) ORDER BY game_id LIMIT 1),n))
      ON CONFLICT DO NOTHING;
  END IF;
  UPDATE sport.roster SET player_id=chosen_id,confirmed=true,
    prior_player=CASE WHEN previous_id=chosen_id THEN prior_player ELSE previous_id END
    WHERE (club_id,season,team_id,name_key)=(c,y,t,n);
  PERFORM sport.reconcile(c,y,t);
  PERFORM sport.release_id(c,previous_id);
  RETURN true;
END
$$;

DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT club_id,season,team_id FROM sport.identity_versions LOOP
    PERFORM sport.reconcile(r.club_id,r.season,r.team_id);
  END LOOP;
END
$$;
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA sport FROM PUBLIC;
