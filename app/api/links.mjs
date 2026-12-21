import {sheetGames,sheetKey} from './report.mjs';
import {changeLinks} from '../identity.mjs';

export async function readLinks(db,key) {
  const [row]=await db`SELECT revision,links FROM club_player_links WHERE team_key=${key}`;
  return row||{revision:0,links:[]};
}
export function seasonTeam(calendar,team){return calendar.season+'@'+team;}

export async function updateLinks(sql,calendar,{team,from,to,revision}){
  if(typeof team!=='string'||!Object.hasOwn(calendar.teams,team)||
      !Number.isSafeInteger(revision)||revision<0)return {error:'Revisa los nombres',status:422};
  const ids=sheetGames(calendar,team).map(g=>sheetKey(g,team));
  if(!ids.length)return {error:'Revisa los nombres',status:422};
  const key=seasonTeam(calendar,team);
  return sql.begin(async db=>{
    const stale={error:'Las equivalencias han cambiado. Recarga antes de editar.',status:409};
    const old=await readLinks(db,key);
    if(old.revision!==revision)return stale;
    const reports=await db`SELECT r.game_id AS id,r.data->'players' AS players,
      r.data->>'origin' AS origin,(r.data->>'verified')::boolean AS verified
      FROM club_reports r LEFT JOIN club_sheet_checks c USING(game_id) WHERE r.game_id IN ${db(ids)}
      AND c.meta->>'conflict' IS DISTINCT FROM r.revision::text`;
    let links;
    try{links=changeLinks(reports,old.links,from,to);}
    catch(e){return {error:e.message,status:422};}
    const [row]=revision===0
      ? await db`INSERT INTO club_player_links (team_key,links,revision) VALUES (${key},${db.json(links)},1)
         ON CONFLICT DO NOTHING RETURNING revision,links`
      : await db`UPDATE club_player_links SET links=${db.json(links)},revision=revision+1,updated_at=now()
         WHERE team_key=${key} AND revision=${revision} RETURNING revision,links`;
    return row||stale;
  });
}
