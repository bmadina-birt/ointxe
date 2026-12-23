import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {runInNewContext} from 'node:vm';
import {unzipSync,strFromU8} from 'fflate';
import {pagesZip} from '../demo/pages.mjs';
import {buildDemo} from '../demo/build.mjs';
import {publishedGames,publishedLF2} from '../api/lf2.mjs';
import {plan} from '../api/ingest.mjs';
import {leagueTeam,publicLeague,leagueRows} from '../lf2.mjs';
import {publicCalendar} from '../demo/worker.mjs';
import {service,clubOrigin} from '../bridge.mjs';
import {readdir} from 'node:fs/promises';

const data=JSON.parse(await readFile('public/temporada.json','utf8'));
const temp=await mkdtemp(join(tmpdir(),'ointxe-demo-'));
let worker;
try{
  const path=join(temp,'demo.mjs');
  await writeFile(path,await buildDemo());
  worker=(await import(path)).default;
}finally{await rm(temp,{recursive:true,force:true});}
const request=(path,init={},env={},ctx)=>worker.fetch(new Request('https://demo.example'+path,init),env,ctx);

test('La presentación mantiene cerradas las rutas del editor, incluso con una sesión de edición',async()=>{
  const env={CLUB_API_KEY:'test',CLUB_EDITOR_EMAIL:'editor@example.org'};
  const headers={'oai-authenticated-user-id':'test','oai-authenticated-user-email':env.CLUB_EDITOR_EMAIL};
  for(const path of ['/admin','/api/perfil','/api/actas','/api/actas?team=a','/api/noticias','/api/edicion',
    '/api/fotos','/api/fotos/test','/api/index.mjs','/desk.css','/img/home/eskola.svg','/pantallas','/lf2']){
    const res=await request(path,{headers},env);
    assert.equal(res.status,404,path);
    assert.equal(await res.text(),'');
  }
  for(const method of ['POST','PUT','PATCH','DELETE']){
    for(const path of ['/','/api/agenda','/api/lf2','/api/actas','/api/fotos','/api/edicion']){
      assert.equal((await request(path,{method,headers},env)).status,405);
    }
  }
  const html=await request('/');
  assert.match(html.headers.get('x-robots-tag'),/noindex/);
  assert.match(html.headers.get('content-security-policy'),/connect-src 'self';/);
  assert.doesNotMatch(await html.text(),/desk\.css/);
  assert.deepEqual(await (await request('/temporada.json')).json(),data);
});

