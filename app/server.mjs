import {service,grant,clubOrigin} from './bridge.mjs';
import {uploaded} from './news.mjs';
export const api=service+'/';

export function isEditor(request, env) {
  const given=request.headers.get('oai-authenticated-user-email')||'';
  return !!env.CLUB_EDITOR_EMAIL && !!env.CLUB_API_KEY && !!request.headers.get('oai-authenticated-user-id')
    && given.trim().toLowerCase()===env.CLUB_EDITOR_EMAIL.trim().toLowerCase();
}
export function newsEditor(request,env){
  if(isEditor(request,env))return true;
  const mail=request.headers.get('oai-authenticated-user-email')?.trim().toLowerCase();
  return !!(mail&&env.CLUB_API_KEY&&request.headers.get('oai-authenticated-user-id')&&
    (env.CLUB_NEWS_EDITORS||'').split(',').some(v=>v.trim().toLowerCase()===mail));
}

const baseHeaders={
  'X-Robots-Tag':'noindex, nofollow, noarchive, noimageindex',
  'X-Content-Type-Options':'nosniff',
  'Referrer-Policy':'no-referrer',
  'Permissions-Policy':'geolocation=(), microphone=(), camera=()',
  'Content-Security-Policy':"default-src 'self'; connect-src 'self' "+service+"; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://www.afedegi.com https://imagenes.feb.es https://d13j8yhozx8noo.cloudfront.net/recursos/imatges/multimedia/ https://ointxe.pages.dev/archivo/; media-src 'self' https://ointxe.pages.dev/archivo/; object-src 'none'; base-uri 'none'; form-action 'self'"
};

