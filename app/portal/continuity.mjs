import {currentSeason} from '../seasons.mjs';
import {createRemoteJWKSet,jwtVerify} from 'jose';
import {service} from '../bridge.mjs';
import {publicCalendar,headers} from '../demo/worker.mjs';

const issuer='https://token.actions.githubusercontent.com';
const keys=createRemoteJWKSet(new URL(issuer+'/.well-known/jwks'),{timeoutDuration:5000});
const repository='bmadina-birt/ointxe';
const agendaKey='continuity/v1/calendar.json';
const reviewKey='continuity/v1/review.json';
const privateJSON={contentType:'application/json',cacheControl:'private, no-store'};

// Permiso exclusivo de publicación de controles, separado de las actas y la copia cifrada.
export async function allowed(token,jwks=keys,audience='ointxe-continuity'){
  try{
    const {payload:p}=await jwtVerify(token,jwks,{
      algorithms:['RS256'],issuer,audience,maxTokenAge:'6m',clockTolerance:5,
      requiredClaims:['exp','iat','nbf']
    });
    return p.repository===repository&&String(p.repository_id)==='1476898409'&&String(p.repository_owner_id)==='67912572'&&
      p.ref==='refs/heads/main'&&['push','schedule','workflow_dispatch'].includes(p.event_name)&&
      p.workflow_ref===repository+'/.github/workflows/agenda.yml@refs/heads/main';
  }catch{return false;}
}

// Limitar el parte a los partidos que ya están en la agenda aceptada por Neon.
// Una consulta incompleta no resuelve una incidencia de la pasada anterior.
export function reconcile(calendar,report,previous){
  const pool=calendar.games.filter(g=>g.stage.startsWith('gis-29-620-')&&!g.archived&&
    !['suspended','cancelled','postponed'].includes(g.status));
  const checkedAt=calendar.updated;
  const times=report?.times||{};
  const scores=new Set(Array.isArray(report?.scores)?report.scores:[]);
  const unverified=new Set(Array.isArray(report?.unverified)?report.unverified:[]);
  const unmapped=Array.isArray(report?.unmapped)?report.unmapped:[];
  const missing=new Set(),conflicts=[];
  const old=new Map((previous?.season===calendar.season?previous.conflicts:[])?.map(v=>[v.id,v]));
  let checked=0;
  for(const g of pool){
    const value=times[g.id];
    if(unmapped.includes(g.stage))missing.add(g.stage);
    const last=old.get(g.id);
    if(last?.score&&unverified.has(g.id)||!Array.isArray(value)||value.length!==2||!value.every(v=>typeof v==='string')||
       !/^\d{4}-\d\d-\d\d$/.test(value[0])||!Number.isFinite(Date.parse(value[0]))||
       !/^([01]\d|2[0-3]):[0-5]\d$/.test(value[1])){
      if(last&&last.stage===g.stage&&last.day===g.day&&last.hour===g.hour&&
        last.home===g.home&&last.away===g.away&&last.result===(g.score||[]).join('-'))conflicts.push(last);
      continue;
    }
    checked++;
    const [day,hour]=value;
    const time=!g.score&&(day!==g.day||hour!==g.hour);
    const score=!!g.score&&scores.has(g.id);
    if(!time&&!score)continue;
    conflicts.push({id:g.id,stage:g.stage,home:g.home,away:g.away,day:g.day,hour:g.hour,
      result:(g.score||[]).join('-'),altDay:day,altHour:hour,score,checkedAt});
  }
  const total=pool.length;
  const incomplete=checked<total;
  return {season:calendar.season,updated:checkedAt,total,checked,conflicts,unmapped:[...missing],
    incompleteSince:incomplete?(previous?.season===calendar.season&&previous.incompleteSince||checkedAt):null};
}

export async function readReview(bucket){
  const object=await bucket?.get(reviewKey);
  return object?object.json():null;
}

async function replace(bucket,key,body,updated){
  const prior=await bucket.head(key);
  if(prior&&Date.parse(prior.customMetadata?.updated)>Date.parse(updated))return false;
  const onlyIf=prior?{etagMatches:prior.etag}:{etagDoesNotMatch:'*'};
  const stored=await bucket.put(key,body,{onlyIf,customMetadata:{updated},httpMetadata:privateJSON});
  return !!stored;
}

// El cliente no elige ni los datos públicos, ni la clave R2. Se copia el feed
// ya validado por el servidor, incluidas las suspensiones retenidas.
export async function refreshContinuity(bucket,input){
  const result=await fetch(service+'/agenda',{redirect:'error',headers:{Accept:'application/json'},
    signal:AbortSignal.timeout(10000)});
  if(!result.ok||!result.headers.get('content-type')?.includes('application/json'))return false;
  const raw=await result.arrayBuffer(),calendar=JSON.parse(new TextDecoder().decode(raw));
  if(!publicCalendar(calendar)||calendar.season!==input?.season||calendar.updated!==input?.updated)return false;
  const review=reconcile(calendar,input.review,await readReview(bucket));
  if(!await replace(bucket,agendaKey,raw,calendar.updated))return false;
  return replace(bucket,reviewKey,JSON.stringify(review),calendar.updated);
}

export async function publishReview(req,bucket,privateHeaders){
  const fail=status=>new Response(null,{status,headers:privateHeaders});
  const auth=req.headers.get('authorization')||'';
  if(req.method!=='POST'||req.headers.has('cookie')||req.headers.has('origin')||
    !/^Bearer [\w-]+\.[\w-]+\.[\w-]+$/.test(auth)||auth.length>12000)return fail(403);
  if(!bucket)return fail(503);
  if(req.headers.get('content-type')!=='application/json'||Number(req.headers.get('content-length'))>65536)return fail(400);
  if(!await allowed(auth.slice(7)))return fail(403);
  const raw=await req.text();
  if(raw.length>65536)return fail(413);
  const ok=await refreshContinuity(bucket,JSON.parse(raw));
  return ok?Response.json({ok:true},{headers:privateHeaders}):fail(503);
}

// Únicamente la agenda colectiva vigente. No se reutilizan respuestas privadas,
// ni se convierte una respuesta de contingencia en una actualización reciente.
export async function withFallback(source,bucket){
  let response;
  try{response=await source();}catch{}
  if(response&&response.status<500)return response;
  const failed=()=>response||new Response(null,{status:503,headers:{...headers,'Cache-Control':'no-store'}});
  if(!bucket)return failed();
  try{
    const copy=await bucket.get(agendaKey);
    if(!copy)return failed();
    const raw=await copy.arrayBuffer();
    const calendar=JSON.parse(new TextDecoder().decode(raw));
    if(!publicCalendar(calendar)||calendar.season!==currentSeason||calendar.updated!==copy.customMetadata?.updated)return failed();
    return new Response(raw,{headers:{...headers,'Content-Type':'application/json; charset=utf-8',
      'Cache-Control':'no-store','X-Ointxe-Agenda':'reserva'}});
  }catch{return failed();}
}
