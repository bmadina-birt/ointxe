import {cleanGuide,paper,scoreRows} from '../pencil.mjs';
import {readLinks} from './links.mjs';
import {club,putReport} from './sport.mjs';
import {createHash} from 'node:crypto';
import {sheetTeam,sheetTeams,sheetKey,reportData,sheetGames,sheetScore} from './report.mjs';

const sha=value=>createHash('sha256').update(value).digest('hex');
const key=g=>sha(JSON.stringify([g.stage,g.homeId,g.awayId,g.home,g.away,g.day,g.score,...(sheetScore(g)===g.score?[]:[sheetScore(g)])]));
const sourcePattern=/^https:\/\/www\.afedegi\.com\/baloncesto\/uploads\/actas\/baloncesto\/[\w./%-]+\.(pdf|jpg|jpeg|png)$/i;
const basque=/^https:\/\/basketbasko\.com\/es\/match\/\?matchcalluuid=[a-f0-9-]{36}$/i;
const statuses=['pdf','feb','fvb','ocr','photo','scan','missing','date','teams','score','format','unavailable','invalid'];
const brief=s=>typeof s==='string' && /^[\x20-\x7e]{1,180}$/.test(s)?s:'';

// Las hipótesis de la red son material de cotejo privado, incluso si suman el marcador.
// Una fila guarda bloque, altura, dorsal, acumulado y las dos intensidades de la red.
export function draftGuide(input,goal,photo){
  const bands=cleanGuide({bands:input?.bands},goal,photo)?.bands||[];
  const result=bands.length?{bands,marks:[]}:null;
  const draft=input?.draft;
  if(!Number.isInteger(goal)||goal<1||goal>160||typeof draft?.reverse!=='boolean'||
    !Array.isArray(draft.rows)||!draft.rows.length||draft.rows.length>goal)return result;
  let previous=-1,score=0;
  const rows=[];
  for(const row of draft.rows){
    if(!Array.isArray(row)||row.length!==6)return result;
    const [block,y,shirt,total,a,b]=row;
    if(!Number.isInteger(block)||block<0||block>2||!Number.isInteger(y)||y<165||y>1130||
      block*1280+y<=previous||!(shirt===null||typeof shirt==='string'&&/^\d{1,2}$/.test(shirt))||
      !(total===null||Number.isInteger(total)&&total>score&&total<=Math.min(goal,99))||
      (shirt===null&&total===null)||![a,b].every(n=>Number.isInteger(n)&&n>=0&&n<=1000))return result;
    previous=block*1280+y;
    if(total!==null)score=total;
    rows.push([block,y,shirt,total,a,b]);
  }
  return {bands,marks:[],draft:{reverse:draft.reverse,rows}};
}


