import {publicFriendly} from '../friendlies.mjs';
import {currentSeason,seasonList} from '../seasons.mjs';
// Solo el servidor elige el club y la temporada. Ninguna cabecera o argumento de la URL los modifica.
export const club='ointxe';
export const season=currentSeason;
export async function readCalendar(db,year=season){
  const [row]=await db`SELECT data FROM sport.calendar_feed WHERE club_id=${club} AND season=${year}`;
  if(!row)throw Error('Temporada no disponible');
  return row.data;
}
// Solo para la agenda pública. Las actas, los balances y las clasificaciones leen readCalendar.
export async function readAgenda(db,year=season){
  const [row]=await db`SELECT c.data,f.games AS friendlies FROM sport.calendar_feed c
    LEFT JOIN sport.friendly_feed f USING(club_id,season)
    WHERE c.club_id=${club} AND c.season=${year}`;
  if(!row)throw Error('Temporada no disponible');
  return row.friendlies?{...row.data,friendlies:row.friendlies}:row.data;
}
export async function publishFriendlies(db,data,weeks){
  if(!weeks||typeof weeks!=='object'||Array.isArray(weeks)||Object.keys(weeks).length>2||
    !Object.entries(weeks).every(([day,w])=>/^\d{4}-\d\d-\d\d$/.test(day)&&typeof w?.complete==='boolean'&&
      Array.isArray(w.games)&&w.games.every(g=>publicFriendly({...g,cancelled:false})&&Object.hasOwn(data.teams,g.team))))
    throw Error('Jornada complementaria inválida');
  await db`SELECT sport.put_friendlies(${club},${season},${data.updated},${db.json(weeks)})`;
}
export async function publishCalendar(db,data){
  if(data.season!==season)throw Error('Temporada no autorizada');
  const [{updated}]=await db`SELECT sport.put_calendar(${club},${db.json(data)}) AS updated`;
  return updated;
}

export async function putReport(db,year,key,report,expected){
  const [{revision}]=await db`SELECT sport.put_report(${club},${year},${key},${db.json(report)},${expected}) AS revision`;
  return revision;
}

export async function editReport(db,year,key,expected,changes,feb=false){
  let doc={...changes,periods:[]};
  if(expected>0){
    const [old]=await db`SELECT data FROM sport.report_feed WHERE club_id=${club}
      AND season=${year} AND report_key=${key} AND revision=${expected}`;
    if(!old)return null;
    if(feb)for(const p of changes.players){
      const line=old.data.players.find(q=>q.number===p.number&&q.name===p.name);
      if(line?.box&&Object.keys(p).every(k=>p[k]===line[k]))p.box=line.box;
    }
    doc={...old.data,...changes,automatic:false};
  }
  const revision=await putReport(db,year,key,doc,expected);
  return revision?{revision,...doc}:null;
}

