import {sheetTeams} from '../api/report.mjs';
import {seasonList,seasonSlug} from '../seasons.mjs';
import {fingerprint,format,isGame,maxSheet,official} from '../originals.mjs';
import {allowed} from './continuity.mjs';

const root='originals/v1/',ledger=root+'quota.json',links=season=>root+'checks/'+season+'.json';
const seasons=seasonList.map(seasonSlug);
const docKey=sha=>root+'private/'+sha;
const meta={contentType:'application/json',cacheControl:'private, no-store'};
const mime={pdf:'application/pdf',jpg:'image/jpeg',png:'image/png'};
export const limits=Object.freeze({bytes:2_000_000_000,files:2500,monthly:1200});
const month=()=>new Date().toISOString().slice(0,7);
const valid=(obj,file)=>obj?.size===file.size&&obj.customMetadata?.digest===file.digest&&
  obj.checksums?.sha256&&Array.from(new Uint8Array(obj.checksums.sha256),b=>b.toString(16).padStart(2,'0')).join('')===file.digest;

async function read(bucket,key,empty){
  const obj=await bucket.get(key);
  return {etag:obj?.etag,value:obj?await obj.json():empty};
}
async function save(bucket,key,etag,value){
  const onlyIf=etag?{etagMatches:etag}:{etagDoesNotMatch:'*'};
  return bucket.put(key,JSON.stringify(value),{onlyIf,httpMetadata:meta,storageClass:'Standard'});
}
async function control(bucket){
  const state=await read(bucket,ledger,{files:{},period:month(),count:0});
  const v=state.value;
  if(!v.files||!Number.isSafeInteger(v.count))throw Error('control');
  if(v.period!==month()){v.period=month();v.count=0;}
  const rows=Object.values(v.files);
  const bytes=rows.reduce((n,f)=>n+f.size,0);
  if(!Number.isSafeInteger(bytes)||bytes<0)throw Error('quota');
  return {...state,usage:{bytes,files:rows.length,monthly:v.count}};
}

// Reservar antes de escribir. Una petición interrumpida sigue computando, pero no
// habilita descargas. Solo se puede reanudar con los mismos bytes y partido.
export async function storeOriginal(bucket,season,id,bytes,source){
  const type=format(bytes);
  if(!type||!seasons.includes(season)||!isGame(id))return 415;
  const digest=await fingerprint(bytes),size=bytes.length;
  const {value,etag,usage}=await control(bucket);
  const old=value.files[id];
  if(old){
    if(old.digest!==digest||old.season!==season)return 409;
    if(old.ready)return 200;
  }else{
    if(usage.bytes+size>limits.bytes||usage.files>=limits.files||usage.monthly>=limits.monthly)return 507;
    if(Object.values(value.files).some(f=>f.digest===digest))return 409;
    value.files[id]={digest,size,type,season,source,ready:false};
    value.count++;
    if(!await save(bucket,ledger,etag,value))return 423;
  }
  const key=docKey(digest);
  const binary=await bucket.put(key,bytes,{sha256:digest,onlyIf:{etagDoesNotMatch:'*'},storageClass:'Standard',
    httpMetadata:{contentType:mime[type],cacheControl:'private, no-store'},customMetadata:{digest}});
  if(!valid(binary||await bucket.head(key),value.files[id]))throw Error('checksum');
  // La cuota es compartida con otros lotes. No sobreescribir reservas concurrentes.
  for(let i=0;i<3;i++){
    try{
      const latest=await control(bucket),file=latest.value.files[id];
      if(file?.digest!==digest||file.season!==season)return 409;
      if(file.ready)return 200;
      file.ready=true;
      if(await save(bucket,ledger,latest.etag,latest.value))return 201;
    }catch(e){if(i===2)throw e;}
    await new Promise(resolve=>setTimeout(resolve,1100));
  }
  return 423;
}

function cacheKey(url,season){return new Request(url.origin+'/_federation/'+season);}
async function publicRef(bucket,season,id,url,ctx){
  // Una entrada por temporada y centro de datos. El cliente solo recibe un localizador.
  const cache=globalThis.caches?.default,key=cacheKey(url,season);
  const found=await cache?.match(key).catch(()=>null);
  const rows=found?await found.json():(await read(bucket,links(season),{})).value;
  if(!found&&cache&&ctx?.waitUntil)ctx.waitUntil(cache.put(key,Response.json(rows,{headers:{'Cache-Control':'public, max-age=300'}})).catch(()=>{}));
  const row=rows[id];
  return row&&row.at>Date.now()-21*86400000&&official(id,row.ref)?row.ref:'';
}