test('El paquete y la caché sin conexión de la demo excluyen el editor y los datos privados',async()=>{
  const script=await (await request('/club.js')).text();
  const sw=await (await request('/sw.js')).text();
  assert.doesNotMatch(script,/Actas de ejemplo|Adibideko aktak|Datos ficticios|Fikziozko datuak|samplePlayer|sampleGame/);
  assert.match(script,/Jugadoras LF2/);
  assert.match(script,/LF2ko jokalariak/);
  assert.ok(!/\/api\/(actas|edicion|perfil|noticias|fotos)|X-Club-Pass|CLUB_API_KEY|neon\.tech|oai-authenticated/i.test(script));
  let install,paths;
  runInNewContext(sw,{self:{addEventListener(key,fn){if(key==='install')install=fn;},skipWaiting(){}},
    caches:{async open(name){assert.match(name,/^ointxe-demo-/);return {addAll(list){paths=list;}};}}});
  await new Promise((resolve,reject)=>install({waitUntil(p){p.then(resolve,reject);}}));
  assert.ok(paths.includes('/')&&paths.includes('/temporada.json')&&paths.includes('/club.js'));
  for(const path of paths){
    assert.ok(!path.includes('/api/'));
    assert.equal((await request(path)).status,200,path);
  }
  const css=await (await request('/club.css')).text();
  for(const [,url] of css.matchAll(/url\(['"]?(\/[^'")]+)/g))assert.ok(paths.includes(url),url);
  for(const file of await readdir('public/img',{recursive:true,withFileTypes:true})){
    if(!file.isFile())continue;
    const path=join(file.parentPath,file.name).slice('public'.length);
    assert.ok(paths.includes(path),path);
    assert.deepEqual(Buffer.from(await (await request(path)).arrayBuffer()),await readFile('public'+path));
  }
  for(const key of ['resultados','equipos','clasificaciones','estadisticas'])assert.ok(css.includes('/img/headers/'+key+'.webp'));
  assert.doesNotMatch(script,/\.svg/);
});

test('La agenda de la demo solo usa GET al origen colectivo sin reenviar datos del navegador',async t=>{
  let called;
  t.mock.method(globalThis,'fetch',async(url,init)=>{
    called=new Request(url,init);
    return Response.json(data);
  });
  const result=await request('/api/agenda?team=a',{headers:{authorization:'Bearer test',cookie:'test=1'}});
  assert.equal(called.url,service+'/agenda');
  assert.equal(called.method,'GET');
  assert.equal(called.redirect,'error');
  assert.deepEqual([...called.headers.keys()],['accept']);
  assert.deepEqual(await result.json(),data);
});

test('La demo rechaza cambios de esquema y enlaces a actas antes de cachear la agenda',async t=>{
  for(const change of [
    d=>{d.reports=[];},
    d=>{d.games[0].players=[];},
    d=>{d.games[0].source='https://www.afedegi.com/baloncesto/uploads/actas/ejemplo.pdf';},
    d=>{Object.values(d.teams)[0].entries[0].licence=1;},
    d=>{Object.values(d.stages).find(s=>s.table.length).table[0].extra={};},
    d=>{d.games[0].score=[{private:true},30];}
  ]){
    const changed=structuredClone(data);
    change(changed);
    assert.equal(publicCalendar(changed),false);
  }
  t.mock.method(globalThis,'fetch',async()=>Response.json({...data,private:'test'}));
  const result=await request('/api/agenda');
  assert.equal(result.status,503);
  assert.equal(result.headers.get('cache-control'),'no-store');
  assert.equal(await result.text(),'');
});

const fixture=plan(data,[]).find(g=>g.stage==='2026-feb-lf2-b');
const score=fixture.score[fixture.side==='home'?0:1];
const player=(i,pts)=>({name:'Test '+i,number:String(i+1),started:true,played:true,points:pts,
  free_throws:pts,twos:0,threes:0,fouls:1,secret:'never',
  box:{seconds:2400,ftAttempts:pts,twoAttempts:0,threeAttempts:0,offensive:1,defensive:2,rebounds:3,
    assists:4,steals:1,turnovers:1,blocks:0,against:0,received:1,rating:pts+1,plusMinus:null,secret:'never'}});
const source='https://baloncestoenvivo.feb.es/partido/'+fixture.id.slice(4);
const hash='f'.repeat(64);
const saved={id:fixture.id,revision:1,meta:{stamp:fixture.stamp,version:1,hash,status:'feb',source},
  data:{origin:'feb',automatic:true,team:leagueTeam,hash,source,periods:[fixture.score,[0,0],[0,0],[0,0]],
    players:Array.from({length:5},(_,i)=>player(i,i?10:score-40))}};
const feed=publishedGames(data,[saved]);

test('La consulta FEB descarta los registros de otras categorías, cambios privados y conflictos',async()=>{
  assert.equal(feed.games.length,1);
  assert.ok(publicLeague(feed));
  assert.doesNotMatch(JSON.stringify(feed),/secret|never|source|hash|stamp|revision|periods|automatic|identity|verified/);
  assert.equal(leagueRows(data,feed).filter(r=>r.report).length,1);
  const tampered=structuredClone(data);
  tampered.games.find(g=>g.id===saved.id).score[fixture.side==='home'?0:1]++;
  assert.equal(leagueRows(tampered,feed).filter(r=>r.report).length,0);
  for(const change of [
    r=>{r.id=data.games.find(g=>g.stage.startsWith('gis-')).id;},r=>{r.data.origin='manual';},
    r=>{r.data.team='jma-ointxe-oro-2026';},r=>{r.data.automatic=false;},r=>{r.meta.conflict=1;},
    r=>{r.data.source='https://example.com';},r=>{r.meta.status='pdf';},r=>{r.meta.stamp='old';},
    r=>{r.data.hash='old';},r=>{r.data.players[0].points++;},r=>{r.data.players[0].box.rebounds=50;}
  ]){
    const row=structuredClone(saved);
    change(row);
    assert.deepEqual(publishedGames(data,[row]).games,[]);
  }
});

test('PostgreSQL solo lee las fichas de liga automática de Smartlog',{skip:!(process.env.GITHUB_ACTIONS==='true'&&
  process.env.DATABASE_URL?.endsWith('@127.0.0.1:5432/ointxe'))},async t=>{
  const {default:postgres}=await import('postgres');
  const sql=postgres(process.env.DATABASE_URL,{max:1});
  t.after(()=>sql.end());
  await sql`CREATE TEMP TABLE club_reports (game_id text PRIMARY KEY,revision int,data jsonb)`;
  await sql`CREATE TEMP TABLE club_sheet_checks (game_id text PRIMARY KEY,meta jsonb)`;
  await sql`INSERT INTO club_reports VALUES (${saved.id},1,${sql.json(saved.data)})`;
  await sql`INSERT INTO club_sheet_checks VALUES (${saved.id},${sql.json(saved.meta)})`;
  assert.deepEqual(await publishedLF2(sql,data),feed);
  await sql`UPDATE club_reports SET data=data||'{"automatic":false}'::jsonb`;
  assert.deepEqual((await publishedLF2(sql,data)).games,[]);
});

test('El Worker de liga usa una URL fija y no admite parámetros, otros equipos ni campos privados',async t=>{
  let called,payload=feed;
  t.mock.method(globalThis,'fetch',async(url,init)=>{
    called=new Request(url,init);
    return Response.json(payload);
  });
  assert.equal((await request('/api/lf2?team=otro')).status,400);
  assert.equal(called,undefined);
  const result=await request('/api/lf2',{headers:{authorization:'Bearer test',cookie:'test=1'}});
  assert.equal(called.url,service+'/lf2');
  assert.equal(called.method,'GET');
  assert.equal(called.redirect,'error');
  assert.deepEqual([...called.headers.keys()],['accept']);
  assert.deepEqual(await result.json(),feed);
  for(const change of [d=>{d.team='otro';},d=>{d.games[0].id='gisaski-2007407';},d=>{d.games[0].source=source;},
    d=>{d.games[0].players[0].licence=1;},d=>{d.games[0].players[0].box.notes='x';},
    d=>{d.games[0].players[0].points++;},d=>{d.games.push(d.games[0]);}]){
    payload=structuredClone(feed);
    change(payload);
    const bad=await request('/api/lf2');
    assert.equal(bad.status,503);
    assert.equal(bad.headers.get('cache-control'),'no-store');
    assert.equal(await bad.text(),'');
  }
});

async function view(eu,hash,getFeed=()=>Response.json(feed)){
  const js=await (await request('/club.js')).text();
  const events={},nodes=new Map(),seen=[],stored=[];
  const fake=()=>({addEventListener(){},showModal(){this.open=true;},close(){this.open=false;},
    querySelector:()=>({focus(){}}),querySelectorAll:()=>[]});
  const node=k=>{if(!nodes.has(k))nodes.set(k,fake());return nodes.get(k);};
  const ctx={document:{querySelector:node,documentElement:{},addEventListener:(k,fn)=>{events[k]=fn;}},
    window:fake(),location:{hash,protocol:'https:',origin:'https://publica.pages.dev'},navigator:{},
    history:{replaceState(a,b,value){ctx.location.hash=value;}},
    localStorage:{getItem:k=>k==='oi-eu'?String(eu):null,setItem:(k,v)=>stored.push([k,v])},
    fetch:async path=>{seen.push(path);return path==='/api/lf2'?getFeed():Response.json(data);},
    Response,TextEncoder,AbortController,setTimeout,clearTimeout,console};
  runInNewContext(js,ctx,{filename:'demo.js'});
  await new Promise(resolve=>setImmediate(resolve));
  const click=(a,id,tab)=>events.click({target:{closest:s=>s==='[data-a]'?{dataset:{a,id,tab}}:null}});
  return {node,click,stored,seen,navigator:ctx.navigator,main:node('#main'),modal:node('#detail')};
}

test('El calendario público se comparte desde el dominio público actual',async()=>{
  const hash='#agenda/2027-01-04/smartlog-lf2-2026/home/2027-01-09';
  const v=await view(false,hash);
  const links=[];
  assert.doesNotMatch(v.node('#head').innerHTML,/copyPublic|privateBar/);
  v.navigator.share=async({url})=>links.push(url);
  await v.click('share');
  assert.deepEqual(links,['https://publica.pages.dev/'+hash]);
});

test('El paquete de Pages coincide con los recursos de la web pública y filtra las rutas privadas',async t=>{
  const files=unzipSync(await pagesZip());
  const get=path=>strFromU8(files[path]);
  assert.deepEqual(JSON.parse(get('_routes.json')),{version:1,include:['/api/*'],exclude:[]});
  assert.match(get('_headers'),/X-Robots-Tag: noindex/);
  assert.match(get('404.html'),/404/);
  for(const [name,bytes] of Object.entries(files)){
    if(name.startsWith('_')||name==='404.html')continue;
    const res=await request('/'+name);
    assert.equal(res.status,200,name);
    assert.deepEqual(bytes,new Uint8Array(await res.arrayBuffer()),name);
  }
  for(const f of await readdir('public/img',{recursive:true,withFileTypes:true})){
    if(f.isFile())assert.ok(files[join(f.parentPath,f.name).slice('public/'.length)]);
  }
  const module=await import('data:text/javascript;base64,'+Buffer.from(files['_worker.js']).toString('base64'));
  const call=path=>module.default.fetch(new Request('https://publica.pages.dev'+path));
  const upstream=[];
  t.mock.method(globalThis,'fetch',async url=>{
    upstream.push(url);
    return Response.json(url.endsWith('/lf2')?feed:data);
  });
  for(const path of ['/api/actas','/api/edicion','/api/fotos','/api/perfil','/api/noticias']){
    assert.equal((await call(path)).status,404);
  }
  assert.deepEqual(await (await call('/api/agenda')).json(),data);
  assert.deepEqual(await (await call('/api/lf2')).json(),feed);
  assert.deepEqual(upstream,[service+'/agenda',service+'/lf2']);
});

test('El enlace anterior y la pestaña de jugadoras abren la liga, sus perfiles y el partido en ambos idiomas',async()=>{
  for(const eu of [false,true]){
    const {main,modal,seen,stored,click}=await view(eu,eu?'#estadisticas/demo':'#estadisticas/jugadoras');
    assert.ok(main.innerHTML.includes(eu?'5 jokalari':'5 jugadoras'));
    assert.ok(main.innerHTML.includes('Test 0')&&main.innerHTML.includes('1 / 12'));
    assert.ok(main.innerHTML.includes(clubOrigin+'/#estadisticas/actas'));
    assert.doesNotMatch(main.innerHTML,/Unificar nombres|Izenak bateratu|sample|ficticio/i);
    await click('box','feb');
    await click('sort','rebounds');
    assert.ok(main.innerHTML.includes('40:00')&&main.innerHTML.includes('100,0 %'));
    await click('player','test 0');
    assert.ok(modal.open&&modal.innerHTML.includes('Test 0'));
    assert.ok(modal.innerHTML.includes(eu?'FEB estatistikak':'Estadísticas FEB'));
    assert.equal((modal.innerHTML.match(/class="statBar"/g)||[]).length,1);
    await click('febGame',saved.id);
    assert.ok(modal.innerHTML.includes(fixture.score.join(' – '))&&modal.innerHTML.includes(source));
    assert.ok(modal.innerHTML.includes(eu?'1. jardunaldia':'Jornada 1'));
    assert.doesNotMatch(modal.innerHTML,/<input|data-a="edit"|<form/);
    await click('player','test 2');
    assert.ok(modal.innerHTML.includes('Test 2'));
    assert.deepEqual(seen.sort(),['/api/agenda','/api/lf2','/temporada.json']);
    assert.ok(!JSON.stringify(stored).includes('Test'));
  }
});

test('Cantera enlaza al sitio autenticado y solo Liga Femenina 2 ofrece las cifras individuales públicas',async()=>{
  const cadete=await view(false,'#equipo/jma-ointxe-oro-2026');
  assert.match(cadete.main.innerHTML,/Acceso privado/);
  assert.ok(cadete.main.innerHTML.includes(clubOrigin+'/#estadisticas/actas/jma-ointxe-oro-2026'));
  const smartlog=await view(true,'#equipo/'+leagueTeam);
  assert.ok(smartlog.main.innerHTML.includes('href="#estadisticas/jugadoras"'));
  for(const ctx of [cadete,smartlog])assert.deepEqual(ctx.seen,['/temporada.json','/api/agenda']);
});

test('Un fallo de liga conserva el acceso del club y permite reintentar sin rellenar con ejemplos',async()=>{
  let count=0;
  const {main,click}=await view(false,'#estadisticas/demo',()=>count++?Response.json(feed):new Response(null,{status:503}));
  assert.match(main.innerHTML,/Reintentar/);
  assert.ok(main.innerHTML.includes(clubOrigin+'/#estadisticas/actas'));
  await click('reports');
  await new Promise(resolve=>setImmediate(resolve));
  assert.ok(main.innerHTML.includes('Test 0'));
});
