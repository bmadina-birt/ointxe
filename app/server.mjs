import {service,grant,clubOrigin} from './bridge.mjs';
export const api=service+'/';

export function isEditor(request, env) {
  const given=request.headers.get('oai-authenticated-user-email')||'';
  return !!env.CLUB_EDITOR_EMAIL && !!env.CLUB_API_KEY && !!request.headers.get('oai-authenticated-user-id')
    && given.trim().toLowerCase()===env.CLUB_EDITOR_EMAIL.trim().toLowerCase();
}

const baseHeaders={
  'X-Content-Type-Options':'nosniff',
  'Referrer-Policy':'no-referrer',
  'Permissions-Policy':'geolocation=(), microphone=(), camera=()',
  'Content-Security-Policy':"default-src 'self'; connect-src 'self' "+service+"; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://www.afedegi.com https://imagenes.feb.es; object-src 'none'; base-uri 'none'; form-action 'self'"
};

async function proxy(path,request,env) {
  const url = new URL(request.url);
  const secure = path==='/api/actas';
  const client = path==='/api/perfil';
  const headers={...baseHeaders,'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store'};
  const failure=(status)=>Response.json({error:status===403?'Acceso restringido':'Servicio no disponible'},{status,headers});
  const editor=isEditor(request,env);
  if(client) return Response.json({editor},{headers});
  if(secure && !editor) return failure(403);
  const write=request.method==='PUT' && secure;
  if(!write && request.method!=='GET') return failure(405);
  if(write && (request.headers.get('origin')!==url.origin || !request.headers.get('content-type')?.startsWith('application/json'))) return failure(403);
  if(write && +(request.headers.get('content-length')||0)>32768) return failure(413);
  const team=secure&&!write?url.searchParams.get('team')||'':'';
  if(team&&!/^[a-z0-9-]{1,70}$/.test(team))return failure(400);
  let body=team;
  if(write) {
    try {body=await request.text();} catch {return failure(400);}
    if(new TextEncoder().encode(body).length>32768)return failure(413);
  }
  const upstream=new Headers({Accept:'application/json'});
  if(secure)upstream.set('Authorization','Bearer '+env.CLUB_API_KEY);
  if(write)upstream.set('Content-Type','application/json');
  // No dependemos de AbortSignal.timeout, que no está disponible en todos los runtimes.
  try {
    const target=new Request(api+(secure?'actas':'agenda')+(team?'?team='+team:''),{
      headers:upstream,redirect:'manual',...(write?{method:'PUT',body}:{})
    });
    const r=await fetch(target);
    if([401,403].includes(r.status))return failure(403);
    if(r.status<500&&r.headers.get('content-type')?.includes('application/json')&&(r.ok||r.status>=400)){
      return new Response(r.body,{status:r.status,headers});
    }
    console.warn('club upstream',path,r.status);
  } catch(e) {console.warn('club upstream',path,e.name);}
  // El navegador no recibe la clave de la API. Una denegación de acceso nunca emite un permiso.
  if(secure && editor && env.CLUB_TRANSFER_KEY && url.origin===clubOrigin &&
      request.headers.get('x-club-request')==='1' && !['cross-site','same-site'].includes(request.headers.get('sec-fetch-site'))) {
    return Response.json({transfer:await grant(env.CLUB_TRANSFER_KEY,request.method,body)},{status:202,headers});
  }
  return failure(503);
}

// Solo la agenda colectiva se comparte en la caché del centro de datos.
// Las respuestas al navegador siguen sin poder almacenarse en una caché HTTP.
async function agenda(request,env,ctx){
  const path='/api/agenda';
  const network=()=>proxy(path,request,env);
  if(request.method!=='GET'||!ctx?.waitUntil||!globalThis.caches?.default)return network();
  const cache=globalThis.caches.default;
  const key=new Request(new URL('/api/agenda?cache=public-v1',request.url));
  if(request.headers.get('x-club-refresh')!=='1'){
    try {
      const hit=await cache.match(key);
      if(hit?.status===200)return new Response(hit.body,{headers:{...baseHeaders,
        'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store'}});
    } catch { /* La caché puede no estar disponible en el entorno de ejecución. */ }
  }
  const response=await network();
  if(response.status===200) {
    const copy=response.clone();
    const cached=new Response(copy.body,{headers:{'Content-Type':'application/json','Cache-Control':'public, max-age=600'}});
    ctx.waitUntil(Promise.resolve().then(()=>cache.put(key,cached)).catch(()=>{}));
  }
  return response;
}

// El empaquetador añade únicamente ficheros de la carpeta pública.
export function handler(files) {
  return {async fetch(request,env={},ctx) {
    const {pathname}=new URL(request.url);
    if(pathname==='/api/agenda')return agenda(request,env,ctx);
    if(['/api/actas','/api/perfil'].includes(pathname)) return proxy(pathname,request,env);
    const key=pathname==='/'?'/index.html':pathname;
    if(!Object.hasOwn(files,key)) return new Response('404',{status:404});
    const [mime,content]=files[key];
    const headers={...baseHeaders,'Content-Type':mime,'Cache-Control':/^\/(img|fonts)\//.test(key)?'public, max-age=604800':'no-cache'};
    const bytes=typeof Uint8Array.fromBase64==='function'? Uint8Array.fromBase64(content) : Uint8Array.from(atob(content),c=>c.charCodeAt(0));
    return new Response(request.method==='HEAD'?null:bytes,{headers});
  }};
}
