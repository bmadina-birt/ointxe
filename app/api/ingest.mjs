import {cleanGuide,paper,scoreRows} from '../pencil.mjs';
import {readLinks,seasonTeam} from './links.mjs';
import {createHash} from 'node:crypto';
import {sheetTeam,sheetTeams,sheetKey,reportData,sheetGames,sheetScore} from './report.mjs';

const sha=value=>createHash('sha256').update(value).digest('hex');
const key=g=>sha(JSON.stringify([g.stage,g.homeId,g.awayId,g.home,g.away,g.day,g.score,...(sheetScore(g)===g.score?[]:[sheetScore(g)])]));
const sourcePattern=/^https:\/\/www\.afedegi\.com\/baloncesto\/uploads\/actas\/baloncesto\/[\w./%-]+\.(pdf|jpg|jpeg|png)$/i;
const basque=/^https:\/\/basketbasko\.com\/es\/match\/\?matchcalluuid=[a-f0-9-]{36}$/i;
const statuses=['pdf','feb','fvb','ocr','photo','scan','missing','date','teams','score','format','unavailable','invalid'];
const brief=s=>typeof s==='string' && /^[\x20-\x7e]{1,180}$/.test(s)?s:'';

export function plan(calendar,checks){
  const previous=new Map(checks.map(r=>[r.id,r]));
  return calendar.games.filter(g=>g.score).flatMap(g=>sheetTeams(g,calendar).map(team=>{
    const {id,stage,day,home,away}=g;
    const score=sheetScore(g);
    const c=previous.get(sheetKey(g,team)), state=c?.meta, stamp=key(g);
    // El lector solo recibe el calendario, huellas y validadores, nunca las fichas privadas.
    const last=state?.stamp===stamp?{status:state.status,hash:state.hash,link:sha(state.source),
      etag:state.etag,modified:state.modified,version:state.version,checked:c.checked}:null;
    const category=calendar.teams[team].category;
    const youth=/^mini/i.test(category)?6:/^infantil/i.test(category)?4:null;
    return {id,team,stage,day,home,away,score,youth,side:g.homeId===team?'home':'away',stamp,last};
  }));
}

export function inspect(item,calendar) {
  const g=calendar.games.find(g=>g.id===item.id);
  const team=g?.score&&sheetTeam(g,calendar,item.team);
  if(!team||item.stamp!==key(g)||item.team!==team)throw Error('partido');
  const {status,source,hash,version}=item;
  const feb=g.stage==='2026-feb-lf2-b',fvb=g.stage.startsWith('gis-29-620-');
  const validSource=feb?source==='https://baloncestoenvivo.feb.es/partido/'+g.id.slice(4):
    fvb?basque.test(source):sourcePattern.test(source);
  if(!statuses.includes(status)||typeof source!=='string'||source.length>600||
    (source&&(!validSource||source.includes('..')||/%2[ef]/i.test(source)))||
    (!source&&!['missing','unavailable','teams','score'].includes(status))||!Number.isSafeInteger(version))throw Error('origen');
  if(hash&&!/^[a-f0-9]{64}$/.test(hash))throw Error('huella');
  const meta={stamp:item.stamp,status,source,hash:hash||'',etag:brief(item.etag),
    modified:brief(item.modified),version};
  if(item.unchanged===true)return {meta,unchanged:true};
  if(version===5&&hash&&paper(meta)){
    const guide=cleanGuide(item.guide,sheetScore(g)[g.homeId===team?0:1],status==='photo');
    if(guide)meta.guide=guide;
    if(guide?.marks.length){
      const players=scoreRows(guide.marks,sheetScore(g)[g.homeId===team?0:1]);
      return {meta,report:{origin:'hand',team,players,verified:false,source,periods:[],automatic:true,hash}};
    }
  }
  if(!['pdf','feb','fvb'].includes(status))return {meta};
  if(status!==(feb?'feb':fvb?'fvb':'pdf')||(!feb&&!fvb&&!/\.pdf$/i.test(source))||!hash)throw Error('documento');
  // Una hoja incoherente queda en la cola, sin impedir la importación de las demás.
  try{
    const {periods,players}=item;
    const count=/^mini/i.test(calendar.teams[team].category)?6:4;
    // La imagen FVB aporta el tanteo acumulado. Se incluye tras comprobar la suma y el equipo.
    if(!Array.isArray(periods)||(fvb?periods.length!==0:(!(periods.length===count||periods.length===count+1)||
      !periods.every(pair=>Array.isArray(pair)&&pair.length===2&&pair.every(p=>Number.isSafeInteger(p)&&p>=0))||
      !sheetScore(g).every((v,i)=>periods.reduce((sum,p)=>sum+p[i],0)===v))))throw Error('parciales');
    const clean=reportData({id:g.id,team,revision:0,players,verified:true,machine:true},calendar);
    if(clean.players.some(p=>p.played===null)||
      (!clean.players.every(p=>p.started===null)&&clean.players.filter(p=>p.started).length!==5))
      throw Error('participación');
    if(feb)clean.players.forEach((p,i)=>{p.box=validatedBox(players[i].box,p);});
    return {meta,report:{origin:status==='pdf'?'digital':status,team,players:clean.players,verified:false,source,periods,automatic:true,hash}};
  }catch{return {meta:{...meta,status:'invalid'}};}
}