async function proxy(path,request,env) {
  const url = new URL(request.url);
  const sheets=path==='/api/actas',manage=path==='/api/edicion',feed=path==='/api/noticias';
  const secure=sheets||manage||feed;
  const client = path==='/api/perfil';
  const headers={...baseHeaders,'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store'};
  const failure=(status)=>Response.json({error:status===403?'Acceso restringido':'Servicio no disponible'},{status,headers});
  const editor=isEditor(request,env);
  const publisher=newsEditor(request,env);
  if(client) return Response.json({editor,publisher},{headers});
  if(sheets&&!editor||manage&&!publisher||feed&&!request.headers.get('oai-authenticated-user-id'))return failure(403);
  const write=request.method==='PUT' && (sheets||manage);
  if(!write && request.method!=='GET') return failure(405);
  if(write && (request.headers.get('origin')!==url.origin || !request.headers.get('content-type')?.startsWith('application/json'))) return failure(403);
  const limit=manage?98000:32768;
  if(write && +(request.headers.get('content-length')||0)>limit) return failure(413);
  const team=sheets&&!write?url.searchParams.get('team')||'':'';
  if(team&&!/^[a-z0-9-]{1,70}$/.test(team))return failure(400);
  let body=team;
  if(write) {
    try {body=new TextDecoder('utf-8',{fatal:true}).decode(await bounded(request,limit));}
    catch(e){return failure(e instanceof RangeError?413:400);}
  }
  const upstream=new Headers({Accept:'application/json'});
  if(secure)upstream.set('Authorization','Bearer '+env.CLUB_API_KEY);
  if(write)upstream.set('Content-Type','application/json');
  // No dependemos de AbortSignal.timeout, que no está disponible en todos los runtimes.
  try {
    const target=new Request(api+path.slice(5)+(team?'?team='+team:''),{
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
  if(secure && env.CLUB_TRANSFER_KEY && url.origin===clubOrigin &&
      request.headers.get('x-club-request')==='1' && !['cross-site','same-site'].includes(request.headers.get('sec-fetch-site'))) {
    return Response.json({transfer:await grant(env.CLUB_TRANSFER_KEY,request.method,body,Date.now(),path.slice(4))},{status:202,headers});
  }
  return failure(503);
}

async function bounded(request,max){
  const reader=request.body.getReader(),pieces=[];
  let size=0;
  for(;;){
    const {value,done}=await reader.read();
    if(done)break;
    size+=value.byteLength;
    if(size>max){await reader.cancel();throw new RangeError();}
    pieces.push(value);
  }
  const data=new Uint8Array(size);
  let offset=0;
  for(const piece of pieces){data.set(piece,offset);offset+=piece.length;}
  return data;
}

async function media(request,env){
  const url=new URL(request.url),id=url.pathname.slice('/api/fotos/'.length);
  const headers={...baseHeaders,'Cache-Control':'private, no-store','Cross-Origin-Resource-Policy':'same-origin'};
  const fail=status=>Response.json({error:'media'},{status,headers});
  const editor=newsEditor(request,env);
  if(!request.headers.get('oai-authenticated-user-id'))return fail(403);
  if(request.method==='POST'&&url.pathname==='/api/fotos'){
    if(!editor||request.headers.get('origin')!==url.origin||request.headers.get('x-club-request')!=='1')return fail(403);
    const max=1600000;
    if(Number(request.headers.get('content-length'))>max)return fail(413);
    let b;
    try{b=await bounded(request,max);}catch(e){return fail(e instanceof RangeError?413:400);}
    const mime=request.headers.get('content-type');
    const magic=(start,value)=>value.split('').every((v,i)=>b[start+i]===v.charCodeAt(0));
    const webp=mime==='image/webp'&&magic(0,'RIFF')&&magic(8,'WEBPVP8');
    const jpeg=mime==='image/jpeg'&&b[0]===255&&b[1]===216&&b[2]===255&&b.at(-2)===255&&b.at(-1)===217;
    if(b.length<32||!webp&&!jpeg)return fail(415);
    const key='img-'+crypto.randomUUID();
    await env.BUCKET.put('news/'+key,b,{httpMetadata:{contentType:mime}});
    return Response.json({id:key},{status:201,headers});
  }
  if(request.method!=='GET'||!uploaded(id))return fail(404);
  if(!editor){
    const feed=await proxy('/api/noticias',request,env);
    if(feed.status!==200)return fail(503);
    const {items}=await feed.json();
    if(!items.some(p=>p.photo===id||p.gallery.includes(id)))return fail(404);
  }
  const object=await env.BUCKET.get('news/'+id);
  if(!object)return fail(404);
  return new Response(object.body,{headers:{...headers,'Content-Type':object.httpMetadata.contentType}});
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
export function handler(files,poster) {
  return {async fetch(request,env={},ctx) {
    const {pathname}=new URL(request.url);
    if(pathname==='/api/carteles.js'){
      const headers={...baseHeaders,'Cache-Control':'private, no-store','Content-Type':'text/javascript; charset=utf-8'};
      if(request.method!=='GET'||!newsEditor(request,env)||!poster)return new Response(null,{status:403,headers});
      return new Response(poster,{headers});
    }
    if(pathname==='/api/agenda')return agenda(request,env,ctx);
    if(['/api/actas','/api/perfil','/api/edicion','/api/noticias'].includes(pathname)) return proxy(pathname,request,env);
    if(pathname==='/api/fotos'||pathname.startsWith('/api/fotos/')){
      try{return await media(request,env);}catch{return Response.json({error:'media'},{status:503,headers:{'Cache-Control':'no-store'}});}
    }
    const key=pathname==='/'?'/index.html':pathname;
    if(!Object.hasOwn(files,key)) return new Response('404',{status:404});
    const [mime,content]=files[key];
    const headers={...baseHeaders,'Content-Type':mime,'Cache-Control':/^\/(img|fonts)\//.test(key)?'public, max-age=604800':'no-cache'};
    const bytes=typeof Uint8Array.fromBase64==='function'? Uint8Array.fromBase64(content) : Uint8Array.from(atob(content),c=>c.charCodeAt(0));
    return new Response(request.method==='HEAD'?null:bytes,{headers});
  }};
}
