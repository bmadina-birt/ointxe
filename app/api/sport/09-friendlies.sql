-- Jornada actual, grupo 0 de Gisaski. No son filas de sport.games y no admiten actas.
CREATE TABLE sport.friendlies (
  club_id text, season text, source_id text CHECK(source_id ~ '^[0-9]{1,14}$'),
  team_id text NOT NULL, at_home boolean NOT NULL, inferred boolean NOT NULL,
  opponent text NOT NULL CHECK(length(btrim(opponent)) BETWEEN 1 AND 160),
  category text NOT NULL CHECK(category ~ '^[0-9]{1,8}$'),
  label text NOT NULL CHECK(length(btrim(label)) BETWEEN 1 AND 160),
  week_ending date NOT NULL CHECK(extract(isodow FROM week_ending)=7),
  game_day date NOT NULL CHECK(week_ending-game_day BETWEEN 0 AND 6),
  tipoff time, venue text NOT NULL CHECK(length(venue)<=180), town text NOT NULL CHECK(length(town)<=120),
  checked_at timestamptz NOT NULL, misses smallint NOT NULL DEFAULT 0 CHECK(misses BETWEEN 0 AND 2),
  PRIMARY KEY (club_id,season,source_id),
  FOREIGN KEY (club_id,season,team_id) REFERENCES sport.teams ON DELETE CASCADE
);

CREATE FUNCTION sport.put_friendlies(c text, y text, stamp timestamptz, weeks jsonb)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  -- Una publicación antigua o repetida nunca puede retirar un partido.
  PERFORM 1 FROM sport.seasons WHERE club_id=c AND season=y AND updated_at=stamp FOR UPDATE;
  IF NOT FOUND THEN RETURN; END IF;
  INSERT INTO sport.friendlies AS f
    (club_id,season,source_id,team_id,at_home,inferred,opponent,category,label,week_ending,game_day,tipoff,venue,town,checked_at)
    SELECT c,y,g->>'key',g->>'team',(g->>'atHome')::boolean,(g->>'inferred')::boolean,
      g->>'opponent',g->>'category',g->>'label',w.key::date,(g->>'day')::date,nullif(g->>'hour','')::time,
      g->>'venue',g->>'town',stamp
    FROM jsonb_each(weeks) w CROSS JOIN LATERAL jsonb_array_elements(w.value->'games') g
    ON CONFLICT(club_id,season,source_id) DO UPDATE SET
      team_id=excluded.team_id,at_home=excluded.at_home,inferred=excluded.inferred,opponent=excluded.opponent,
      category=excluded.category,label=excluded.label,week_ending=excluded.week_ending,game_day=excluded.game_day,
      tipoff=excluded.tipoff,venue=excluded.venue,town=excluded.town,checked_at=stamp,misses=0
    WHERE f.checked_at<stamp;
  -- Dos lecturas completas distintas antes del partido. Conservar su UID para anularlo en iCal.
  UPDATE sport.friendlies f SET misses=misses+1,checked_at=stamp
    WHERE club_id=c AND season=y AND checked_at<stamp AND misses<2
      AND (game_day+coalesce(tipoff,time '23:59')) AT TIME ZONE 'Europe/Madrid'>stamp
      AND weeks->to_char(week_ending,'YYYY-MM-DD')->'complete'='true'::jsonb;
END $$;

CREATE VIEW sport.friendly_feed AS
  SELECT club_id,season,jsonb_agg(jsonb_build_object(
    'key',source_id,'team',team_id,'opponent',opponent,'atHome',at_home,'inferred',inferred,
    'label',label,'category',category,'day',game_day,'hour',coalesce(to_char(tipoff,'HH24:MI'),''),
    'venue',venue,'town',town,'cancelled',misses=2
  ) ORDER BY game_day,tipoff,source_id) AS games
  FROM sport.friendlies GROUP BY club_id,season;

REVOKE ALL ON sport.friendlies, sport.friendly_feed FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION sport.put_friendlies(text,text,timestamptz,jsonb) FROM PUBLIC;
