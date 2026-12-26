-- Contrato de lectura colectiva. Se enumeran los campos permitidos, nunca datos de actas.
CREATE VIEW sport.calendar_feed WITH (security_invoker=true) AS
SELECT s.club_id,s.season,s.updated_at,jsonb_build_object(
 'season',s.season,'version',s.format_version,'updated',s.source_timestamp,
 'competitions',coalesce((
   SELECT jsonb_object_agg(c.competition_id,jsonb_build_object(
    'name',c.name,'organizer',c.organizer,'url',c.url,'cup',c.cup,
    'rules',coalesce((SELECT jsonb_agg(jsonb_build_array(title,description) ORDER BY ordinal)
      FROM sport.rules x WHERE (x.club_id,x.season,x.competition_id)=(c.club_id,c.season,c.competition_id)),'[]')))
   FROM sport.competitions c WHERE (c.club_id,c.season)=(s.club_id,s.season)),'{}'),
 'teams',coalesce((
   SELECT jsonb_object_agg(t.team_id,jsonb_build_object('name',t.name,'category',t.category,'pilot',t.pilot,
     'entries',coalesce((SELECT jsonb_agg(jsonb_build_object('stage',stage_id,'position',position,
       'played',played,'outlook',outlook) ORDER BY ordinal) FROM sport.entries e
       WHERE (e.club_id,e.season,e.team_id)=(t.club_id,t.season,t.team_id)),'[]')))
   FROM sport.teams t WHERE (t.club_id,t.season)=(s.club_id,s.season)),'{}'),
 'stages',coalesce((
   SELECT jsonb_object_agg(f.stage_id,jsonb_build_object('name',f.name,'kind',f.kind,'competition',f.competition_id,
    'url',f.url,'updated',f.source_timestamp,'table',coalesce((
      SELECT jsonb_agg(jsonb_build_object('position',r.position,'name',r.name,'played',r.played,'won',r.won,
        'lost',r.lost,'for',r.points_for,'against',r.points_against,'points',r.points,'club',r.team_id)
        || CASE WHEN r.badge IS NULL THEN '{}'::jsonb ELSE jsonb_build_object('badge',r.badge) END
        || CASE WHEN b.ordinal IS NULL THEN '{}'::jsonb ELSE jsonb_build_object('totals',jsonb_build_object(
          'games',b.games,'points',b.points,'assists',b.assists,'rebounds',b.rebounds,'steals',b.steals,
          'turnovers',b.turnovers,'blocks',b.blocks,'rating',b.rating,
          'two',jsonb_build_array(b.twos,b.two_attempts),'three',jsonb_build_array(b.threes,b.three_attempts),
          'free',jsonb_build_array(b.free_throws,b.ft_attempts))) END ORDER BY r.ordinal)
      FROM sport.standings r LEFT JOIN sport.standing_totals b USING(club_id,season,stage_id,ordinal)
      WHERE (r.club_id,r.season,r.stage_id)=(f.club_id,f.season,f.stage_id)),'[]')))
   FROM sport.stages f WHERE (f.club_id,f.season)=(s.club_id,s.season)),'{}'),
 'games',coalesce((
   SELECT jsonb_agg(jsonb_build_object('id',g.game_id,'stage',g.stage_id,'day',to_char(g.game_day,'YYYY-MM-DD'),
    'hour',coalesce(to_char(g.tipoff,'HH24:MI'),''),'home',g.home,'away',g.away,
    'homeId',coalesce(h.team_id,''),'awayId',coalesce(a.team_id,''),
    'score',CASE WHEN g.home_points IS NOT NULL THEN jsonb_build_array(g.home_points,g.away_points) END,
    'venue',g.venue,'town',g.town,'round',g.round_label,'status',g.status,'source',g.source)
    || CASE WHEN g.archived IS NULL THEN '{}'::jsonb ELSE jsonb_build_object('archived',g.archived) END
    ORDER BY g.ordinal)
   FROM sport.games g
   LEFT JOIN sport.team_games h ON (h.club_id,h.season,h.game_id)=(g.club_id,g.season,g.game_id) AND h.at_home
   LEFT JOIN sport.team_games a ON (a.club_id,a.season,a.game_id)=(g.club_id,g.season,g.game_id) AND NOT a.at_home
   WHERE (g.club_id,g.season)=(s.club_id,s.season)),'[]')
) AS data FROM sport.seasons s;

