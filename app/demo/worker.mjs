import {publicFriendly} from '../friendlies.mjs';
import {archivePath,currentSeason} from '../seasons.mjs';
import {service} from '../bridge.mjs';
import {publicLeague} from '../lf2.mjs';

// Solo estructuras colectivas. Un cambio de formato exige revisar el contrato
// antes de que pueda entrar en la caché o enviarse a los visitantes.
const scalar=v=>v===null||['string','number','boolean'].includes(typeof v);
const pair=v=>Array.isArray(v)&&v.length===2&&v.every(Number.isFinite);
const link=v=>v===''||v===null||v==='https://basketbasko.com/es/competicion-esf/'||typeof v==='string'&&
  /^https:\/\/(?:baloncestoenvivo\.feb\.es\/(?:partido|equipo)\/\d+$|www\.feb\.es\/ligafemenina|www\.gisaski\.eus\/(?:es\/competicion\/calendario\/|site\/contenido\/media\/sistemas-de-juego-)|basketbasko\.com\/es\/(?:documentacion|\d+\/)|imagenes\.feb\.es\/Imagen\.aspx\?|www\.afedegi\.com\/baloncesto\/GDA\/images\/Fotosclubes\/)/i.test(v)
  &&!/(?:actas?|scoresheets?|\.\.)/i.test(v);
const object=v=>!!v&&typeof v==='object'&&!Array.isArray(v);
const list=valid=>v=>Array.isArray(v)&&v.every(valid);
const map=valid=>v=>object(v)&&Object.keys(v).every(k=>/^[a-z0-9-]+$/.test(k)&&valid(v[k]));
function fields(names,nested={}){
  const allowed=new Set(names.split(' '));
  return v=>object(v)&&Object.keys(v).every(k=>Object.hasOwn(nested,k)?nested[k](v[k]):allowed.has(k)&&scalar(v[k]));
}
const entry=fields('stage position played outlook');
const team=fields('name category pilot',{entries:list(entry)});
const competition=fields('name organizer cup',{url:link,rules:list(v=>Array.isArray(v)&&v.length===2&&v.every(x=>typeof x==='string'))});
const totals=fields('games points rebounds assists steals turnovers blocks rating',{two:pair,three:pair,free:pair});
const row=fields('position name played won lost for against points club',{badge:link,totals});
const stage=fields('competition name kind updated',{url:link,table:list(row)});
const game=fields('id stage day hour home away homeId awayId venue town round status archived',{score:v=>v===null||pair(v),source:link});
const valid=fields('version season updated',{games:list(game),friendlies:list(publicFriendly),teams:map(team),stages:map(stage),competitions:map(competition)});
export function publicCalendar(data){
  return valid(data)&&data.version===1&&Number.isFinite(Date.parse(data.updated))&&
    data.games?.length>0&&data.teams&&data.stages&&data.competitions&&
    (!data.friendlies||data.friendlies.every(g=>Object.hasOwn(data.teams,g.team)))&&
    data.games.every(g=>data.teams[g.homeId||g.awayId]?.entries&&data.stages[g.stage]?.table&&
      data.competitions[data.stages[g.stage].competition]?.rules);
}

export const headers={
  'X-Robots-Tag':'noindex, nofollow, noarchive, noimageindex',
  'X-Content-Type-Options':'nosniff',
  'Referrer-Policy':'no-referrer',
  'Permissions-Policy':'geolocation=(), microphone=(), camera=()',
  'Content-Security-Policy':"default-src 'self'; connect-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://www.afedegi.com https://imagenes.feb.es https://d13j8yhozx8noo.cloudfront.net/recursos/imatges/multimedia/ https://ointxe.pages.dev/archivo/; media-src 'self' https://ointxe.pages.dev/archivo/; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
};
const error=status=>new Response(null,{status,headers:{...headers,'Cache-Control':'no-store'}});
async function published(url,ctx,force=false){
  const league=url.pathname==='/api/lf2';
  const past=archivePath(url.pathname.slice(4));
  const resource=league?'/lf2':past?url.pathname.slice(4):'/agenda';
  const cache=globalThis.caches?.default;
  const key=new Request(url.origin+'/api'+resource);
  const hit=cache&&await cache.match(key).catch(()=>null);
  // El botón del pie comprueba la última publicación y agrupa pulsaciones seguidas.
  // Las lecturas normales, incluido el calendario de los móviles, reutilizan la caché.
  if(hit&&(!force||Date.now()-Number(hit.headers.get('X-Ointxe-Revalidated'))<30000))return hit;
  // URL fija. No se envían a Neon ni la sesión ni las cabeceras del visitante.
  const response=await fetch(service+resource,{redirect:'manual',headers:{Accept:'application/json'}});
  if(!response.ok||!response.headers.get('content-type')?.includes('application/json'))return error(503);
  const body=await response.arrayBuffer();
  const validate=league?publicLeague:publicCalendar;
  const snapshot=JSON.parse(new TextDecoder().decode(body));
  if(!validate(snapshot)||!league&&snapshot.season!==(past||currentSeason))return error(503);
  // Reutilizar el JSON de Neon evita volver a serializar la temporada en cada fallo de caché.
  const result=new Response(body,{headers:{...headers,'Content-Type':'application/json; charset=utf-8',
    ...(force?{'X-Ointxe-Revalidated':String(Date.now())}:{}),
    'Cache-Control':league?'public, max-age=0, s-maxage=300':past?'public, max-age=600, s-maxage=86400':'public, max-age=60, s-maxage=600'}});
  if(cache&&ctx?.waitUntil)ctx.waitUntil(cache.put(key,result.clone()).catch(()=>{}));
  return result;
}

// Independiente del Worker privado. No usa sus rutas, variables ni permisos.
export function demoWorker(files){
  return {async fetch(request,env,ctx){
    if(!['GET','HEAD'].includes(request.method))return error(405);
    const url=new URL(request.url);
    const path=url.pathname==='/'?'/index.html':url.pathname;
    const past=path.startsWith('/api/')&&archivePath(path.slice(4));
    if(past&&url.search)return error(400);
    if((path==='/api/agenda'||past||path==='/api/lf2')&&request.method==='GET'){
      if(path==='/api/lf2'&&url.search)return error(400);
      const force=path==='/api/agenda'&&request.headers.get('X-Club-Refresh')==='1';
      try{return await published(url,ctx,force);}catch{return error(503);}
    }
    // Pages normalmente sirve los estáticos sin invocar el Worker.
    if(files===null)return path.startsWith('/api/')?error(404):env.ASSETS.fetch(request);
    if(!Object.hasOwn(files,path))return error(404);
    const [mime,content]=files[path];
    const bytes=request.method==='HEAD'?null:typeof Uint8Array.fromBase64==='function'
      ?Uint8Array.fromBase64(content):Uint8Array.from(atob(content),c=>c.charCodeAt(0));
    return new Response(bytes,{headers:{...headers,'Content-Type':mime,
      'Cache-Control':/^\/(img|fonts)\//.test(path)?'public, max-age=86400':'no-cache'}});
  }};
}
