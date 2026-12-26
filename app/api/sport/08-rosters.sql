-- Lote privado de equivalencias ya contrastadas. Cada grupo identifica una persona,
-- una raíz por equipo y un UUID preferente que debe existir en la plantilla indicada.
CREATE FUNCTION sport.apply_rosters(c text, people jsonb) RETURNS integer
LANGUAGE plpgsql SET search_path=pg_catalog,sport AS $$
DECLARE team record; entry record; ids int;
BEGIN
  IF jsonb_typeof(people) IS DISTINCT FROM 'array' OR jsonb_array_length(people)=0 THEN
    RAISE EXCEPTION 'Falta el lote de deportistas';
  END IF;
  PERFORM 1 FROM sport.teams WHERE club_id=c ORDER BY season,team_id FOR UPDATE;
  CREATE TEMP TABLE candidates_oi (
    person int, season text, team_id text, name_key text, root text NOT NULL,
    player_id uuid NOT NULL, label text NOT NULL,
    PRIMARY KEY (season,team_id,name_key)
  ) ON COMMIT DROP;
  INSERT INTO pg_temp.candidates_oi
    SELECT i,r->>'season',r->>'team',k,r->>'root',a.player_id,p->>'name'
    FROM jsonb_array_elements(people) WITH ORDINALITY person(p,i)
    CROSS JOIN LATERAL jsonb_array_elements(p->'rows') items(r)
    CROSS JOIN LATERAL jsonb_array_elements_text(r->'keys') keys(k)
    LEFT JOIN sport.roster a ON (a.club_id,a.season,a.team_id,a.name_key)=(c,p->>'season',p->>'team',p->>'root');
  SELECT count(DISTINCT player_id) INTO ids FROM pg_temp.candidates_oi;
  IF ids<>jsonb_array_length(people) OR EXISTS (
    SELECT FROM jsonb_array_elements(people) p CROSS JOIN LATERAL jsonb_array_elements(p->'rows') items(r)
    LEFT JOIN sport.roster a ON (a.club_id,a.season,a.team_id,a.name_key)=(c,r->>'season',r->>'team',r->>'root')
    WHERE a.player_id IS NULL OR (r->>'prior' IS NOT NULL AND a.player_id<>(r->>'prior')::uuid)
  ) OR EXISTS (
    SELECT FROM pg_temp.candidates_oi a LEFT JOIN pg_temp.candidates_oi b
      ON (a.person,a.season,a.team_id,a.root)=(b.person,b.season,b.team_id,b.name_key)
      WHERE b.root IS DISTINCT FROM a.root
  ) OR EXISTS (
    SELECT FROM pg_temp.candidates_oi GROUP BY person,season,team_id HAVING count(DISTINCT root)>1
  ) OR EXISTS (
    SELECT FROM sport.player_game_stats s JOIN pg_temp.candidates_oi a USING(season,team_id,name_key)
    WHERE s.club_id=c GROUP BY a.person,s.season,s.game_id HAVING count(*)>1
  ) THEN RAISE EXCEPTION 'Lote ambiguo o desactualizado'; END IF;

  FOR team IN
    SELECT a.season,a.team_id,coalesce(jsonb_agg(jsonb_build_array(a.name_key,a.root) ORDER BY a.name_key)
      FILTER (WHERE a.name_key<>a.root),'[]') AS links
    FROM pg_temp.candidates_oi a GROUP BY a.season,a.team_id
  LOOP
    IF EXISTS (
      SELECT FROM sport.roster r LEFT JOIN pg_temp.candidates_oi a USING(season,team_id,name_key)
      WHERE (r.club_id,r.season,r.team_id)=(c,team.season,team.team_id) AND a.root IS NULL
    ) OR EXISTS (
      SELECT FROM pg_temp.candidates_oi a WHERE (a.season,a.team_id)=(team.season,team.team_id)
        AND NOT EXISTS (SELECT FROM sport.player_game_stats s WHERE
          (s.club_id,s.season,s.team_id,s.name_key)=(c,a.season,a.team_id,a.name_key))
    ) OR EXISTS (
      SELECT FROM sport.player_links l WHERE (l.club_id,l.season,l.team_id)=(c,team.season,team.team_id)
        AND NOT team.links @> jsonb_build_array(jsonb_build_array(l.alias_key,l.target_key))
    ) THEN RAISE EXCEPTION 'Revisar la plantilla antes de aplicar el lote'; END IF;
    IF jsonb_array_length(team.links)>0 THEN
      PERFORM sport.put_links(c,team.season,team.team_id,team.links,
        coalesce((SELECT revision FROM sport.identity_versions v WHERE
          (v.club_id,v.season,v.team_id)=(c,team.season,team.team_id)),0));
    END IF;
  END LOOP;
  FOR entry IN
    SELECT a.*,r.player_id AS current_id FROM pg_temp.candidates_oi a
    JOIN sport.roster r USING(season,team_id,name_key)
    WHERE r.club_id=c AND a.name_key=a.root AND r.player_id<>a.player_id
  LOOP
    IF NOT sport.confirm_player(c,entry.season,entry.team_id,entry.root,entry.current_id,entry.player_id)
      THEN RAISE EXCEPTION 'La identidad ha cambiado'; END IF;
  END LOOP;
  UPDATE sport.players p SET display_name=a.label FROM pg_temp.candidates_oi a
    WHERE p.club_id=c AND p.player_id=a.player_id AND p.display_name<>a.label;
  IF EXISTS(SELECT FROM pg_temp.candidates_oi a LEFT JOIN sport.resolved_roster r
    ON (r.club_id,r.season,r.team_id,r.name_key)=(c,a.season,a.team_id,a.name_key)
    WHERE r.player_id IS DISTINCT FROM a.player_id OR r.paused)
    THEN RAISE EXCEPTION 'El lote no coincide con las actas'; END IF;
  DROP TABLE pg_temp.candidates_oi;
  RETURN ids;
END
$$;
REVOKE EXECUTE ON FUNCTION sport.apply_rosters(text,jsonb) FROM PUBLIC;