CREATE FUNCTION sport.put_calendar(c text, doc jsonb) RETURNS boolean
LANGUAGE plpgsql SET search_path=pg_catalog,sport AS $$
DECLARE y text:=doc->>'season'; stamp timestamptz:=(doc->>'updated')::timestamptz;
BEGIN
  IF jsonb_typeof(doc->'games') IS DISTINCT FROM 'array' OR doc->>'version' IS DISTINCT FROM '1'
    THEN RAISE EXCEPTION 'Calendario no válido'; END IF;
  INSERT INTO sport.seasons VALUES (c,y,stamp,doc->>'updated',1)
    ON CONFLICT(club_id,season) DO UPDATE SET updated_at=excluded.updated_at,source_timestamp=excluded.source_timestamp
    WHERE seasons.updated_at<excluded.updated_at;
  IF NOT FOUND THEN RETURN false; END IF;
  -- Las referencias se actualizan en su sitio. Un encuentro con ficha nunca se elimina en cascada.
  INSERT INTO sport.teams
    SELECT c,y,key,v->>'name',v->>'category',(v->>'pilot')::boolean FROM jsonb_each(doc->'teams') z(key,v)
    ON CONFLICT(club_id,season,team_id) DO UPDATE SET name=excluded.name,category=excluded.category,pilot=excluded.pilot;
  INSERT INTO sport.competitions
    SELECT c,y,key,v->>'name',v->>'organizer',v->>'cup',v->>'url' FROM jsonb_each(doc->'competitions') z(key,v)
    ON CONFLICT(club_id,season,competition_id) DO UPDATE SET name=excluded.name,organizer=excluded.organizer,
      cup=excluded.cup,url=excluded.url;
  DELETE FROM sport.rules WHERE club_id=c AND season=y;
  INSERT INTO sport.rules
    SELECT c,y,key,i,r->>0,r->>1 FROM jsonb_each(doc->'competitions') z(key,v)
    CROSS JOIN LATERAL jsonb_array_elements(v->'rules') WITH ORDINALITY p(r,i);
  INSERT INTO sport.stages
    SELECT c,y,key,v->>'competition',v->>'name',v->>'kind',v->>'url',v->>'updated'
    FROM jsonb_each(doc->'stages') z(key,v)
    ON CONFLICT(club_id,season,stage_id) DO UPDATE SET competition_id=excluded.competition_id,
      name=excluded.name,kind=excluded.kind,url=excluded.url,source_timestamp=excluded.source_timestamp;
  DELETE FROM sport.entries WHERE club_id=c AND season=y;
  INSERT INTO sport.entries
    SELECT c,y,key,r->>'stage',i,(r->>'position')::int,(r->>'played')::int,r->>'outlook'
    FROM jsonb_each(doc->'teams') z(key,v)
    CROSS JOIN LATERAL jsonb_array_elements(v->'entries') WITH ORDINALITY p(r,i);
  DELETE FROM sport.standings WHERE club_id=c AND season=y;
  INSERT INTO sport.standings
    SELECT c,y,key,i,(r->>'position')::int,r->>'name',(r->>'played')::int,(r->>'won')::int,
      (r->>'lost')::int,(r->>'for')::int,(r->>'against')::int,(r->>'points')::int,r->>'club',r->>'badge'
    FROM jsonb_each(doc->'stages') z(key,v)
    CROSS JOIN LATERAL jsonb_array_elements(v->'table') WITH ORDINALITY p(r,i);
  INSERT INTO sport.standing_totals
    SELECT c,y,key,i,(b->>'games')::int,(b->>'points')::int,(b->>'rebounds')::int,(b->>'assists')::int,
      (b->>'steals')::int,(b->>'turnovers')::int,(b->>'blocks')::int,(b->>'rating')::int,
      (b->'two'->>0)::int,(b->'two'->>1)::int,(b->'three'->>0)::int,(b->'three'->>1)::int,
      (b->'free'->>0)::int,(b->'free'->>1)::int
    FROM jsonb_each(doc->'stages') z(key,v)
    CROSS JOIN LATERAL jsonb_array_elements(v->'table') WITH ORDINALITY p(r,i)
    CROSS JOIN LATERAL (SELECT r->'totals' b) t WHERE r?'totals';
  IF EXISTS(SELECT 1 FROM sport.games g WHERE club_id=c AND season=y AND home_points IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(doc->'games') j
      WHERE j->>'id'=g.game_id AND j->'score'->>0 IS NOT NULL))
    THEN RAISE EXCEPTION 'Falta un resultado anterior'; END IF;
  INSERT INTO sport.games
    SELECT c,y,g->>'id',g->>'stage',i,(g->>'day')::date,nullif(g->>'hour','')::time,
      g->>'home',g->>'away',(g->'score'->>0)::int,(g->'score'->>1)::int,
      g->>'venue',g->>'town',g->>'round',g->>'status',g->>'source',(g->>'archived')::boolean
    FROM jsonb_array_elements(doc->'games') WITH ORDINALITY z(g,i)
    ON CONFLICT(club_id,season,game_id) DO UPDATE SET stage_id=excluded.stage_id,ordinal=excluded.ordinal,
      game_day=excluded.game_day,tipoff=excluded.tipoff,home=excluded.home,away=excluded.away,
      home_points=excluded.home_points,away_points=excluded.away_points,venue=excluded.venue,town=excluded.town,
      round_label=excluded.round_label,status=excluded.status,source=excluded.source,archived=excluded.archived;
  IF EXISTS(SELECT 1 FROM jsonb_array_elements(doc->'games') g
    WHERE coalesce(g->>'homeId','')='' AND coalesce(g->>'awayId','')='')
    THEN RAISE EXCEPTION 'Partido sin equipo del club'; END IF;
  DELETE FROM sport.team_games t WHERE club_id=c AND season=y AND NOT EXISTS (
    SELECT 1 FROM jsonb_array_elements(doc->'games') g WHERE g->>'id'=t.game_id AND t.team_id IN(g->>'homeId',g->>'awayId'));
  INSERT INTO sport.team_games
    SELECT c,y,g->>'id',team,local,(g->>'id') ||
       CASE WHEN g->>'homeId'<>'' AND g->>'awayId'<>'' THEN '@'||team ELSE '' END
    FROM jsonb_array_elements(doc->'games') g
    CROSS JOIN LATERAL (VALUES (g->>'homeId',true),(g->>'awayId',false)) AS sides(team,local)
    WHERE team<>'' ON CONFLICT(club_id,season,game_id,team_id)
    DO UPDATE SET at_home=excluded.at_home,report_key=excluded.report_key;
  DELETE FROM sport.games t WHERE club_id=c AND season=y AND NOT EXISTS (
    SELECT 1 FROM jsonb_array_elements(doc->'games') g WHERE g->>'id'=t.game_id);
  DELETE FROM sport.stages WHERE club_id=c AND season=y AND NOT (doc->'stages' ? stage_id);
  DELETE FROM sport.competitions WHERE club_id=c AND season=y AND NOT (doc->'competitions' ? competition_id);
  DELETE FROM sport.teams WHERE club_id=c AND season=y AND NOT (doc->'teams' ? team_id);
  IF doc IS DISTINCT FROM (SELECT data FROM sport.calendar_feed WHERE club_id=c AND season=y)
    THEN RAISE EXCEPTION 'La transformación alteraría el calendario'; END IF;
  RETURN true;
END
$$;