export function plan(calendar,checks){
  const previous=new Map(checks.map(r=>[r.id,r]));
  return calendar.games.filter(g=>g.score).flatMap(g=>sheetTeams(g,calendar).map(team=>{
    const {id,stage,day,home,away}=g;
    const score=sheetScore(g);
    const c=previous.get(sheetKey(g,team)), state=c?.meta, stamp=key(g);
    // El lector solo recibe el calendario, huellas y validadores, nunca las fichas privadas.
    const last=state?.stamp===stamp?{status:state.status,hash:state.hash,link:sha(state.source),
      etag:state.etag,modified:state.modified,
      // Una transcripción contrastada conserva su vigencia mientras coincidan foto y partido.
      version:state.version===5&&paper(state)&&(state.pencil?.length||state.guide?.marks?.length)?6:state.version,
      checked:c.checked}:null;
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
  const archive=calendar.season==='2024/25';
  const feb=g.stage==='2026-feb-lf2-b'||archive&&['2024-feb-lf2-b','2024-feb-tercera-aa'].includes(g.stage);
  const fvb=g.stage.startsWith('gis-29-620-')||archive&&g.stage.startsWith('gis-27-561-');
  const validSource=feb?source==='https://baloncestoenvivo.feb.es/partido/'+g.id.slice(4):
    fvb?basque.test(source):sourcePattern.test(source);
  if(!statuses.includes(status)||typeof source!=='string'||source.length>600||
    (source&&(!validSource||source.includes('..')||/%2[ef]/i.test(source)))||
    (!source&&!['missing','unavailable','teams','score'].includes(status))||!Number.isSafeInteger(version))throw Error('origen');
  if(hash&&!/^[a-f0-9]{64}$/.test(hash))throw Error('huella');
  const meta={stamp:item.stamp,status,source,hash:hash||'',etag:brief(item.etag),
    modified:brief(item.modified),version};
  if(item.unchanged===true)return {meta,unchanged:true};
  if(version===6&&hash&&paper(meta)){
    const guide=draftGuide(item.guide,sheetScore(g)[g.homeId===team?0:1],status==='photo');
    if(guide)meta.guide=guide;
    return {meta};
  }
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
  const y=calendar.season;
  return sql.begin(async db=>{
    const result={saved:0,pending:0,kept:0};
    for(const {id,meta,report,unchanged} of entries.sort((a,b)=>a.id.localeCompare(b.id))){
      const [slot]=await db`SELECT game_id,team_id FROM sport.team_games
        WHERE club_id=${club} AND season=${y} AND report_key=${id} FOR UPDATE`;
      if(!slot)throw Error('partido');
      const [old]=await db`SELECT meta FROM sport.check_feed
        WHERE club_id=${club} AND season=${y} AND report_key=${id}`;
      if(meta.status==='unavailable'&&old&&old.meta.status!=='unavailable'){
        result.kept++;
        continue;
      }
      if(unchanged){
        if(old&&old.meta.hash===meta.hash&&old.meta.stamp===meta.stamp&&old.meta.source===meta.source){
          await db`UPDATE sport.sheet_checks SET checked_at=now()
            WHERE club_id=${club} AND season=${y} AND game_id=${slot.game_id} AND team_id=${slot.team_id}`;
        }
        result.kept++;
        continue;
      }
      if(old?.meta.pencil&&paper(meta)&&meta.hash&&meta.hash===old.meta.hash&&
         meta.source===old.meta.source&&meta.stamp===old.meta.stamp)meta.pencil=old.meta.pencil;
      if(meta.status==='unavailable' && old?.meta.source && !meta.source)meta.source=old.meta.source;
      const [saved]=await db`SELECT revision,hash,automatic,verified FROM sport.reports
        WHERE club_id=${club} AND season=${y} AND game_id=${slot.game_id} AND team_id=${slot.team_id} FOR UPDATE`;
      let written=false;
      if(report&&(!saved||saved.automatic===true&&saved.verified===false&&saved.hash!==meta.hash)){
        written=!!await putReport(db,y,id,report,saved?.revision??0);
        if(!written)throw Error('Revisión simultánea');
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
      await db`SELECT sport.put_check(${club},${y},${id},${db.json(meta)})`;
    }
    return result;
  });
}

export async function teamBoard(sql,calendar,team){
  const mapping=new Map(sheetGames(calendar,team).map(g=>[sheetKey(g,team),g.id]));
  const ids=[...mapping.keys()];
  if(!ids.length)return null;
  const y=calendar.season;
  const reports=await sql`SELECT report_key AS id,revision,data FROM sport.report_feed
    WHERE club_id=${club} AND season=${y} AND team_id=${team} AND report_key IN ${sql(ids)}`;
  const checks=await sql`SELECT report_key AS id,source,status,conflict::text,stamp,guide - 'draft' AS guide,pencil,checked_at AS checked
    FROM sport.sheet_checks JOIN sport.team_games USING(club_id,season,game_id,team_id)
    WHERE club_id=${club} AND season=${y} AND team_id=${team} AND report_key IN ${sql(ids)}`;
  const totals=await sql`SELECT t.report_key AS id,r.verified::text AS reviewed,
      r.origin='hand' OR bool_or(s.name_key IS NULL OR s.played IS NULL) AS partial,
      q.conflict IS NOT DISTINCT FROM r.revision AS disputed
    FROM sport.reports r JOIN sport.team_games t USING(club_id,season,game_id,team_id)
    JOIN sport.player_game_stats s USING(club_id,season,game_id,team_id)
    LEFT JOIN sport.sheet_checks q USING(club_id,season,game_id,team_id)
    WHERE r.club_id=${club} AND r.season=${y}
    GROUP BY t.report_key,r.verified,r.origin,q.conflict,r.revision`;
  const identity=await readLinks(sql,y,team);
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
