import {fields,emailPattern} from '../club-fields.mjs';
import {playerStats} from '../domain.mjs';
import {mapping,consolidate} from '../identity.mjs';
import {sheetGames,sheetKey} from './report.mjs';
import {readLinks} from './links.mjs';
import {club} from './sport.mjs';

const list=v=>(v||'').split(',').map(s=>s.trim().toLowerCase()).filter(Boolean);
export function fixedRole(email,env){
  if(!email)return '';
  const owners=list(env.CLUB_EDITOR_EMAIL);
  const leadership=list(env.CLUB_DIRECTOR_EMAIL);
  // Solo la primera cuenta de instalación dirige el portal si no hay dirección explícita.
  if((leadership.length?leadership:owners.slice(0,1)).includes(email))return 'direction';
  if(owners.includes(email))return 'sport';
  if(list(env.CLUB_NEWS_EDITORS).includes(email))return 'communication';
  if(list(env.CLUB_POSTER_EDITORS).includes(email))return 'art';
  return '';
}
export function capabilities(email,env,grant){
  if(!email)return null;
  const fixed=fixedRole(email,env);
  const role=fixed||grant?.role;
  if(!['direction','sport','office','communication','coach','art'].includes(role))return null;
  const manage=role==='direction',editor=list(env.CLUB_EDITOR_EMAIL).includes(email);
  const publisher=editor||manage||role==='communication';
  const sections=manage?Object.keys(fields):role==='office'?['shop','members','campus','docs']:
    role==='communication'?['club','school','archive','partners','campus']:[];
  const teams=role==='coach'?grant.teams:[];
  return {role,editor,publisher,posters:publisher||['coach','art'].includes(role),manage,sections,teams,
    admin:!!(manage||sections.length||publisher||teams.length)};
}

export async function grants(db,email,env){
  const rows=await db`SELECT account,role,teams,revision FROM club_grants ORDER BY account`;
  return rows.filter(r=>!fixedRole(r.account,env)).map(r=>({...r,self:r.account===email}));
}
export async function changeGrant(sql,actor,env,cmd,calendar){
  const {account,role,teams,revision}=cmd||{};
  if(typeof account!=='string'||account!==account.trim().toLowerCase()||!emailPattern.test(account)||account.length>254||
    !Number.isSafeInteger(revision)||revision<0||!['direction','office','communication','coach','art','none'].includes(role)||
    !Array.isArray(teams)||teams.length>60||new Set(teams).size!==teams.length||
    (role==='coach'?!teams.length:teams.length>0)||role==='none'&&!revision||
    teams.some(id=>typeof id!=='string'||!Object.hasOwn(calendar.teams,id)||!sheetGames(calendar,id).length))return 422;
  if(actor===account||fixedRole(account,env))return 403;
  return sql.begin(async db=>{
    const changed=revision===0?
      await db`INSERT INTO club_grants(account,role,teams,revision,changed_by) VALUES
        (${account},${role},${teams},1,${actor}) ON CONFLICT DO NOTHING RETURNING revision`:
      await db`UPDATE club_grants SET role=${role},teams=${teams},changed_by=${actor},changed_at=now(),
        revision=revision+1 WHERE account=${account} AND revision=${revision} RETURNING revision`;
    if(!changed.length)return 409;
    await db`DELETE FROM club_sessions WHERE account=${account}`;
    return 200;
  });
}

// El cuerpo técnico recibe totales agregados de su plantilla. Sin ficheros ni actas originales.
export async function teamSummary(sql,calendar,id){
  const keys=sheetGames(calendar,id).map(g=>sheetKey(g,id));
  if(!keys.length)return {games:0,players:[]};
  const rows=await sql`SELECT report_key AS id,data->'players' AS players FROM sport.report_feed
    WHERE club_id=${club} AND season=${calendar.season} AND team_id=${id} AND report_key IN ${sql(keys)}`;
  const identity=await readLinks(sql,calendar.season,id);
  const stats=playerStats(consolidate(rows,mapping(rows,identity.links)));
  return {games:rows.length,players:stats.map(({name,pj,points,fouls,avg,started,max})=>({name,pj,points,fouls,avg,started,max}))};
}
