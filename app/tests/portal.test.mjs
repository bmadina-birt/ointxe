import test from 'node:test';
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {unzipSync,strFromU8} from 'fflate';
import {buildPortal} from '../portal/build.mjs';
import {access,roles} from '../api/access.mjs';
import club from '../api/index.mjs';
import portal from '../api/portal.mjs';
import {clubPages} from '../home.mjs';
import {orderedTeams} from '../team-order.mjs';
import {coverage} from '../sheets.mjs';
import {labels} from '../club-pages.mjs';
import {readdir,readFile} from 'node:fs/promises';
import {join} from 'node:path';
import privateWorker from '../dist/server/index.js';

const site='https://club.pages.dev';
const files=unzipSync(await buildPortal(true));
const script=strFromU8(files['club.js']);
const data=JSON.parse(strFromU8(files['temporada.json']));
const module=async bytes=>(await import('data:text/javascript;base64,'+Buffer.from(bytes).toString('base64'))).default;
const workers=[await module(files['_worker.js']),await module(await buildPortal())];
const call=(worker,path,init)=>worker.fetch(new Request(site+'/api/'+path,init));
const owner='test@example.org',env={CLUB_EDITOR_EMAIL:owner,CLUB_NEWS_EDITORS:'news@example.org',CLUB_POSTER_EDITORS:'art@example.org',NEON_AUTH_BASE_URL:'https://example.org/auth'};

test('El paquete contiene las imágenes originales y excluye actas, sesiones y el editor de carteles de los archivos públicos',async()=>{
  for(const name of ['index.html','club.js','manifest.webmanifest','home.css','desk.css','club.css']){
    const bytes=await (await workers[1].fetch(new Request(site+'/'+name))).arrayBuffer();
    assert.deepEqual(new Uint8Array(bytes),files[name]);
    assert.doesNotMatch(strFromU8(files[name]),/demoLink|privateBar|Ointxe Demo| · Demo|CLUB_EDITOR_EMAIL|CLUB_API_KEY|posterArchive|Preparando cartel|X-Club-Session/);
  }
  assert.doesNotMatch(strFromU8(files['sw.js']),/\/api\/|carteles\.js|panel\.js/);
  assert.ok(!files['panel.js']&&!files['api/panel.js']);
  assert.ok(!files['carteles.js']&&!files['api/carteles.js']);
  for(const file of await readdir('public/img',{recursive:true,withFileTypes:true})){
    if(!file.isFile())continue;
    const path=join(file.parentPath,file.name);
    assert.deepEqual(Buffer.from(files[path.slice(7)]),await readFile(path));
  }
});

test('La revisión del club conserva robots.txt, la directiva del HTML y las cabeceras de Pages y de las copias',async()=>{
  const policy='noindex, nofollow, noarchive, noimageindex';
  const html=strFromU8(files['index.html']);
  assert.equal(html.match(/<meta name="robots"/g)?.length,1);
  assert.ok(html.includes(`<meta name="robots" content="${policy}">`));
  assert.match(strFromU8(files['robots.txt']),/^User-agent: \*\nDisallow: \/\n?$/);
  assert.ok(strFromU8(files._headers).includes('X-Robots-Tag: '+policy));
  for(const service of [workers[1],privateWorker]){
    const home=await service.fetch(new Request(site+'/'),{});
    assert.equal(home.headers.get('x-robots-tag'),policy);
    assert.ok((await home.text()).includes('name="robots"'));
    const rules=await service.fetch(new Request(site+'/robots.txt'),{});
    assert.equal(await rules.text(),strFromU8(files['robots.txt']));
  }
  assert.equal((await call(workers[0],'perfil')).headers.get('x-robots-tag'),policy);
});

test('Ninguna de las dos funciones de producción ofrece el antiguo listado individual de LF2',async()=>{
  for(const service of [club,portal]){
    for(const path of ['/lf2','/lf2?team=otro']){
      const r=await service.fetch(new Request(site+path));
      assert.equal(r.status,404);
      assert.deepEqual(await r.json(),{});
    }
    const r=await service.fetch(new Request(site+'/actas'));
    assert.equal(r.status,403);
    assert.match(r.headers.get('cache-control'),/no-store/);
  }
});

