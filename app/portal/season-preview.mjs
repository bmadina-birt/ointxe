import {allowed} from './continuity.mjs';
import {read,save,seasonKey} from './alerts.mjs';
import {seasonName} from './season-watch.mjs';

export const previewKey='operations/v1/preview.json';
const small=n=>Number.isSafeInteger(n)&&n>=0&&n<=2500;
const label=v=>typeof v==='string'&&v.trim()&&v.length<=120&&!/[<>\u0000-\u001f]/u.test(v);
export function inventory(plan,preview,now=Date.now()){
  const lead=plan?.candidate;
  if(!lead?.complete||lead.id!==preview?.id||lead.season!==preview?.season||
     lead.season!==seasonName(+plan.season.slice(0,4)+1)||!small(preview.games)||
     !Array.isArray(preview.entries)||preview.entries.length>200)return null;
  const teams=new Set(),stages=new Set(),entries=[];
  let sum=0;
  const year=+lead.season.slice(0,4);
  for(const entry of preview.entries){
    const {id,stage,name,category,first,games}=entry||{};
    if(typeof id!=='string'||!/^\d{1,7}-\d{1,7}-\d{1,9}$/.test(id)||id.split('-')[0]!==lead.id||
      !Object.values(lead.refs).includes(id.split('-')[1])||typeof stage!=='string'||!/^\d{1,7}-\d{1,7}$/.test(stage)||
      stages.has(id+'/'+stage)||!label(name)||!label(category)||typeof first!=='string'||!/^\d{4}-\d\d-\d\d$/.test(first)||
      !Number.isFinite(Date.parse(first))||new Date(first).toISOString().slice(0,10)!==first||
      first<year+'-07-01'||first>=(year+1)+'-08-01'||!small(games)||!games||games>preview.games)return null;
    sum+=games;
    stages.add(id+'/'+stage);
    teams.add(id);
    entries.push({id,stage,name,category,first,games});
  }
  if(sum<preview.games||sum>2*preview.games)return null;
  return {season:lead.season,id:lead.id,teams:teams.size,games:preview.games,
    checked:new Date(now).toISOString(),entries:entries.sort((a,b)=>a.first.localeCompare(b.first))};
}
// Los totales pueden crecer aunque desaparezca un equipo, un grupo o una jornada.
// Mantener la última foto íntegra. Una retirada real también requiere contraste.
export function retainsInventory(previous,next){
  if(!previous||previous.season!==next.season)return true;
  if(previous.id!==next.id||previous.teams>next.teams||previous.games>next.games)return false;
  const byGroup=new Map(next.entries.map(e=>[e.id+'/'+e.stage,e.games]));
  return previous.entries.every(e=>(byGroup.get(e.id+'/'+e.stage)||0)>=e.games);
}
export async function intake(req,bucket,headers,verify=allowed){
  const reply=(value,status=200)=>Response.json(value,{status,headers});
  const auth=req.headers.get('authorization')||'';
  if(req.method!=='POST'||req.headers.has('cookie')||req.headers.has('origin')||
    !/^Bearer [\w-]+\.[\w-]+\.[\w-]+$/.test(auth)||auth.length>12000)return reply({},403);
  if(!bucket)return reply({},503);
  if(!await verify(auth.slice(7),undefined,'ointxe-season'))return reply({},403);
  if(req.headers.get('content-type')!=='application/json'||Number(req.headers.get('content-length'))>65536)return reply({},400);
  const raw=await req.text();
  if(raw.length>65536)return reply({},413);
  const body=JSON.parse(raw);
  const {value:plan}=await read(bucket,seasonKey);
  const candidate=plan?.candidate;
  if(body.action==='check')return reply({candidate:candidate?.complete&&!plan.failedSince?candidate:null});
  const snapshot=body.action==='save'&&!plan?.failedSince&&inventory(plan,body.preview);
  if(!snapshot)return reply({},422);
  const {value,etag}=await read(bucket,previewKey);
  if(!retainsInventory(value,snapshot)){
    // Mostramos la incidencia, pero nunca sustituimos el calendario válido por uno parcial.
    if(!value?.discrepancy)await save(bucket,previewKey,{...value,discrepancy:snapshot.checked},etag);
    return reply({},409);
  }
  if(!await save(bucket,previewKey,snapshot,etag))return reply({},409);
  return reply({ok:true,teams:snapshot.teams,games:snapshot.games});
}
