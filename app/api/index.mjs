import {archives,archivePath,seasonList} from '../seasons.mjs';
import {paper} from '../pencil.mjs';
import {updateLinks} from './links.mjs';
import postgres from 'postgres';
import { timingSafeEqual, createPublicKey, verify } from 'node:crypto';
import { clubOrigin, checkGrant } from '../bridge.mjs';
import { acceptsCalendar, retainSuspensions } from './calendar.mjs';
import { reportData, sheetKey, sheetTeam } from './report.mjs';
import { plan,receive,teamBoard } from './ingest.mjs';
import {newsRows,writeNews} from './news.mjs';
import {registerRun} from './operations.mjs';
import {makeBackup} from './backup.mjs';
import {club,season,readCalendar,readAgenda,publishFriendlies,publishCalendar,editReport,careers,clubPeaks} from './sport.mjs';

export const sql = postgres(process.env.DATABASE_URL,{database:'ointxe',max:2,idle_timeout:15,connect_timeout:10,prepare:false});
const reply = (data,status=200) => Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
const deny = () => reply({error:'Acceso restringido'},403);
function internal(request) {
  const expected=process.env.CLUB_API_KEY;
  if (!expected || expected.length<32) return false;
  const a=Buffer.from(request.headers.get('authorization')||''), b=Buffer.from('Bearer '+expected);
  return a.length===b.length && timingSafeEqual(a,b);
}

// Solo el flujo identificado, desde la rama principal, puede renovar los resultados públicos.
async function validWorkflow(req,audience='ointxe-calendar') {
  const issuer='https://token.actions.githubusercontent.com';
  const parse=part=>JSON.parse(Buffer.from(part,'base64url'));
  try {
    const token=req.headers.get('authorization')?.match(/^Bearer ([\w.\-]+)$/)?.[1];
    if (!token || token.length>12000) return false;
    const [header,body,signature,extra]=token.split('.');
    const meta=parse(header), claims=parse(body), now=Date.now()/1000;
    if (extra!==undefined || meta.alg!=='RS256' || claims.iss!==issuer || claims.aud!==audience ||
        !(claims.nbf<=now+10 && claims.exp>now) || claims.repository!=='bmadina-birt/ointxe' ||
        claims.ref!=='refs/heads/main' || !['schedule','workflow_dispatch','push'].includes(claims.event_name) ||
        claims.workflow_ref!=='bmadina-birt/ointxe/.github/workflows/agenda.yml@refs/heads/main') return false;
    const {keys}=await (await fetch(issuer+'/.well-known/jwks',{redirect:'error'})).json();
    const jwk=keys.find(key=>key.kid===meta.kid && key.kty==='RSA');
    return !!jwk && verify('RSA-SHA256',Buffer.from(header+'.'+body),createPublicKey({key:jwk,format:'jwk'}),Buffer.from(signature,'base64url')) && claims;
  } catch {return false;}
}
export {season};
export const calendar=()=>readCalendar(sql);