test('Comunicación incluye carteles sin acceso a las actas. El permiso antiguo no da acceso',()=>{
  assert.deepEqual(roles(owner,env),{editor:true,publisher:true,posters:true});
  assert.deepEqual(roles('news@example.org',env),{editor:false,publisher:true,posters:true});
  assert.deepEqual(roles('art@example.org',env),{editor:false,publisher:false,posters:false});
  assert.deepEqual(roles('visitor@example.org',env),{editor:false,publisher:false,posters:false});
});

test('Solo un código verificado para la dirección autorizada abre sesión. Cerrar y retirar el permiso invalidan el acceso',async()=>{
  const keys=new Map(),calls=[];
  let verified=false;
  const config={...env};
  const auth=access({reserve:()=>true,save:(k,v)=>keys.set(k,v),account:k=>keys.get(k),revoke:k=>keys.delete(k)},config,
    async (url,options)=>{
      const body=JSON.parse(options.body);calls.push(url);
      if(body.otp==='123456')return Response.json({token:'provider',user:{email:owner,emailVerified:verified}});
      return Response.json({success:true},body.otp?{status:400}:{});
    });
  const invoke=(email,code)=>auth.login(new Request(site,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email,code})}),code?'/entrar':'/codigo');
  assert.equal((await invoke('visitor@example.org')).status,200);
  assert.equal((await invoke('visitor@example.org','123456')).status,403);
  assert.equal(calls.length,0);
  assert.equal((await invoke(owner)).status,200);
  assert.equal((await invoke(owner,'111111')).status,403);
  assert.equal((await invoke(owner,'123456')).status,403);
  verified=true;
  assert.equal((await invoke('news@example.org','123456')).status,403);
  assert.equal((await invoke('art@example.org','123456')).status,403);
  const response=await invoke(owner,'123456');
  const key=response.headers.get('x-club-session');
  assert.match(key,/^[a-zA-Z0-9_-]{43}$/);
  assert.ok(!keys.has(key)&&keys.size===1);
  assert.deepEqual(await response.json(),{ok:true});
  const session=new Request(site,{method:'POST',headers:{Authorization:'Bearer '+key}});
  assert.equal((await auth.identify(session)).editor,true);
  config.CLUB_EDITOR_EMAIL='';
  assert.equal((await auth.identify(session)).editor,false);
  await auth.login(session,'/salir');
  assert.equal(keys.size,0);
});

test('En ambos despliegues el acceso anónimo y las cabeceras de identidad sin sesión no permiten actas, edición ni carteles',async()=>{
  const fake={'oai-authenticated-user-id':'test','oai-authenticated-user-email':owner,'Authorization':'Bearer test'};
  for(const worker of workers){
    for(const path of ['actas','actas?team=a','edicion','fotos','carteles.js','panel.js','permisos','gestion',
      'gestion/shop','gestion/docs/1','equipo/jma-ointxe-oro-2026']){
      assert.equal((await call(worker,path,{headers:fake})).status,403);
    }
    assert.equal((await call(worker,'gestion/shop/archivo',{method:'POST',headers:fake})).status,403);
    assert.equal((await call(worker,'lf2')).status,404);
    assert.equal((await call(worker,'entrar',{method:'POST',headers:{Origin:'https://not.example','X-Club-Request':'1'}})).status,403);
  }
  assert.equal((await call(privateWorker,'carteles.js')).status,403);
  const r=await privateWorker.fetch(new Request(site+'/api/carteles.js',{headers:fake}),{...env,CLUB_API_KEY:'value'});
  assert.equal(r.status,200);
  assert.match(r.headers.get('cache-control'),/no-store/);
  assert.match(await r.text(),/mountPosters/);
});