// Solo tras comprobar la sesión de actas. Limitar el cruce a las personas de esta plantilla.
export async function careers(db,year,team){
  return db`WITH chosen AS MATERIALIZED (
    SELECT player_id,array_agg(name_key) AS names FROM sport.resolved_roster
    WHERE club_id=${club} AND season=${year} AND team_id=${team} AND NOT paused GROUP BY player_id
  ), lines AS MATERIALIZED (
    SELECT a.season,a.team_id,a.game_id,a.player_id,a.display_name,a.played,a.points,a.origin,a.disputed
    FROM sport.appearances a
    WHERE a.club_id=${club} AND a.season IN ${db(seasonList)}
  ), sheets AS (
    SELECT season,team_id,game_id,
      bool_or(origin='hand' OR player_id IS NULL OR played IS NULL) AS partial
    FROM lines WHERE NOT disputed GROUP BY 1,2,3
  ), schedule AS MATERIALIZED (
    SELECT g.season,tg.team_id,g.game_id,g.game_day,s.kind='cup' AS cup,
      CASE WHEN tg.at_home THEN g.away ELSE g.home END AS opponent,
      f.game_id IS NOT NULL AS included,coalesce(f.partial,false) AS partial
    FROM sport.games g JOIN sport.team_games tg USING(club_id,season,game_id)
    JOIN sport.stages s USING(club_id,season,stage_id)
    JOIN sport.teams t USING(club_id,season,team_id)
    LEFT JOIN sheets f USING(season,team_id,game_id)
    WHERE g.club_id=${club} AND g.season IN ${db(seasonList)}
      AND g.home_points IS NOT NULL AND g.archived IS NOT TRUE AND t.category !~* '3x3'
  ), coverage AS (
    SELECT season,team_id,cup,count(*) AS total,count(*) FILTER(WHERE included) AS included,
      count(*) FILTER(WHERE partial) AS partial
    FROM schedule GROUP BY 1,2,3
  ), appearances AS (
    SELECT a.*,s.game_day,s.opponent,s.cup
    FROM lines a JOIN chosen USING(player_id) JOIN schedule s USING(season,team_id,game_id)
    WHERE NOT a.disputed AND a.played IS DISTINCT FROM false
  ), stats AS (
    SELECT player_id,display_name,season,team_id,count(*) AS games,sum(points) AS points,
      round(avg(points),2) AS average,max(points) AS high,
      (array_agg(game_day ORDER BY points DESC,game_day,game_id))[1] AS peak_day,
      (array_agg(opponent ORDER BY points DESC,game_day,game_id))[1] AS opponent,
      count(*) FILTER(WHERE cup) AS cup_games,coalesce(sum(points) FILTER(WHERE cup),0) AS cup_points
    FROM appearances GROUP BY 1,2,3,4
  ), counts AS (
    SELECT season,team_id,sum(total) AS total,sum(included) AS included,sum(partial) AS partial,
      coalesce(sum(total) FILTER(WHERE cup),0) AS cup_total,
      coalesce(sum(included) FILTER(WHERE cup),0) AS cup_included,
      coalesce(sum(partial) FILTER(WHERE cup),0) AS cup_partial
    FROM coverage GROUP BY 1,2
  )
  SELECT c.player_id AS id,c.names,p.display_name AS name,
    jsonb_agg(jsonb_build_object('season',p.season,'team',p.team_id,'label',t.name,
      'category',t.category,'games',p.games,'points',p.points,'average',p.average,
      'high',p.high,'day',p.peak_day,'opponent',p.opponent,
      'total',n.total,'included',n.included,'partial',n.partial,
      'cup',jsonb_build_object('games',p.cup_games,'points',p.cup_points,
        'included',n.cup_included,'total',n.cup_total,'partial',n.cup_partial))
      ORDER BY p.season DESC,p.games DESC,p.team_id) AS stages
  FROM chosen c JOIN stats p USING(player_id) JOIN counts n USING(season,team_id)
  JOIN sport.teams t ON t.club_id=${club} AND (t.season,t.team_id)=(p.season,p.team_id)
  GROUP BY c.player_id,c.names,p.display_name`;
}

// Solo se consulta desde la ruta de actas con perfil de edición.
// La marca se limita a partidos identificados y no impugnados en el archivo.
export function clubPeaks(db){
  return db`WITH candidates AS (
    SELECT a.season,a.team_id AS team,t.name AS label,a.display_name AS name,
      a.game_day::text AS day,a.points,CASE WHEN tg.at_home THEN g.away ELSE g.home END AS opponent,
      rank() OVER(PARTITION BY a.season ORDER BY a.points DESC) AS position
    FROM sport.appearances a JOIN sport.games g USING(club_id,season,game_id)
    JOIN sport.team_games tg USING(club_id,season,game_id,team_id)
    JOIN sport.teams t USING(club_id,season,team_id)
    WHERE a.club_id=${club} AND a.season IN ${db(seasonList)}
      AND a.player_id IS NOT NULL AND a.played IS DISTINCT FROM false AND a.points>0
      AND NOT a.disputed AND NOT a.paused AND g.archived IS NOT TRUE
      AND g.home_points IS NOT NULL AND t.category !~* '3x3'
    )
    SELECT season,team,label,name,day,points,opponent FROM candidates
    WHERE position=1 ORDER BY points DESC,season DESC,day,team,name`;
}
