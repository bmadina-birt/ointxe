import {norm} from '../domain.mjs';
import {read,save,seasonKey} from './alerts.mjs';
const catalog='https://www.gisaski.eus/es/competicion/calendario/';
const labels={
  provincial:/^provincial federado y escolar\b/,
  schools:/^partidos escuelas\b/,
  region:/^competicion vasca\b/,
  state:/^competicion estatal\b/,
  local:/^arrasate eskoriatza\b/
};
export const seasonName=year=>year+'/'+String(year+1).slice(-2);
function options(html,key){
  const tag=new RegExp('<ul\\b[^>]*\\bid=["\\x27]detalle_f_'+key+'["\\x27][^>]*>([\\s\\S]*?)</ul>','i');
  const list=html.match(tag)?.[1]||'';
  const items=[];
  for(const [,attrs,text] of list.matchAll(/<li\b([^>]*)>([\s\S]*?)<\/li>/gi)){
    const id=attrs.match(/\bdata-val=["'](\d{1,7})["']/i)?.[1];
    if(id)items.push({id,active:/\bclass=["'][^"']*\bactive\b/.test(attrs),
      label:text.replace(/<[^>]*>/g,'').replace(/&nbsp;/g,' ').trim()});
  }
  return items;
}
export function identify(html,year){
  const seasons=options(html,'temporada');
  if(!seasons.some(s=>s.active))throw Error('catalog');
  const match=seasons.filter(s=>s.label===year+'/'+(year+1));
  if(match.length>1)throw Error('ambiguous');
  return match[0]||null;
}
export function references(html,year){
  const selected=identify(html,year);
  if(!selected?.active)throw Error('different season');
  const refs={},optionsList=options(html,'referencia');
  for(const [key,re] of Object.entries(labels)){
    const matches=optionsList.filter(r=>re.test(norm(r.label))&&norm(r.label).endsWith(year+' '+String(year+1).slice(-2)));
    if(matches.length===1)refs[key]=matches[0].id;
  }
  const complete=Object.keys(refs).length===Object.keys(labels).length&&new Set(Object.values(refs)).size===5;
  return {id:selected.id,season:seasonName(year),refs,complete};
}
async function page(id){
  const r=await fetch(catalog+(id?'?temporada='+id:''),{redirect:'manual',signal:AbortSignal.timeout(9000)});
  if(!r.ok||!r.headers.get('content-type')?.includes('text/html'))throw Error('source');
  const html=await r.text();
  if(html.length>600000)throw Error('size');
  return html;
}

// Solo fechas, recuentos y referencias numéricas. No se asignan permisos ni identidades.
export async function planSeason(data,load=page){
  const year=Number(data.season.slice(0,4));
  if(!Number.isInteger(year)||seasonName(year)!==data.season)throw Error('season');
  const root=await load();
  const current=identify(root,year),next=identify(root,year+1);
  if(!current||current.id===next?.id)throw Error('ambiguous');
  const readPlan=async (item,year)=>{
    const plan=references(item.active?root:await load(item.id),year);
    if(plan.id!==item.id)throw Error('reference');
    return plan;
  };
  const main=await readPlan(current,year);
  const detected=next?await readPlan(next,year+1):null;
  const games=data.games.filter(g=>!g.archived);
  return {season:data.season,current:main,target:seasonName(year+1),candidate:detected,
    last:games.map(g=>g.day).sort().at(-1),games:games.length,teams:Object.keys(data.teams).length};
}

export async function checkSeason(bucket,data,today,load){
  const {value:previous,etag}=await read(bucket,seasonKey);
  const prior=previous?.season===data.season?previous:null;
  if(prior?.attempt===today)return prior;
  let plan;
  try{
    plan=await planSeason(data,load);
    if(prior?.candidate&&(!plan.candidate||plan.candidate.id!==prior.candidate.id||
      prior.candidate.complete&&!plan.candidate.complete))throw Error('catalog changed');
    plan={...plan,attempt:today,checked:today};
  }catch{
    plan={...prior,season:data.season,target:seasonName(+data.season.slice(0,4)+1),attempt:today,failedSince:prior?.failedSince||today};
  }
  await save(bucket,seasonKey,plan,etag);
  return plan;
}

// Una copia por campaña con fecha real. Cambiar de temporada nunca pisa la anterior.
export async function archive(bucket,calendar){
  if(!/^20\d\d\/\d\d$/.test(calendar.season)||calendar.season!==seasonName(+calendar.season.slice(0,4)))return false;
  const key='operations/v1/history/'+calendar.season.replace('/','-')+'.json';
  const existing=await bucket.head(key);
  if(existing&&Date.parse(existing.customMetadata?.updated)>=Date.parse(calendar.updated))return true;
  return !!await bucket.put(key,JSON.stringify(calendar),{
    onlyIf:existing?{etagMatches:existing.etag}:{etagDoesNotMatch:'*'},
    customMetadata:{updated:calendar.updated},httpMetadata:{contentType:'application/json',cacheControl:'private, no-store'}
  });
}