test('La sesión del portal viaja en una cookie HttpOnly y el editor de carteles exige un permiso comprobado en el servidor',async t=>{
  const token='z'.repeat(43);
  let allowed=false;
  t.mock.method(globalThis,'fetch',async(url,init)=>{
    assert.ok(!init.headers.has('cookie'));
    if(url.endsWith('/entrar'))return Response.json({ok:true},{headers:{'x-club-session':token}});
    assert.equal(init.headers.get('authorization'),'Bearer '+token);
    return Response.json({posters:allowed,admin:allowed});
  });
  const write={method:'POST',headers:{Origin:site,'content-type':'application/json','x-club-request':'1'},body:'{}'};
  for(const worker of workers){
    const r=await call(worker,'entrar',write);
    assert.equal(r.status,200);
    assert.equal(r.headers.has('x-club-session'),false);
    assert.match(r.headers.get('set-cookie'),/^__Host-ointxe=.*Secure; HttpOnly; SameSite=Lax; Path=\/; Max-Age=28800/);
    const headers={cookie:r.headers.get('set-cookie').split(';')[0]};
    allowed=false;
    assert.equal((await call(worker,'carteles.js',{headers})).status,403);
    assert.equal((await call(worker,'panel.js',{headers})).status,403);
    allowed=true;
    const panel=await call(worker,'panel.js',{headers});
    assert.equal(panel.status,200);
    assert.match(panel.headers.get('cache-control'),/no-store/);
    assert.match(panel.headers.get('content-type'),/^text\/javascript/);
    assert.match(await panel.text(),/createPanel/);
    for(const path of ['permisos','gestion/shop']){
      const request={...write,method:'PUT',headers:{...write.headers,...headers,Origin:'https://not.example'}};
      assert.equal((await call(worker,path,request)).status,403);
    }
    const studio=await call(worker,'carteles.js',{headers});
    assert.match(await studio.text(),/mountPosters/);
    assert.match(studio.headers.get('cache-control'),/no-store/);
    assert.match((await call(worker,'salir',{...write,headers:{...write.headers,...headers}})).headers.get('set-cookie'),/Max-Age=0/);
  }
});

async function view(hash,profile={},eu=false,old=false,stars=[]){
  const events={},nodes=new Map(),requests=[];
  const fake=()=>({addEventListener(){},showModal(){this.open=true;},close(){this.open=false;},
    querySelector:()=>null,querySelectorAll:()=>[]});
  const node=key=>{if(!nodes.has(key))nodes.set(key,fake());return nodes.get(key);};
  const ctx={
    document:{querySelector:node,documentElement:{},addEventListener(k,fn){events[k]=fn;}},
    window:fake(),location:{hash,search:old===24?'?temporada=2024-25':old?'?temporada=2025-26':'',origin:site,protocol:'https:'},navigator:{},
    localStorage:{getItem:k=>k==='oi-eu'?String(eu):k==='oi-stars'?JSON.stringify(stars):null,setItem(){}},
    fetch:async path=>{
      requests.push(path);
      if(path==='/api/agenda/2024-25'){
        const snapshot=structuredClone(data);
        for(const s of Object.values(snapshot.stages))s.updated='2026-12-29T11:00:00Z';
        for(const c of Object.values(snapshot.competitions))c.rules=[];
        return Response.json({...snapshot,season:'2024/25'});
      }
      if(path==='/api/agenda/2025-26')return Response.json({...data,season:'2025/26'});
      if(path==='/api/perfil')return Response.json(profile);
      if(path==='/api/noticias')return Response.json({items:[],hidden:[]});
      if(path.startsWith('/api/actas?team='))return Response.json({team:path.split('=')[1],reports:[],checks:[],totals:[]});
      return Response.json(data);
    },Response,TextEncoder,AbortController,setTimeout,clearTimeout,console
  };
  runInNewContext(script,ctx,{filename:'portal.js'});
  await new Promise(resolve=>setImmediate(resolve));
  return {requests,head:node('#head').innerHTML,page:node('#main').innerHTML,modal:node('#detail').innerHTML||''};
}
test('La cabecera mantiene la instalación y la etiqueta accesible de clasificaciones',async()=>{
  const {head}=await view('#clasificaciones',{},true);
  assert.match(head,/data-a="install" aria-label="Instalatu Ointxe"/);
  assert.match(head,/aria-label="Sailkapenak"[^>]*aria-current="page"[\s\S]*?<span>Sailkapenak<\/span><span class="navShort">Sailk\.<\/span>/);
  assert.doesNotMatch(head,/>Taulak?</);
  const es=await view('#agenda');
  assert.match(es.head,/aria-label="Instalar Ointxe"/);
  assert.match(es.head,/<span class="navShort">Tabla<\/span>/);
});

