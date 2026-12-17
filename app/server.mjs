export const api='https://br-purple-firefly-bhtr1war-club.compute.c-10.eu-central-1.aws.neon.tech/';

export function isEditor(request, env) {
  const given=request.headers.get('oai-authenticated-user-email')||'';
  return !!env.CLUB_EDITOR_EMAIL && !!env.CLUB_API_KEY && !!request.headers.get('oai-authenticated-user-id')
    && given.trim().toLowerCase()===env.CLUB_EDITOR_EMAIL.trim().toLowerCase();
}

const baseHeaders={
  'X-Content-Type-Options':'nosniff',
  'Referrer-Policy':'no-referrer',
  'Permissions-Policy':'geolocation=(), microphone=(), camera=()',
  'Content-Security-Policy':"default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://www.afedegi.com https://imagenes.feb.es; object-src 'none'; base-uri 'none'; form-action 'self'"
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
  const auth=secure?{Authorization:'Bearer '+env.CLUB_API_KEY}:{};
  try {
    if(write && +(request.headers.get('content-length')||0)>32768) return failure(413);
    const body=write?await request.text():undefined;
    if(body?.length>32768) return failure(413);
    const r=await fetch(api+(secure?'actas':'agenda'),{method:request.method,headers:{...auth,'Content-Type':'application/json'},body,redirect:'error',signal:AbortSignal.timeout(24000)});
    if(!r.headers.get('content-type')?.includes('application/json')) return failure(502);
    return new Response(r.body,{status:r.status,headers});
  } catch {return failure(503);}
}

// El empaquetador añade únicamente ficheros de la carpeta pública.
export function handler(files) {
  return {async fetch(request,env={}) {
    const {pathname}=new URL(request.url);
    if(['/api/agenda','/api/actas','/api/perfil'].includes(pathname)) return proxy(pathname,request,env);
    const key=pathname==='/'?'/index.html':pathname;
    if(!Object.hasOwn(files,key)) return new Response('404',{status:404});
    const [mime,content]=files[key];
    const headers={...baseHeaders,'Content-Type':mime,'Cache-Control':/^\/(img|fonts)\//.test(key)?'public, max-age=604800':'no-cache'};
    const bytes=typeof Uint8Array.fromBase64==='function'? Uint8Array.fromBase64(content) : Uint8Array.from(atob(content),c=>c.charCodeAt(0));
    return new Response(request.method==='HEAD'?null:bytes,{headers});
  }};
}
