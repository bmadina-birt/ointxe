import {createHash} from 'node:crypto';
import {sheetTeam,reportData,sheetGames,sheetScore} from './report.mjs';

const sha=value=>createHash('sha256').update(value).digest('hex');
const key=g=>sha(JSON.stringify([g.stage,g.homeId,g.awayId,g.home,g.away,g.day,g.score,...(sheetScore(g)===g.score?[]:[sheetScore(g)])]));
const sourcePattern=/^https:\/\/www\.afedegi\.com\/baloncesto\/uploads\/actas\/baloncesto\/[\w./%-]+\.(pdf|jpg|jpeg|png)$/i;
const statuses=['pdf','photo','scan','missing','date','teams','score','format','unavailable','invalid'];
const brief=s=>typeof s==='string' && /^[\x20-\x7e]{1,180}$/.test(s)?s:'';

export function plan(calendar,checks){
  const previous=new Map(checks.map(r=>[r.id,r]));
  return calendar.games.flatMap(g=>{
    const team=sheetTeam(g,calendar);
    if(!g.score||!team)return [];
    const {id,stage,day,home,away}=g;
    const score=sheetScore(g);
    const c=previous.get(id), state=c?.meta, stamp=key(g);
    // El lector solo recibe el calendario, huellas y validadores, nunca las fichas privadas.
    const last=state?.stamp===stamp?{status:state.status,hash:state.hash,link:sha(state.source),
      etag:state.etag,modified:state.modified,version:state.version,checked:c.checked}:null;
    return [{id,team,stage,day,home,away,score,side:g.homeId===team?'home':'away',stamp,last}];
  });
}

export function inspect(item,calendar) {
  const g=calendar.games.find(g=>g.id===item.id);
  const team=g?.score&&sheetTeam(g,calendar);
  if(!team||item.stamp!==key(g)||item.team!==team)throw Error('partido');
  const {status,source,hash,version}=item;
  if(!statuses.includes(status)||typeof source!=='string'||source.length>600||
    (source&&(!sourcePattern.test(source)||source.includes('..')||/%2[ef]/i.test(source)))||
    (!source&&!['missing','unavailable'].includes(status))||!Number.isSafeInteger(version))throw Error('origen');
  if(hash&&!/^[a-f0-9]{64}$/.test(hash))throw Error('huella');
  const meta={stamp:item.stamp,status,source,hash:hash||'',etag:brief(item.etag),
    modified:brief(item.modified),version};
  if(item.unchanged===true)return {meta,unchanged:true};
  if(status!=='pdf')return {meta};
  if(!/\.pdf$/i.test(source)||!hash)throw Error('documento');
  // Una hoja incoherente queda en la cola, sin impedir la importación de las demás.
  try{
    const {periods,players}=item;
    if(!Array.isArray(periods)||![4,5].includes(periods.length)||
      !periods.every(pair=>Array.isArray(pair)&&pair.length===2&&pair.every(p=>Number.isSafeInteger(p)&&p>=0))||
      !sheetScore(g).every((v,i)=>periods.reduce((sum,p)=>sum+p[i],0)===v))throw Error('parciales');
    const clean=reportData({id:g.id,team,revision:0,players,verified:true},calendar);
    if(clean.players.some(p=>p.played===null)||
      (!clean.players.every(p=>p.started===null)&&clean.players.filter(p=>p.started).length!==5))
      throw Error('participación');
    return {meta,report:{origin:'digital',team,players:clean.players,verified:false,source,periods,automatic:true,hash}};
  }catch{return {meta:{...meta,status:'invalid'}};}
}

export async function receive(sql,calendar,items){
  if(!Array.isArray(items)||!items.length||items.length>10||new Set(items.map(i=>i.id)).size!==items.length)
    throw Error('lote');
  const entries=items.map(i=>({id:i.id,...inspect(i,calendar)}));
  return sql.begin(async db=>{
    const result={saved:0,pending:0,kept:0};
    for(const {id,meta,report,unchanged} of entries){
      const [old]=await db`SELECT meta FROM club_sheet_checks WHERE game_id=${id} FOR UPDATE`;
      if(unchanged){
        if(old&&old.meta.hash===meta.hash&&old.meta.stamp===meta.stamp&&old.meta.source===meta.source){
          await db`UPDATE club_sheet_checks SET checked_at=now() WHERE game_id=${id}`;
        }
        result.kept++;
        continue;
      }
      if(meta.status==='unavailable' && old?.meta.source && !meta.source)meta.source=old.meta.source;
      const [saved]=await db`SELECT revision,data->>'hash' AS hash,data->>'origin' AS origin,
        data->>'automatic' AS automatic,data->>'verified' AS verified FROM club_reports WHERE game_id=${id} FOR UPDATE`;
      let written=false;
      if(report&&!saved){
        const r=await db`INSERT INTO club_reports (game_id,data) VALUES (${id},${db.json(report)}) ON CONFLICT DO NOTHING RETURNING revision`;
        written=r.length>0;
      }else if(report&&saved?.automatic==='true'&&saved.verified==='false'&&saved.hash!==meta.hash){
        await db`UPDATE club_reports SET data=${db.json(report)},revision=revision+1,updated_at=now() WHERE game_id=${id}`;
        written=true;
      }
      // Ni el piloto ni una versión editada se sustituyen. Avisar de cambios de documento.
      if(saved&&!written){
        const changed=old && (old.meta.source!==meta.source||old.meta.stamp!==meta.stamp||
          (meta.hash && old.meta.hash && meta.hash!==old.meta.hash));
        if((changed||old?.meta.conflict===saved.revision)&&meta.status!=='unavailable')meta.conflict=saved.revision;
        if(meta.status==='unavailable'&&old?.meta.conflict)meta.conflict=old.meta.conflict;
      }
      if(written)result.saved++;
      else if(saved)result.kept++;
      else result.pending++;
      await db`INSERT INTO club_sheet_checks (game_id,meta) VALUES (${id},${db.json(meta)})
        ON CONFLICT (game_id) DO UPDATE SET meta=EXCLUDED.meta,checked_at=now()`;
    }
    return result;
  });
}

export async function teamBoard(sql,calendar,team){
  const ids=sheetGames(calendar,team).map(g=>g.id);
  if(!ids.length)return null;
  const reports=await sql`SELECT game_id AS id,revision,data FROM club_reports WHERE game_id IN ${sql(ids)}`;
  const checks=await sql`SELECT game_id AS id,meta->>'source' AS source,meta->>'status' AS status,
    meta->>'conflict' AS conflict,checked_at AS checked FROM club_sheet_checks WHERE game_id IN ${sql(ids)}`;
  const totals=await sql`SELECT game_id AS id, data->>'verified' AS reviewed FROM club_reports`;
  return {team,checks,totals,reports:reports.map(({id,revision,data})=>{
    const {hash,automatic,...fields}=data;
    return {id,revision,...fields};
  })};
}
