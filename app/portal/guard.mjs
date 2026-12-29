// Worker sin URL pública. Lee la última publicación y la salud del programador por separado.
import {madridTime} from '../news.mjs';
import {add,date} from '../domain.mjs';
import {checks} from '../agenda-health.mjs';
import {publicCalendar} from '../demo/worker.mjs';
import {read,save,stampKey,seasonKey,distribute} from './alerts.mjs';
import {archive,checkSeason} from './season-watch.mjs';
import {storageStatus} from './storage.mjs';

const api='https://api.github.com/repos/bmadina-birt/ointxe/actions/workflows/agenda.yml';
const HOUR=3600000;
const githubHeaders={'User-Agent':'Ointxe-Club-Continuity','Accept':'application/vnd.github+json'};
async function github(suffix='',init={}){
  const res=await fetch(api+suffix,{redirect:'manual',signal:AbortSignal.timeout(7000),...init,
    headers:{...githubHeaders,...init.headers}});
  if(!res.ok)throw Error('github-'+res.status);
  return init.method?true:res.json();
}
// Los códigos de diagnóstico son cerrados. No se conservan cuerpos ni cabeceras.
function reason(error){
  if(/^(github-\d{3}|workflow|no runs)$/.test(error?.message))return error.message;
  return error?.name==='TimeoutError'?'timeout':'unavailable';
}
export async function inspectSchedule(call=github){
  const workflow=await call();
  if(workflow.path!=='.github/workflows/agenda.yml'||workflow.id!==434850950)throw Error('workflow');
  if(workflow.state!=='active')return {state:workflow.state==='disabled_inactivity'?'inactive':'disabled'};
  const runs=await call('/runs?branch=main&per_page=4').catch(e=>{
    // Una lectura parcial no autoriza a decidir si se puede relanzar el flujo.
    return {reason:reason(e)};
  });
  if(runs.reason)return {state:'active',reason:runs.reason};
  const current=runs.workflow_runs.filter(r=>r.head_branch==='main'&&r.workflow_id===workflow.id);
  if(!current.length)throw Error('no runs');
  const last=current[0];
  return {state:'active',busy:current.some(r=>r.status!=='completed'),
    failed:['failure','timed_out'].includes(last.conclusion),at:last.created_at,id:last.id};
}
export function lastSlot(time){
  const today=time.slice(0,10);
  for(let n=0;n<4;n++){
    const day=add(today,-n),weekday=date(day).getUTCDay();
    const hour=[1,3,5].includes(weekday)?'18:17':[0,6].includes(weekday)?'21:37':'';
    if(hour&&day+'T'+hour<=time)return day+'T'+hour;
  }
}
function age(time,now){return Number.isFinite(Date.parse(time))?(now-Date.parse(time))/HOUR:Infinity;}
const civilMinutes=(a,b)=>(Date.parse(a+'Z')-Date.parse(b+'Z'))/60000;
function gameProblems(data,review,today){
  if(!data||!review)return [];
  const c=checks(data,[],today,v=>v,review);
  return [...c.pending.map(g=>'time/'+g.id),...c.duplicates.map(g=>'duplicate/'+g.id),
    ...c.conflicts.map(({game})=>'source/'+game.id)];
}
export function evaluate({data,review,backup,workflow,season,previous,now,games}){
  const clock=madridTime(new Date(now)),today=clock.slice(0,10),slot=lastSlot(clock);
  const stale=age(data?.updated,now)>60;
  const late=!data||madridTime(new Date(data.updated))<slot;
  const minutes=civilMinutes(clock,slot),problems=[];
  if(stale)problems.push('agenda');
  if(!review||age(review.updated,now)>60||review.season!==data?.season)problems.push('reserve');
  if(review?.incompleteSince&&age(review.incompleteSince,now)>60)problems.push('comparison');
  if(age(backup,now)>60)problems.push('backup');
  const isFailure=workflow?.failed&&!workflow.busy&&workflow.at&&madridTime(new Date(workflow.at))>=slot;
  if(['disabled','inactive'].includes(workflow?.state))problems.push('schedule');
  else if(isFailure&&age(workflow.at,now)>1)problems.push('run');
  else if(late&&minutes>=9*60&&!workflow?.busy&&!stale)problems.push('delay');
  problems.push(...(games??gameProblems(data,review,today)));
  if(season?.candidate?.complete)problems.push('season/'+season.target);
  if(season?.failedSince&&season.failedSince<=add(today,-3))problems.push('catalog');
  const retry=workflow&&!workflow.reason&&workflow.state!=='disabled'&&!workflow.busy&&previous?.attempt!==slot&&
    (workflow.state==='inactive'||(isFailure&&age(workflow.at,now)>1)||(late&&minutes>=90));
  return {clock,slot,late,problems,retry};
}

