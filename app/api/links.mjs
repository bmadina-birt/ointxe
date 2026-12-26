import {sheetGames,sheetKey} from './report.mjs';
import {changeLinks} from '../identity.mjs';
import {club} from './sport.mjs';

export async function readLinks(db,year,team) {
  const [row]=await db`SELECT revision,links FROM sport.link_feed
    WHERE club_id=${club} AND season=${year} AND team_id=${team}`;
  return row||{revision:0,links:[]};
}

export async function updateLinks(sql,calendar,{team,from,to,revision}){
  if(typeof team!=='string'||!Object.hasOwn(calendar.teams,team)||
      !Number.isSafeInteger(revision)||revision<0)return {error:'Revisa los nombres',status:422};
  const ids=sheetGames(calendar,team).map(g=>sheetKey(g,team));
  if(!ids.length)return {error:'Revisa los nombres',status:422};
  const y=calendar.season;
  return sql.begin(async db=>{
    const stale={error:'Las equivalencias han cambiado. Recarga antes de editar.',status:409};
    const old=await readLinks(db,y,team);
    if(old.revision!==revision)return stale;
    const reports=await db`SELECT r.report_key AS id,r.data->'players' AS players
      FROM sport.report_feed r LEFT JOIN sport.sheet_checks c USING(club_id,season,game_id,team_id)
      WHERE r.club_id=${club} AND r.season=${y} AND r.team_id=${team} AND r.report_key IN ${db(ids)}
      AND c.conflict IS DISTINCT FROM r.revision`;
    let links;
    try{links=changeLinks(reports,old.links,from,to);}
    catch(e){return {error:e.message,status:422};}
    const [row]=await db`SELECT sport.put_links(${club},${y},${team},${db.json(links)},${revision}) AS revision`;
    return row.revision?{revision:row.revision,links}:stale;
  });
}
