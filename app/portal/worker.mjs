import {demoWorker,headers} from '../demo/worker.mjs';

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
  '/noticias':['GET'],'/edicion':['GET','PUT'],'/actas':['GET','PUT'],'/fotos':['POST']
};

export function portalWorker(files,poster){
  const assets=demoWorker(files);
  return {async fetch(req,env,ctx){
    const url=new URL(req.url);
    if(!url.pathname.startsWith('/api/')||url.pathname==='/api/agenda')return assets.fetch(req,env,ctx);
    const path=url.pathname.slice(4),method=req.method;
    const image=/^\/fotos\/img-[a-f0-9-]{36}$/.test(path);
    if(!image&&!Object.hasOwn(accepted,path))return error(404);
    if(!(image?['GET']:accepted[path]).includes(method))return error(405);
    if(url.search&&!(path==='/actas'&&method==='GET'&&/^\?team=[a-z0-9-]{1,70}$/.test(url.search)))return error(400);
    const token=session(req),start=path==='/codigo'||path==='/entrar',logout=path==='/salir';
    if(!token&&path==='/perfil')return Response.json(permissions,{headers:privateHeaders});
    if(!token&&!start&&!logout&&path!=='/noticias'&&!image)return error(403);
    const write=method!=='GET';
    const upstream=new Headers({Accept:'application/json'});
    if(token&&!start)upstream.set('Authorization','Bearer '+token);
    if(write){
      if(req.headers.get('origin')!==url.origin||req.headers.get('x-club-request')!=='1')return error(403);
      const type=req.headers.get('content-type')?.split(';')[0];
      if(path==='/fotos'?!['image/jpeg','image/webp'].includes(type):type!=='application/json')return error(415);
      const limit=path==='/fotos'?1600000:path==='/edicion'?98000:path==='/actas'?32768:1200;
      if(Number(req.headers.get('content-length'))>limit)return error(413);
      upstream.set('Content-Type',type);
    }
    const studio=path==='/carteles.js';
    try{
      const response=await fetch(origin+(studio?'/perfil':path)+url.search,{method,headers:upstream,redirect:'error',
        ...(write?{body:req.body,duplex:'half'}:{})});
      if(studio){
        if(!response.ok||(await response.json()).posters!==true)return error(403);
        return new Response(poster,{headers:{...privateHeaders,'Content-Type':'text/javascript; charset=utf-8'}});
      }
      const type=response.headers.get('content-type')||'';
      if(!type.startsWith('application/json')&&!(image&&['image/webp','image/jpeg'].includes(type)))return error(503);
      const out=new Headers({...privateHeaders,'Content-Type':type});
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