test('El pie y las páginas del club se recorren en ambos idiomas sin salir a la web anterior',async()=>{
  for(const eu of [false,true]){
    const home=await view('#inicio',{},eu);
    assert.doesNotMatch(home.page,/https:\/\/ointxe\.eus|#carteles/);
    assert.doesNotMatch(home.head,/demoLink|privateBar|Estadísticas de las jugadoras/);
    assert.match(home.head,/#acceso/);
    for(const [key,slug] of Object.entries(clubPages)){
      assert.ok(home.page.includes('href="#club/'+slug+'"'));
      const v=await view('#club/'+slug,{},eu);
      assert.ok(v.page.includes('<h1>'+labels[key][Number(eu)]+'</h1>'));
      assert.match(v.page,/class="clubContent"/);
      assert.match(v.page,/class="clubActions"/);
      assert.doesNotMatch(v.page,/<aside|class="actions"|https:\/\/ointxe\.eus\//);
      const menu=v.page.split('class="clubMenu"')[1];
      assert.ok(menu.includes('role="navigation" aria-label="'+(eu?'Kluba':'El club')+'"'));
      assert.equal(menu.match(/aria-current="page"/g)?.length,1);
      assert.ok(menu.includes('href="#club/'+slug+'" aria-current="page"'));
      assert.equal(menu.match(/href="#club\//g)?.length,Object.keys(clubPages).length);
      if(key==='campus'){
        assert.ok(v.page.includes(eu?'2026ko abenduaren':'de diciembre de 2026'));
        assert.ok(v.page.includes(eu?'Parte-hartzaileak':'Participantes'));
      }
      if(key==='club')assert.ok(v.page.includes('<dd>'+data.games.length+'</dd>'));
      if(key==='docs')assert.ok(v.page.includes('class="clubDocs"'));
      if(key==='partners')assert.equal(v.page.match(/src="\/img\/partners\//g)?.length,6);
    }
  }
});
test('La cuenta de Administración entra al panel en ambos idiomas sin recibir actas ni carteles',async()=>{
  for(const eu of [false,true]){
    const v=await view('#acceso',{admin:true,sections:['shop'],posters:false,editor:false,publisher:false},eu);
    assert.match(v.page,/href="#admin"/);
    assert.doesNotMatch(v.page,/#estadisticas\/actas|#carteles|#admin\/noticias/);
  }
});
test('El archivo separa calendarios y mantiene el control de acceso a las actas',async()=>{
  for(const eu of [false,true]){
    const v=await view('#resultados',{},eu,true);
    assert.match(v.page,/seasonSwitch/);
    assert.match(v.page,/selected>2025\/26/);
    const first=await view('#clasificaciones',{},eu,24);
    assert.ok(!first.requests.includes('/api/agenda/2024-25'));
    assert.doesNotMatch(first.page+v.page,/2024[-\/]25/);
    for(const w of workers)assert.equal((await call(w,'agenda/2024-25')).status,404);
    assert.doesNotMatch(first.page,/NaN|Copa sin confirmar|Kopa baieztatzeke/);
    assert.match(first.page,/selected>2026\/27/);
    assert.match(first.page,/temporada=2025-26#clasificaciones/);
    const standard=await view('#estadisticas',{},eu);
    assert.match(standard.page,/selected>2026\/27/);
    assert.equal((standard.page.match(/id="seasonPicker"/g)||[]).length,1);
    assert.ok(!standard.requests.some(u=>u.includes('/api/agenda/20')));
    assert.ok(v.requests.includes('/api/agenda/2025-26'));
    assert.ok(!v.requests.some(u=>['/temporada.json','/api/agenda'].includes(u)));
    assert.doesNotMatch(v.page,/#carteles/);
    const guest=await view('#estadisticas/actas',{},eu,true);
    assert.match(guest.page,/clubLogin/);
    assert.ok(!guest.requests.some(u=>u.includes('/api/actas')));
  }
});

test('Las rutas directas se protegen y la sesión del club carga el equipo solicitado',async()=>{
  for(const route of ['#carteles','#admin','#admin/permisos','#admin/pagina/docs','#admin/noticias','#estadisticas/actas','#estadisticas/demo']){
    const v=await view(route);
    assert.match(v.page,/clubLogin/);
    assert.doesNotMatch(v.page,/id="posterStudio"|id="newsDesk"/);
    assert.ok(!v.requests.some(u=>u.includes('/api/actas')));
  }
  for(const route of ['#inicio','#agenda','#resultados','#partido/feb-2524961']){
    const guest=await view(route),owner=await view(route,{editor:true});
    assert.doesNotMatch(guest.page+guest.modal,/#carteles/);
    assert.match(owner.page+owner.modal,/#carteles/);
  }
  const who='jma-ointxe-oro-2026';
  const signed=await view('#estadisticas/actas/'+who,{editor:true});
  assert.ok(signed.requests.includes('/api/actas?team='+who));
  assert.match(signed.page,/sheetTeam/);
});

test('El pie agrupa los enlaces internos, el correo y las redes en ambos idiomas',async()=>{
  for(const eu of [false,true]){
    const links=(await view('#inicio',{},eu)).page.split('class="clubLinks"')[1];
    const blocks=[...links.matchAll(/<b>([^<]+)<\/b>(.*?)<\/div>/gs)];
    assert.deepEqual(blocks.map(b=>b[1]),eu?['Kluba','Lehiaketa','Parte hartu','Jarrai gaitzazu']:['El club','Competición','Participa','Síguenos']);
    const urls=blocks.map(b=>[...b[2].matchAll(/href="([^"]+)"/g)].map(m=>m[1]));
    assert.deepEqual(urls[0],['#club/club','#actualidad','#club/archivo','#club/patrocinadores','#club/documentos']);
    assert.deepEqual(urls[1],['#equipos','#agenda','#resultados','#clasificaciones','#estadisticas']);
    assert.deepEqual(urls[2],['#club/saskieskola','#club/campus','#club/socios','#club/tienda']);
    assert.equal(urls[3].length,4);
    assert.ok(urls[3].includes('https://x.com/ointxe/'));
    assert.match(links,/mailto:ointxe@ointxe.eus/);
  }
});

test('Las tarjetas, los filtros, el balance y las actas comparten el orden del directorio en ES y EU',async()=>{
  const ids=orderedTeams(data.teams);
  const sheets=coverage(data);
  const anchors=html=>[...html.matchAll(/<a href="#equipo\/([^"]+)">/g)].map(m=>m[1]);
  for(const eu of [false,true]){
    assert.deepEqual(anchors((await view('#equipos',{},eu)).page),ids);
    const rows=anchors((await view('#estadisticas',{},eu)).page);
    assert.deepEqual(rows,ids.filter(id=>data.games.some(g=>g.score&&[g.homeId,g.awayId].includes(id))));
    for(const [route,select] of [['agenda','group'],['resultados','group'],['clasificaciones','leader'],['estadisticas/actas','sheetTeam']]){
      const {page}=await view('#'+route,{editor:true},eu);
      const html=page.split('<select id="'+select+'"')[1].split('</select>')[0];
      const options=[...html.matchAll(/<option value="([^"]+)"/g)].map(m=>m[1]);
      assert.deepEqual(options,select==='sheetTeam'?ids.filter(k=>sheets.has(k)):ids,route);
    }
  }
});

test('Nire Ointxe muestra la temporada actual como texto al elegir equipos y consultar la jornada',async()=>{
  for(const eu of [false,true]){
    const stars=['smartlog-lf2-2026'];
    for(const [path,selected] of [['#favoritos',[]],['#favoritos/elegir',stars],['#favoritos',stars]]){
      const {page}=await view(path,{},eu,false,selected);
      assert.ok(page.includes((eu?'Denboraldia':'Temporada')+' '+data.season));
      assert.doesNotMatch(page,/seasonSwitch|temporada=2025-26/);
    }
    const teams=await view('#equipos',{},eu);
    assert.match(teams.page,/temporada=2025-26#equipos/);
    const archive=await view('#favoritos',{},eu,true);
    assert.match(archive.page,/href="\/#favoritos"/);
  }
});

test('Nire Ointxe conserva las estrellas locales y abre sin sesión ni peticiones de actas',async()=>{
  for(const eu of [false,true]){
    const empty=await view('#favoritos',{},eu);
    assert.ok(empty.page.includes(eu?'Aukeratu zure taldeak':'Elige tus equipos'));
    assert.equal(empty.page.match(/data-a="star"/g).length,Object.keys(data.teams).length);
    const v=await view('#favoritos',{},eu,false,['gisaski-29-618-776','smartlog-lf2-2026']);
    assert.ok(v.head.includes(eu?'Nire Ointxe':'Mi Ointxe'));
    assert.equal(v.page.match(/class="oiTeam"/g).length,2);
    assert.match(v.page,/href="#favoritos\/elegir"/);
    assert.match(v.page,/data-a="calendarOptions"/);
    assert.ok(v.page.indexOf('#equipo/smartlog-lf2-2026')<v.page.indexOf('#equipo/gisaski-29-618-776'));
    assert.doesNotMatch(v.page,/#carteles|actas|crear cartel/i);
    assert.ok(!v.requests.some(path=>path.startsWith('/api/actas')));
    const old=await view('#favoritos',{},eu,true,['smartlog-lf2-2026']);
    assert.doesNotMatch(old.page,/class="oiTeam"|data-a="calendarOptions"/);
    const agenda=await view('#agenda/2027-01-04',{},eu);
    assert.ok(agenda.page.includes(eu?'Atzeratutako partidak':'Partidos aplazados'));
    assert.match(agenda.page,/data-a="order" data-id="venue"/);
    assert.match(agenda.page,/data-a="digest"/);
  }
});

test('Fases y cruces en castellano y euskera, sin abrir el panel ni pedir actas',async()=>{
  for(const eu of [false,true]){
    const id='gisaski-29-618-748';
    const team=await view('#equipo/'+id,{},eu);
    assert.match(team.page,/64–74/);
    assert.ok(team.page.includes(eu?'Zilarrezko Errendimendua':'Rendimiento Plata'));
    assert.ok(!team.requests.some(x=>x.startsWith('/api/actas')));
    assert.ok(!team.page.includes('oiAudit'));
    const mine=await view('#favoritos',{},eu,false,[id]);
    assert.match(mine.page,/class="oiForecast"/);
    const league=await view('#clasificaciones/'+id,{},eu);
    assert.match(league.page,/class="oiLegend"/);
    assert.ok(league.page.includes(eu?'Araudiaren araberako aurreikuspena':'Previsión según las bases'));
    assert.ok(league.page.includes(eu?'Uko egiteek':'Las renuncias'));
    const archive=await view('#clasificaciones/'+id,{},eu,true);
    assert.doesNotMatch(archive.page,/oiPath|oiLegend/);
  }
});

test('Una eliminatoria sin tabla enlaza los partidos de esa fase del equipo en los dos idiomas',async()=>{
  for(const eu of [false,true]){
    const id='gisaski-29-618-748',stage='gis-29-618-168-5';
    const match=data.games.find(g=>g.stage===stage&&g.awayId===id);
    const {page}=await view('#clasificaciones/'+id+'/'+stage,{},eu);
    assert.ok(page.includes('class="oiPhaseGames"'));
    assert.equal(page.match(/class="match"/g)?.length,1);
    assert.ok(page.includes('#partido/'+match.id));
    assert.ok(page.includes('<b>64</b><b>74</b>'));
    assert.doesNotMatch(page,/expandTable|oiLegend|oiBracket/);
    const empty=await view('#clasificaciones/gisaski-29-618-704',{},eu);
    assert.doesNotMatch(empty.page,/expandTable|fullTable|oiLegend/);
  }
});

test('El resultado conserva el acta oficial y solo muestra la consulta interna a quienes tienen permiso deportivo',async()=>{
  const match=data.games.find(g=>g.score&&g.stage.startsWith('gis-29-618-')&&coverage(data).has(g.homeId||g.awayId));
  const pending=data.games.find(g=>!g.score);
  for(const eu of [false,true]){
    for(const profile of [{},{publisher:true,posters:true},{editor:true}]){
      const {modal,requests}=await view('#partido/'+match.id,profile,eu);
      assert.match(modal,/data-official-sheet/);
      assert.doesNotMatch(modal,/#estadisticas\/actas|#acceso|Datos individuales|Banakako datuak|uploads\/actas|matchcalluuid/);
      assert.equal(modal.includes('data-a="matchReport"'),!!profile.editor);
      assert.equal(modal.includes(eu?'Akta kontsultatu':'Consultar acta'),!!profile.editor);
      assert.ok(!requests.some(u=>u.includes('/api/actas')||u.includes('/api/archivo/')));
    }
    const future=await view('#partido/'+pending.id,{editor:true},eu);
    assert.doesNotMatch(future.modal,/matchReport|estadisticas\/actas|data-official-sheet/);
    assert.ok(!future.requests.some(u=>u.includes('/api/actas')));
  }
});

test('Un enlace directo prepara la semana correcta al cerrar la ficha, también en el archivo',async()=>{
  const g=data.games.find(g=>g.score&&g.status!=='cancelled');
  for(const old of [true,false]){
    const {page,modal}=await view('#partido/'+g.id,{},true,old);
    assert.ok(modal.includes('data-a="close"'));
    assert.ok(page.includes('#partido/'+g.id));
    assert.equal(page.includes('id="resultWeek"'),old);
    if(old)assert.match(page,/<option value="\d{4}-\d\d-\d\d" selected>/);
  }
});

test('Una ruta de envío inactiva no confirma el envío ni crea una sesión',async()=>{
  let sends=0;
  const auth=access({reserve:()=>true,save:()=>assert.fail('Sesión sin verificar')},env,async url=>{
    sends++;
    assert.equal(url,env.NEON_AUTH_BASE_URL+'/email-otp/send-verification-otp');
    return new Response(null,{status:404});
  });
  const request=email=>auth.login(new Request(site,{method:'POST',headers:{'content-type':'application/json'},
    body:JSON.stringify({email})}),'/codigo');
  const error=await request(owner);
  assert.equal(error.status,503);
  assert.equal(error.headers.get('x-club-session'),null);
  assert.equal((await error.json()).sent,undefined);
  assert.equal((await request('guest@example.org')).status,200);
  assert.equal(sends,1);
});

test('Instalación con iconos adaptables y convencionales separados y disponibles sin conexión',()=>{
  const manifest=JSON.parse(strFromU8(files['manifest.webmanifest']));
  assert.equal(manifest.start_url,'/');
  const icons=new Set();
  for(const purpose of ['any','maskable'])for(const n of [192,512]){
    const icon=manifest.icons.find(x=>x.purpose===purpose&&x.sizes===n+'x'+n);
    assert.equal(icon.type,'image/png');
    assert.ok(!icons.has(icon.src));
    icons.add(icon.src);
    const png=Buffer.from(files[icon.src.slice(1)]);
    assert.equal(png.readUInt32BE(16),n);
    assert.equal(png.readUInt32BE(20),n);
    assert.ok(strFromU8(files['sw.js']).includes(icon.src));
  }
  assert.ok(strFromU8(files['index.html']).includes('rel="apple-touch-icon" sizes="180x180" href="/img/ointxe-touch.png"'));
  assert.equal(Buffer.from(files['img/ointxe-touch.png']).readUInt32BE(16),180);
});