export async function route(req,principal=null,db=sql) {
  const {pathname}=new URL(req.url);
  if (pathname==='/health') {
    const [{total}]=await db`SELECT count(*)::int AS total FROM sport.games WHERE club_id=${club} AND season=${season}`;
    return reply({total});
  }
  if (pathname==='/agenda' && req.method==='GET') return reply(await readAgenda(db));
  const past=archivePath(pathname);
  if (past && req.method==='GET') return reply(await readAgenda(db,past));
  if (pathname==='/sync' && req.method==='POST') {
    if (!await validWorkflow(req)) return deny();
    const {_friendlies,...calendar}=await req.json();
    const old=await readCalendar(db), data=retainSuspensions(old,calendar);
    if (!acceptsCalendar(old,data))return reply({error:'La agenda está incompleta'},422);
    const updated=await publishCalendar(db,data);
    let extra=true;
    if(_friendlies){
      try{await publishFriendlies(db,data,_friendlies);}catch{extra=false;}
    }
    return reply({total:data.games.length,updated,extra});
  }
  if(pathname==='/sheets/backup'&&req.method==='POST'){
    if(!await validWorkflow(req,'ointxe-backup'))return deny();
    return makeBackup(db);
  }
  if (['/sheets/plan','/sheets/batch','/sheets/status'].includes(pathname) && req.method==='POST') {
    if(req.headers.get('x-club-id')!==club||req.headers.get('x-club-season')!==season)return deny();
    const claims=await validWorkflow(req,'ointxe-sheets');
    if(!claims)return deny();
    if(pathname==='/sheets/status'){
      if(+req.headers.get('content-length')>1200||!req.headers.get('content-type')?.startsWith('application/json'))return deny();
      const raw=await req.text();
      if(raw.length>1200||!await registerRun(db,claims,JSON.parse(raw)))return reply({},422);
      return reply({ok:true});
    }
    const data=await readCalendar(db);
    if(pathname.endsWith('/plan')){
      const checks=await db`SELECT report_key AS id,meta,checked_at AS checked FROM sport.check_feed
        WHERE club_id=${club} AND season=${season}`;
      return reply(plan(data,checks));
    }
    if(!req.headers.get('content-type')?.startsWith('application/json')||Number(req.headers.get('content-length'))>280000)return deny();
    try {return reply(await receive(db,data,await req.json()));}
    catch(e){return reply({error:'Lote no procesado'},e.code?503:422);}
  }
  if (!['/actas','/edicion','/noticias'].includes(pathname)) return reply({},404);
  if(!['GET','PUT'].includes(req.method)||pathname==='/noticias'&&req.method!=='GET')return reply({},405);
  // El principal solo puede fijarlo la función del portal, tras comprobar la sesión.
  const fromServer=principal ? (pathname==='/actas'?principal.editor:pathname==='/edicion'?principal.publisher:false) : internal(req);
  if(principal&&!fromServer)return deny();
  if (!fromServer && (!req.headers.has('x-club-pass')||req.headers.get('origin')!==clubOrigin)) return deny();
  const team=pathname==='/actas'&&req.method==='GET'?new URL(req.url).searchParams.get('team')||'':'';
  const limit=pathname==='/edicion'?98000:32768;
  let raw=team;
  if (req.method==='PUT') {
    if (!req.headers.get('content-type')?.startsWith('application/json') || Number(req.headers.get('content-length'))>limit) return deny();
    // Limitar también los envíos sin Content-Length antes de verificar la firma.
    const reader=req.body?.getReader();
    if(!reader)return deny();
    const decoder=new TextDecoder('utf-8',{fatal:true});
    let size=0;
    for(;;) {
      const {value,done}=await reader.read();
      if(done)break;
      size+=value.byteLength;
      if(size>limit){await reader.cancel();return reply({},413);}
      raw+=decoder.decode(value,{stream:true});
    }
    raw+=decoder.decode();
  }
  if (!fromServer && !await checkGrant(req,process.env.CLUB_TRANSFER_KEY,raw))return deny();
  if(pathname!=='/actas'){
    if(req.method==='GET')return reply(await newsRows(db,pathname==='/edicion'));
    let command;
    try{command=JSON.parse(raw);}catch{return reply({},400);}
    const result=await writeNews(db,command,await readCalendar(db));
    return reply(result,result.status||200);
  }
  if (req.method==='GET') {
    const years=team?await db`SELECT season FROM sport.teams WHERE club_id=${club}
      AND team_id=${team} AND season IN ${db(seasonList)} LIMIT 2`:[{season}];
    if(years.length!==1)return reply({},404);
    const seasonData=await readCalendar(db,years[0].season);
    const chosen=team||Object.keys(seasonData.teams).find(id=>seasonData.teams[id].pilot);
    const board=await teamBoard(db,seasonData,chosen);
    if(!board)return reply({},404);
    if(team&&principal?.editor){
      [board.careers,board.peaks]=await Promise.all([careers(db,seasonData.season,team),clubPeaks(db)]);
    }
    return reply(team?board:board.reports);
  }
  if (req.method!=='PUT') return reply({},405);
  let body;
  try {body=JSON.parse(raw);} catch {return reply({},400);}
  let changes;
  const historical=Object.hasOwn(body||{},'season');
  if(historical&&(!archives.includes(body.season)||!principal?.manage||!principal.editor||
    !body.team||body.action))return deny();
  const year=historical?body.season:season;
  const publicData=await readCalendar(db,year);
  if(body?.action==='identity'){
    const result=await updateLinks(db,publicData,body);
    return reply(result,result.status||200);
  }
  try {changes=reportData({...body,machine:false},publicData);} catch(e) {return reply({error:e.message},422);}
  const game=publicData.games.find(g=>g.id===body.id);
  const target=sheetTeam(game,publicData,body.team), key=sheetKey(game,target);
  changes.team=target;
  if(historical){
    // Solo se puede completar un hueco o rectificar una ficha introducida a mano.
    // La escritura comprueba la misma revisión para evitar carreras con la importación.
    if(body.revision!==0){
      const [old]=await db`SELECT origin FROM sport.reports WHERE club_id=${club}
        AND season=${year} AND game_id=${game.id} AND team_id=${target} AND revision=${body.revision}`;
      if(old?.origin!=='manual')return deny();
    }
    changes.origin='manual';
  }else if(body.revision===0){
    const [check]=await db`SELECT status,source FROM sport.sheet_checks
      WHERE club_id=${club} AND season=${season} AND game_id=${game.id} AND team_id=${target}`;
    changes.origin=paper(check)?'hand':'manual';
  }
  const saved=await editReport(db,year,key,body.revision,changes,game.stage==='2026-feb-lf2-b');
  if(!saved)return reply({error:'El acta ha cambiado. Recarga antes de editar.'},409);
  return reply({id:body.id,...saved});
}
export default {async fetch(req) {
  const path=new URL(req.url).pathname;
  const allowed=req.headers.get('origin')===clubOrigin && ['/actas','/agenda','/edicion','/noticias'].includes(path);
  const preflight=req.method==='OPTIONS';
  let response;
  try {
    response=preflight?(allowed?new Response(null,{status:204}):deny()):await route(req);
  } catch {response=reply({error:'Servicio temporalmente no disponible'},503);}
  if(allowed) {
    response.headers.set('Access-Control-Allow-Origin',clubOrigin);
    response.headers.set('Vary','Origin');
    if(preflight) {
      response.headers.set('Access-Control-Allow-Methods',path==='/agenda'?'GET':'GET, PUT');
      response.headers.set('Access-Control-Allow-Headers','Content-Type, X-Club-Pass');
      response.headers.set('Access-Control-Max-Age','600');
    }
  }
  return response;
}};