function validatedBox(box,p){
  const copy={};
  for(const key of ['seconds','ftAttempts','twoAttempts','threeAttempts','offensive','defensive','rebounds',
    'assists','steals','turnovers','blocks','against','received','rating','plusMinus']){
    const n=box[key];
    if(n===null&&key==='plusMinus'){copy[key]=null;continue;}
    if(!Number.isInteger(n)||n<(['rating','plusMinus'].includes(key)?-200:0)||n>(key==='seconds'?6000:200))throw Error('estadística FEB');
    copy[key]=n;
  }
  if(copy.offensive+copy.defensive!==copy.rebounds||copy.ftAttempts<p.free_throws||
     copy.twoAttempts<p.twos||copy.threeAttempts<p.threes)throw Error('estadística FEB');
  return copy;
}

export async function receive(sql,calendar,items){
  if(!Array.isArray(items)||!items.length||items.length>10||new Set(items.map(i=>JSON.stringify([i.id,i.team]))).size!==items.length)
    throw Error('lote');
  const entries=items.map(i=>{
    const entry=inspect(i,calendar);
    return {id:sheetKey(calendar.games.find(g=>g.id===i.id),i.team),...entry};
  });
  return sql.begin(async db=>{
    const result={saved:0,pending:0,kept:0};
    for(const {id,meta,report,unchanged} of entries){
      const [old]=await db`SELECT meta FROM club_sheet_checks WHERE game_id=${id} FOR UPDATE`;
      if(meta.status==='unavailable'&&old&&old.meta.status!=='unavailable'){
        result.kept++;
        continue;
      }
      if(unchanged){
        if(old&&old.meta.hash===meta.hash&&old.meta.stamp===meta.stamp&&old.meta.source===meta.source){
          await db`UPDATE club_sheet_checks SET checked_at=now() WHERE game_id=${id}`;
        }
        result.kept++;
        continue;
      }
      if(old?.meta.pencil&&paper(meta)&&meta.hash&&meta.hash===old.meta.hash&&
         meta.source===old.meta.source&&meta.stamp===old.meta.stamp)meta.pencil=old.meta.pencil;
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
  const mapping=new Map(sheetGames(calendar,team).map(g=>[sheetKey(g,team),g.id]));
  const ids=[...mapping.keys()];
  if(!ids.length)return null;
  const reports=await sql`SELECT game_id AS id,revision,data FROM club_reports WHERE game_id IN ${sql(ids)}`;
  const checks=await sql`SELECT game_id AS id,meta->>'source' AS source,meta->>'status' AS status,
    meta->>'conflict' AS conflict,meta->>'stamp' AS stamp,meta->'guide' AS guide,meta->'pencil' AS pencil,checked_at AS checked FROM club_sheet_checks WHERE game_id IN ${sql(ids)}`;
  const totals=await sql`SELECT game_id AS id, data->>'verified' AS reviewed FROM club_reports`;
  const identity=await readLinks(sql,seasonTeam(calendar,team));
  const visible=checks.map(({stamp,guide,pencil,...row})=>{
    const id=mapping.get(row.id);
    // El calendario puede haber cambiado antes de la siguiente ejecución del lector.
    const current=(guide||pencil)&&stamp===key(calendar.games.find(g=>g.id===id));
    return current?{...row,id,guide,pencil}:{...row,id};
  });
  return {team,identity,checks:visible,totals,reports:reports.map(({id,revision,data})=>{
    const {hash,automatic,...fields}=data;
    return {id:mapping.get(id),revision,...fields};
  })};
}
