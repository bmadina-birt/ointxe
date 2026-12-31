-- Los tanteos publicados por Gisaski no tienen acta. Las copias anteriores dejan ambos a NULL.
ALTER TABLE sport.friendlies
  ADD COLUMN home_points smallint,
  ADD COLUMN away_points smallint,
  ADD CONSTRAINT friendly_score_pair CHECK (
    (home_points IS NULL AND away_points IS NULL) OR
    (home_points IS NOT NULL AND away_points IS NOT NULL AND home_points BETWEEN 0 AND 999
     AND away_points BETWEEN 0 AND 999 AND home_points+away_points>0 AND misses<2)
  );

CREATE OR REPLACE FUNCTION sport.put_friendlies(c text, y text, stamp timestamptz, weeks jsonb)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  -- Una publicación antigua o repetida nunca puede retirar un partido.
  PERFORM 1 FROM sport.seasons WHERE club_id=c AND season=y AND updated_at=stamp FOR UPDATE;
  IF NOT FOUND THEN RETURN; END IF;
  INSERT INTO sport.friendlies AS f
    (club_id,season,source_id,team_id,at_home,inferred,opponent,category,label,week_ending,game_day,tipoff,venue,town,checked_at,
     home_points,away_points)
    SELECT c,y,g->>'key',g->>'team',(g->>'atHome')::boolean,(g->>'inferred')::boolean,
      g->>'opponent',g->>'category',g->>'label',w.key::date,(g->>'day')::date,nullif(g->>'hour','')::time,
      g->>'venue',g->>'town',stamp,
      (g->'score'->>0)::smallint,(g->'score'->>1)::smallint
    FROM jsonb_each(weeks) w CROSS JOIN LATERAL jsonb_array_elements(w.value->'games') g
    ON CONFLICT(club_id,season,source_id) DO UPDATE SET
      team_id=excluded.team_id,at_home=excluded.at_home,inferred=excluded.inferred,opponent=excluded.opponent,
      category=excluded.category,label=excluded.label,week_ending=excluded.week_ending,game_day=excluded.game_day,
      tipoff=excluded.tipoff,venue=excluded.venue,town=excluded.town,checked_at=stamp,misses=0,
      -- Una corrección completa sustituye al tanteo anterior. No borrarlo si desaparece del widget.
      home_points=coalesce(excluded.home_points,f.home_points),
      away_points=coalesce(excluded.away_points,f.away_points)
    WHERE f.checked_at<stamp;
  -- Dos lecturas completas distintas antes del partido. Conservar su UID para anularlo en iCal.
  UPDATE sport.friendlies f SET misses=misses+1,checked_at=stamp
    WHERE club_id=c AND season=y AND checked_at<stamp AND misses<2 AND home_points IS NULL
      AND (game_day+coalesce(tipoff,time '23:59')) AT TIME ZONE 'Europe/Madrid'>stamp
      AND weeks->to_char(week_ending,'YYYY-MM-DD')->'complete'='true'::jsonb;
END $$;

CREATE OR REPLACE VIEW sport.friendly_feed AS
  SELECT club_id,season,jsonb_agg(jsonb_build_object(
    'key',source_id,'team',team_id,'opponent',opponent,'atHome',at_home,'inferred',inferred,
    'label',label,'category',category,'day',game_day,'hour',coalesce(to_char(tipoff,'HH24:MI'),''),
    'venue',venue,'town',town,'cancelled',misses=2
  ) || CASE WHEN home_points IS NULL THEN '{}'::jsonb
            ELSE jsonb_build_object('score',jsonb_build_array(home_points,away_points)) END
  ORDER BY game_day,tipoff,source_id) AS games
  FROM sport.friendlies GROUP BY club_id,season;