async function bounded(req,limit){
  if(!req.body||Number(req.headers.get('content-length'))>limit)return null;
  const reader=req.body.getReader(),blocks=[];
  let size=0;
  for(;;){
    const {value,done}=await reader.read();
    if(done)break;
    size+=value.length;
    if(size>limit){await reader.cancel();return null;}
    blocks.push(value);
  }
  if(req.headers.has('content-length')&&Number(req.headers.get('content-length'))!==size)return null;
  const bytes=new Uint8Array(size);
  let offset=0;
  for(const block of blocks){bytes.set(block,offset);offset+=block.length;}
  return bytes;
}

async function register(req,bucket,season,url){
  const bytes=await bounded(req,48000);
  if(!bytes)return 413;
  const raw=new TextDecoder().decode(bytes);
  let updates;
  try{updates=JSON.parse(raw);}catch{return 400;}
  if(!Array.isArray(updates)||!updates.length||updates.length>200)return 400;
  const {value,etag}=await read(bucket,links(season),{});
  const at=Date.now();
  for(const item of updates){
    if(!isGame(item?.id)||item.ref!==''&&!official(item.id,item.ref))return 400;
    value[item.id]={at,ref:item.ref};
  }
  if(Object.keys(value).length>1200)return 413;
  if(!await save(bucket,links(season),etag,value))return 423;
  await globalThis.caches?.default?.delete(cacheKey(url,season)).catch(()=>{});
  return 200;
}

export async function originals(req,bucket,headers,ctx,{token,profile,calendar}){
  const url=new URL(req.url);
  const end=status=>new Response(null,{status,headers});
  const json=body=>Response.json(body,{headers});
  const route=/^\/api\/(federacion|archivo|custodia)\/([^/]+)(?:\/([^/]+))?$/.exec(url.pathname);
  if(!route||url.search||!seasons.includes(route[2]))return end(404);
  const [,area,season,id]=route;
  if(id&&!isGame(id))return end(404);
  if(area==='federacion'){
    if(!id||req.method!=='GET'||id.startsWith('feb-'))return end(404);
    const ref=bucket?await publicRef(bucket,season,id,url,ctx):'';
    return ref?json({ref}):end(204);
  }
  const robot=area==='custodia',write=req.method==='PUT';
  if(robot){
    const auth=req.headers.get('authorization')||'';
    if(!['POST','PUT'].includes(req.method)||req.headers.has('cookie')||req.headers.has('origin')||
      auth.length>8200||!/^Bearer [\w-]+\.[\w-]+\.[\w-]+$/.test(auth)||
      !await allowed(auth.slice(7),undefined,'ointxe-vault'))return end(403);
  }else{
    if(!token||!['GET','HEAD','PUT'].includes(req.method)||
      write&&(!id||req.headers.get('origin')!==url.origin||req.headers.get('x-club-request')!=='1'))return end(403);
    const p=await profile();
    if(p?.editor!==true||((write||!id)&&p?.manage!==true))return end(403);
  }
  if(!bucket)return end(503);
  if(robot&&write&&!id)return end(await register(req,bucket,season,url));
  if(!id){
    const {value,usage}=await control(bucket);
    const files={};
    for(const [key,f] of Object.entries(value.files)){
      if(f.season!==season)continue;
      files[key]={ready:f.ready,source:f.source,type:f.type,...(robot?{}:{digest:f.digest})};
    }
    const checks=robot?(await read(bucket,links(season),{})).value:undefined;
    return json({usage,limits,files,checks});
  }
  if(write){
    if(req.headers.get('content-type')!=='application/octet-stream')return end(415);
    if(Number(req.headers.get('content-length'))>maxSheet)return end(413);
    if(!robot){
      const data=await calendar(season);
      if(!data||seasonSlug(data.season)!==season||!data.games.some(g=>g.id===id&&g.score&&!g.archived&&sheetTeams(g,data).length))return end(422);
    }
    const bytes=await bounded(req,maxSheet);
    if(!bytes)return end(413);
    return end(await storeOriginal(bucket,season,id,bytes,robot?'federation':'zip'));
  }
  if(robot)return end(403);
  const file=(await control(bucket)).value.files[id];
  if(!file?.ready||file.season!==season)return end(404);
  if(req.method==='HEAD')return end(200);
  const obj=await bucket.get(docKey(file.digest));
  if(!valid(obj,file))return end(503);
  return new Response(obj.body,{headers:{...headers,'Content-Type':mime[file.type],
    'Content-Disposition':'attachment; filename="'+id+'.'+file.type+'"',
    'Content-Security-Policy':"sandbox; default-src 'none'; frame-ancestors 'none'"}});
}
