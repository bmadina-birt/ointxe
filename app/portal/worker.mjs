import {agendaGames} from '../friendlies.mjs';
import {originals} from './vault.mjs';
import {archivePath,currentSeason,seasonSlug} from '../seasons.mjs';
import {publishReview,readReview,withFallback} from './continuity.mjs';
import {overview,publicKey,register} from './alerts.mjs';
import {intake} from './season-preview.mjs';
import {ics} from '../domain.mjs';
import {demoWorker,headers} from '../demo/worker.mjs';
import {backup,objectResponse,storageStatus,deletePhoto} from './storage.mjs';

const origin='https://br-purple-firefly-bhtr1war-acceso.compute.c-10.eu-central-1.aws.neon.tech';
const cookie='__Host-ointxe';
const privateHeaders={...headers,'Cache-Control':'private, no-store','Cross-Origin-Resource-Policy':'same-origin'};
const error=status=>new Response(null,{status,headers:privateHeaders});
const permissions={editor:false,publisher:false,posters:false};
const validToken=s=>typeof s==='string'&&/^[a-zA-Z0-9_-]{43}$/.test(s);
const session=req=>{
  const value=(req.headers.get('cookie')||'').split(';').map(s=>s.trim()).find(s=>s.startsWith(cookie+'='))?.slice(cookie.length+1);
  return validToken(value)?value:'';
};
const setCookie=token=>cookie+'='+token+'; Secure; HttpOnly; SameSite=Lax; Path=/; Max-Age='+(token?28800:0);
const accepted={
  '/codigo':['POST'],'/entrar':['POST'],'/salir':['POST'],'/perfil':['GET'],'/carteles.js':['GET'],
  '/noticias':['GET'],'/edicion':['GET','PUT'],'/actas':['GET','PUT'],'/fotos':['GET','POST'],
  '/gestion':['GET'],'/permisos':['GET','PUT'],'/panel.js':['GET'],'/operaciones':['GET'],'/avisos':['PUT']
};

// Se reutiliza el calendario público validado y su caché. Los equipos nunca se envían a Neon.
async function subscription(req,url,assets,env,ctx){
  if(!['GET','HEAD'].includes(req.method))return error(405);
  const input=url.searchParams.get('equipos');
  if(!input||url.searchParams.size!==1||input.length>2048||!/^[a-z0-9-]{1,70}(,[a-z0-9-]{1,70}){0,31}$/.test(input))return error(400);
  const teams=new Set(input.split(','));
  try{
    const response=await withFallback(()=>assets.fetch(new Request(url.origin+'/api/agenda'),env,ctx),env?.OINTXE_MEDIA);
    if(!response.ok)return error(503);
    const data=await response.json();
    if([...teams].some(id=>!Object.hasOwn(data.teams,id)))return error(404);
    const list=agendaGames(data).filter(g=>teams.has(g.homeId)||teams.has(g.awayId));
    const calendar=req.method==='HEAD'?null:ics(list,'https://ointxe.pages.dev',data.updated);
    return new Response(calendar,{headers:{...headers,'Content-Type':'text/calendar; charset=utf-8',
      'Cache-Control':response.headers.has('X-Ointxe-Agenda')?'no-store':'public, max-age=600','Content-Disposition':'inline; filename="Ointxe.ics"'}});
  }catch{return error(503);}
}