// Credencial opcional del club. No se envía en las lecturas públicas.
// Se respeta una pausa manual incluso cuando haya una publicación atrasada.
export async function recover(token,workflow,call=github){
  if(!token||!workflow||workflow.reason||workflow.busy||!['active','inactive'].includes(workflow.state))return false;
  const headers={Authorization:'Bearer '+token,'Content-Type':'application/json'};
  if(workflow.state==='inactive')await call('/enable',{method:'PUT',headers});
  await call('/dispatches',{method:'POST',headers,body:JSON.stringify({ref:'main'})});
  return true;
}

// Las discrepancias deportivas solo dependen del día local y de las dos versiones de R2.
// El estado de GitHub, los plazos, las copias y los avisos se comprueban en cada turno.
const calendarKey='continuity/v1/calendar.json';
async function inspectAgenda(bucket,today,tag,comparison,previous,load){
  const prior=previous?.snapshot;
  if(prior?.day===today&&tag&&tag===prior.calendar&&comparison.etag&&comparison.etag===prior.review&&
     previous.archived===prior.updated){
    const {value:season}=await read(bucket,seasonKey);
    if(season?.attempt===today&&season.season===prior.season)return {snapshot:prior,season,archived:previous.archived};
  }
  const copy=await read(bucket,calendarKey);
  if(!publicCalendar(copy.value))return {snapshot:null,season:null,archived:previous?.archived};
  const data=copy.value;
  const season=await checkSeason(bucket,data,today,load);
  let archived=previous?.archived;
  if(archived!==data.updated&&await archive(bucket,data))archived=data.updated;
  const snapshot={day:today,calendar:copy.etag,review:comparison.etag,updated:data.updated,season:data.season,
    games:gameProblems(data,comparison.value,today)};
  return {snapshot,season,archived};
}

export async function guard(env,now=Date.now(),options={}){
  const bucket=env.OINTXE_MEDIA;
  const [stamp,head,comparison,storage,workflow]=await Promise.all([
    read(bucket,stampKey),bucket.head(calendarKey),read(bucket,'continuity/v1/review.json'),
    storageStatus(bucket),inspectSchedule(options.github).catch(error=>({state:'unknown',reason:reason(error)}))
  ]);
  const today=madridTime(new Date(now)).slice(0,10),previous=stamp.value;
  const {snapshot,season,archived}=await inspectAgenda(bucket,today,head?.etag,comparison,previous,options.page);
  const c=evaluate({data:snapshot,games:snapshot?.games,review:comparison.value,backup:storage.backup,workflow,season,previous,now});
  const status={checked:new Date(now).toISOString(),slot:c.slot,late:c.late,problems:c.problems,workflow,archived,snapshot,
    unconfirmedSince:workflow?.reason?previous?.unconfirmedSince||new Date(now).toISOString():null,
    attempt:previous?.attempt||null,automatic:!!env.AGENDA_ACTIONS_TOKEN};
  if(status.automatic&&c.retry)status.attempt=c.slot;
  // Reserva la pasada antes de cualquier envío. Dos invocaciones concurrentes no relanzan dos veces.
  const stored=await save(bucket,stampKey,status,stamp.etag);
  if(!stored)return;
  if(status.automatic&&c.retry){
    status.renewed=await recover(env.AGENDA_ACTIONS_TOKEN,workflow,options.github).catch(()=>false);
    if(!status.renewed)status.problems.push('recovery');
  }
  const contacts=await distribute(bucket,status.problems,previous?.problems||[],+c.clock.slice(11,13),now,options.send);
  await save(bucket,stampKey,{...status,...contacts},stored.etag);
  return {...status,...contacts};
}
export default {
  async scheduled(controller,env){
    try{
      const data=await guard(env,Date.now());
      console.log(JSON.stringify({event:'control',github:data?.workflow?.reason||data?.workflow?.state,issues:data?.problems?.length,sent:data?.sent,failed:data?.failed}));
    }catch{throw Error('No se pudo completar el control del club');}
  }
};
