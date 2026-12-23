import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {runInNewContext} from 'node:vm';
import {buildDemo} from '../demo/build.mjs';
import {sampleGames} from '../demo/players.mjs';
import {publicCalendar} from '../demo/worker.mjs';
import {service} from '../bridge.mjs';
import {playerStats} from '../domain.mjs';

const data=JSON.parse(await readFile('public/temporada.json','utf8'));
const temp=await mkdtemp(join(tmpdir(),'ointxe-demo-'));
let worker;
try{
  const path=join(temp,'demo.mjs');
  await writeFile(path,await buildDemo());
  worker=(await import(path)).default;
}finally{await rm(temp,{recursive:true,force:true});}
const request=(path,init={},env={},ctx)=>worker.fetch(new Request('https://demo.example'+path,init),env,ctx);

test('La demo solo sirve el calendario y recursos elegidos, incluso con una sesión de edición',async()=>{
  const env={CLUB_API_KEY:'test',CLUB_EDITOR_EMAIL:'editor@example.org'};
  const headers={'oai-authenticated-user-id':'test','oai-authenticated-user-email':env.CLUB_EDITOR_EMAIL};
  for(const path of ['/admin','/api/perfil','/api/actas','/api/actas?team=a','/api/noticias','/api/edicion',
    '/api/fotos','/api/fotos/test','/api/index.mjs','/desk.css','/img/home/eskola.webp',
    '/img/home/campus.webp','/img/home/harrobia.webp','/img/headers/equipos.webp','/pantallas']){
    const res=await request(path,{headers},env);
    assert.equal(res.status,404,path);
    assert.equal(await res.text(),'');
  }
  for(const method of ['POST','PUT','PATCH','DELETE']){
    for(const path of ['/','/api/agenda','/api/actas','/api/fotos','/api/edicion']){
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
  assert.ok(script.includes('Actas de ejemplo')&&script.includes('Adibideko aktak'));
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
  for(const key of ['eskola','campus','harrobia'])assert.ok(paths.includes('/img/home/'+key+'.svg'));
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

test('El ejemplo tiene seis actas consistentes y se calcula con el mismo agregador de la web',()=>{
  const games=sampleGames();
  assert.equal(games.length,6);
  for(const g of games){
    assert.equal(g.players.length,10);
    assert.equal(g.players.filter(p=>p.started).length,5);
    assert.equal(g.players.reduce((sum,p)=>sum+p.points,0),g.total);
    for(const p of g.players)assert.equal(p.free_throws+2*p.twos+3*p.threes,p.points);
  }
  const [first]=playerStats(games);
  assert.deepEqual([first.pj,first.points,first.max],[6,89,21]);
});

test('En ambos idiomas se puede ir del perfil al acta sin solicitar identidad ni acceder a datos reales',async()=>{
  const js=await (await request('/club.js')).text();
  for(const eu of [false,true]){
    const events={},nodes=new Map(),seen=[];
    const fake=()=>({addEventListener(){},showModal(){this.open=true;},close(){this.open=false;},
      querySelector:()=>({focus(){}}),querySelectorAll:()=>[]});
    const node=k=>{if(!nodes.has(k))nodes.set(k,fake());return nodes.get(k);};
    const ctx={document:{querySelector:node,documentElement:{},addEventListener:(k,fn)=>{events[k]=fn;}},
      window:fake(),location:{hash:'#estadisticas/demo',protocol:'http:'},navigator:{},
      localStorage:{getItem:k=>k==='oi-eu'?String(eu):null,setItem(){}},
      fetch:async path=>{seen.push(path);return Response.json(data);},Response,TextEncoder,AbortController,setTimeout,clearTimeout,console};
    runInNewContext(js,ctx,{filename:'demo.js'});
    await new Promise(resolve=>setImmediate(resolve));
    const click=(a,id)=>events.click({target:{closest:s=>s==='[data-a]'?{dataset:{a,id}}:null}});
    const marker=eu?'Fikziozko datuak':'Datos ficticios';
    assert.ok(node('#main').innerHTML.includes(marker));
    await click('samplePlayer','4');
    const modal=node('#detail');
    assert.ok(modal.open&&modal.innerHTML.includes(marker)&&modal.innerHTML.includes('Izar'));
    assert.equal((modal.innerHTML.match(/class="statBar"/g)||[]).length,6);
    await click('sampleGame','5');
    assert.ok(modal.innerHTML.includes('68 – 61')&&modal.innerHTML.includes(marker));
    assert.ok(!modal.innerHTML.includes('<input'));
    assert.deepEqual(seen,['/temporada.json','/api/agenda']);
  }
});