export function portalWorker(files,poster,panel){
  const assets=demoWorker(files);
  return {async fetch(req,env,ctx){
    const url=new URL(req.url);
    if(url.pathname==='/api/calendario.ics')return subscription(req,url,assets,env,ctx);
    if(url.pathname==='/api/agenda'&&req.method==='GET'){
      return withFallback(()=>assets.fetch(req,env,ctx),env?.OINTXE_MEDIA);
    }
    if(!url.pathname.startsWith('/api/')||archivePath(url.pathname.slice(4)))return assets.fetch(req,env,ctx);
    const path=url.pathname.slice(4),method=req.method;
    const bucket=env?.OINTXE_MEDIA;
    if(/^\/(?:federacion|archivo|custodia)\//.test(path)){
      const token=session(req);
      const profile=async()=>{
        const result=await fetch(origin+'/perfil',{headers:{Authorization:'Bearer '+token},redirect:'manual'});
        return result.ok?result.json():null;
      };
      const calendar=async season=>{
        const route=url.origin+'/api/agenda'+(season===seasonSlug(currentSeason)?'':'/'+season);
        const result=await assets.fetch(new Request(route),env,ctx);
        return result.ok?result.json():null;
      };
      try{return await originals(req,bucket,privateHeaders,ctx,{token,profile,calendar});}catch{return error(503);}
    }
    if(path==='/pretemporada'&&!url.search){
      try{return await intake(req,bucket,privateHeaders);}catch{return error(503);}
    }
    if(path==='/seguimiento'&&!url.search){
      try{return await publishReview(req,bucket,privateHeaders);}catch{return error(503);}
    }
    if(path==='/respaldo'&&!url.search){
      try{return await backup(req,bucket,privateHeaders);}catch{return error(503);}
    }
    const image=/^\/fotos\/img-[a-f0-9-]{36}$/.test(path);
    const resource=/^\/recursos\/(pic|pdf)-[0-9a-f-]{36}$/.test(path);
    const upload=/^\/gestion\/[a-z]{3,12}\/archivo$/.test(path);
    const methods=image?['GET','DELETE']:resource||/^\/equipo\/[a-z0-9-]{1,70}$/.test(path)||/^\/gestion\/[a-z]{3,12}\/\d{1,9}$/.test(path)?['GET']:
      upload?['POST']:/^\/gestion\/[a-z]{3,12}$/.test(path)?['GET','PUT']:Object.hasOwn(accepted,path)?accepted[path]:null;
    if(!methods)return error(404);
    if(!methods.includes(method))return error(405);
    if(url.search&&!(path==='/actas'&&method==='GET'&&/^\?team=[a-z0-9-]{1,70}$/.test(url.search)))return error(400);
    const token=session(req),start=path==='/codigo'||path==='/entrar',logout=path==='/salir';
    if(!token&&path==='/perfil')return Response.json(permissions,{headers:privateHeaders});
    if(!token&&!start&&!logout&&path!=='/noticias'&&!(image&&method==='GET')&&!resource)return error(403);
    const write=method!=='GET';
    const upstream=new Headers({Accept:'application/json'});
    if(token&&!start)upstream.set('Authorization','Bearer '+token);
    if(write){
      if(req.headers.get('origin')!==url.origin||req.headers.get('x-club-request')!=='1')return error(403);
      const type=req.headers.get('content-type')?.split(';')[0];
      const pdf=upload&&path==='/gestion/docs/archivo'&&type==='application/pdf';
      if(path==='/fotos'||upload?!pdf&&!['image/jpeg','image/webp'].includes(type):type!=='application/json')return error(415);
      const limit=pdf?8388608:upload||path==='/fotos'?1600000:path.startsWith('/gestion/')?320000:
        path==='/permisos'?8000:path==='/edicion'?98000:path==='/actas'?32768:path==='/avisos'?2400:1200;
      if(Number(req.headers.get('content-length'))>limit)return error(413);
      upstream.set('Content-Type',type);
    }
    const studio=path==='/carteles.js'||path==='/panel.js';
    try{
      if(image&&method==='DELETE'){
        return await deletePhoto(bucket,path,privateHeaders,stage=>{
          upstream.set('X-Club-Storage',stage);
          return fetch(origin+path,{method,headers:upstream,redirect:'manual'});
        });
      }
      if(path==='/avisos'){
        const check=await fetch(origin+'/perfil',{headers:{Authorization:'Bearer '+token},redirect:'manual'});
        if(!check.ok||(await check.json()).manage!==true)return error(403);
        if(!bucket)return error(503);
        const raw=await req.text();
        if(raw.length>2400)return error(413);
        let body;
        try{body=JSON.parse(raw);}catch{return error(400);}
        const result=await register(bucket,body);
        return Response.json(result,{status:result.error==='conflict'?409:result.error?422:200,headers:privateHeaders});
      }
      const cache=globalThis.caches?.default;
      const key=new Request(url.origin+'/api/noticias');
      const publicFeed=path==='/noticias'&&!token&&!req.headers.has('authorization');
      if(publicFeed&&cache){
        const hit=await cache.match(key).catch(()=>null);
        if(hit)return new Response(hit.body,{headers:{...privateHeaders,'Content-Type':'application/json'}});
      }
      const copy=bucket&&method==='POST'&&(upload||path==='/fotos')?req.clone():null;
      if(copy)upstream.set('X-Club-Storage','r2');
      const response=await fetch(origin+(studio?'/perfil':path)+url.search,{method,headers:upstream,redirect:'manual',
        ...(write?{body:req.body,duplex:'half'}:{})});
      if(response.status>=300&&response.status<400)return error(503);
      if(response.ok&&response.headers.get('x-club-storage')==='r2'&&(copy||resource||image)){
        return await objectResponse(bucket,path,response,copy,privateHeaders);
      }
      if(copy)copy.body?.cancel().catch(()=>{});
      if(studio){
        const admin=path==='/panel.js';
        if(!response.ok||(await response.json())[admin?'admin':'posters']!==true)return error(403);
        return new Response(admin?panel:poster,{headers:{...privateHeaders,'Content-Type':'text/javascript; charset=utf-8'}});
      }
      const type=response.headers.get('content-type')||'';
      if(response.ok&&type.startsWith('application/json')){
        if(path==='/operaciones'){
          const [job,storage,review,control,key]=await Promise.all([response.json(),storageStatus(bucket),
            readReview(bucket).catch(()=>null),overview(bucket).catch(()=>null),bucket?publicKey(bucket).catch(()=>null):null]);
          return Response.json({...job,...storage,review,control,key},{headers:privateHeaders});
        }
        if(cache&&ctx?.waitUntil&&publicFeed&&response.headers.get('x-club-feed')==='published-v1'&&!response.headers.has('set-cookie')){
          const ttl=Number(response.headers.get('x-club-ttl'));
          if(Number.isInteger(ttl)&&ttl>0&&ttl<=90){
            const entry=new Response(response.clone().body,{headers:{'Content-Type':type,'Cache-Control':'public, max-age='+ttl}});
            ctx.waitUntil(cache.put(key,entry).catch(()=>{}));
          }
        }
        if(cache&&method==='PUT'&&(path==='/edicion'||path.startsWith('/gestion/'))){
          await cache.delete(key).catch(()=>{});
        }
      }
      const pdf=resource&&path.startsWith('/recursos/pdf-')&&type==='application/pdf';
      if(!type.startsWith('application/json')&&!pdf&&!((image||resource)&&['image/webp','image/jpeg'].includes(type)))return error(503);
      const out=new Headers({...privateHeaders,'Content-Type':type});
      if(pdf){
        out.set('Content-Disposition','inline; filename="Ointxe.pdf"');
        out.set('Content-Security-Policy',"sandbox; default-src 'none'; frame-ancestors 'none'");
      }
      if(response.ok&&path==='/entrar'){
        const key=response.headers.get('x-club-session');
        if(!validToken(key))return error(503);
        out.set('Set-Cookie',setCookie(key));
      }
      if(logout)out.set('Set-Cookie',setCookie(''));
      return new Response(response.body,{status:response.status,headers:out});
    }catch{
      if(logout)return Response.json({ok:true},{headers:{...privateHeaders,'Set-Cookie':setCookie('')}});
      return error(503);
    }
  }};
}
