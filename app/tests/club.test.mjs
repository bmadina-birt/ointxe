import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {monday,ics,record,playerStats} from '../domain.mjs';
import {isEditor,handler} from '../server.mjs';
import {reportData} from '../api/report.mjs';
import worker from '../dist/server/index.js';

const season=JSON.parse(readFileSync('public/temporada.json','utf8'));
const row={name:'Ejemplo',number:'9',points:6,played:true,started:true,free_throws:1,twos:1,threes:1,fouls:1};
const sheet={id:'g1',revision:0,players:[row],verified:false};
const calendar={games:[{id:'g1',homeId:'',awayId:'pilot',score:[7,6]}],teams:{pilot:{pilot:true}}};

test('Semana en Madrid, con domingo y cambio de año',()=>{
  assert.equal(monday('2026-12-20'),'2026-12-14');
  assert.equal(monday('2027-01-03'),'2026-12-28');
});
test('iCalendar convierte la hora peninsular y protege el formato',()=>{
  const g={id:'x',home:'A; B',away:'C\nD',day:'2026-12-19',hour:'09:15',town:'Arrasate',venue:'Musakola'};
  const data=ics([g,{...g,id:'summer',day:'2026-09-10'},{...g,id:'off',status:'postponed'}],'https://example.org');
  assert.match(data,/DTSTART:20261219T081500Z/);
  assert.match(data,/DTSTART:20260910T071500Z/);
  assert.ok(data.includes('A\\; B – C\\nD'));
  assert.ok(!data.includes('off@'));
  assert.ok(data.split('\r\n').every(l=>Buffer.byteLength(l)<=75));
});
test('El marcador se interpreta desde el equipo elegido y se omiten los partidos futuros',()=>{
  assert.deepEqual(record([...calendar.games,{homeId:'pilot',score:null}],'pilot'),{won:0,lost:1,pf:6,pa:7,form:['l'],n:1});
});
test('Puntos por nombre, con cambio de dorsal, sin sumar ausencias ni inventar faltas',()=>{
  const all=playerStats([sheet,{players:[{...row,name:'  Ejémplo ',number:'7',fouls:null},{...row,played:false},{...row,name:'Otra',number:'9'}]}]);
  assert.equal(all.length,2);
  assert.deepEqual([all[0].points,all[0].pj,all[0].avg,all[0].fouls,all[0].started],[12,2,6,null,2]);
});
test('Un acta de visitante debe cuadrar con el tanteo, los tipos de tiro y el quinteto',()=>{
  assert.deepEqual(reportData(sheet,calendar).players,[row]);
  assert.throws(()=>reportData({...sheet,verified:true},calendar),/quinteto/);
  assert.throws(()=>reportData({...sheet,players:[{...row,points:5}]},calendar),/tiros/);
  assert.throws(()=>reportData({...sheet,players:[{...row,points:5,threes:null}]},calendar),/suma/);
  assert.throws(()=>reportData({...sheet,players:[row,row]},calendar),/repetidos/);
  assert.throws(()=>reportData({...sheet,id:'otro'},calendar));
});
test('El Worker no admite acceso privado sin identidad ni escrituras desde otro origen',async()=>{
  const env={CLUB_EDITOR_EMAIL:'test@example.net',CLUB_API_KEY:'solo-test'};
  const who={'oai-authenticated-user-id':'u','oai-authenticated-user-email':'test@example.net'};
  const route=handler({});
  const req=(headers={},method='GET')=>new Request('https://club.example/api/actas',{headers,method});
  assert.equal(isEditor(req(who),env),true);
  assert.equal((await route.fetch(req(),env)).status,403);
  assert.equal((await route.fetch(req({...who,'oai-authenticated-user-email':'otra@example.net'}),env)).status,403);
  assert.equal((await route.fetch(req({...who,origin:'https://otro.example','content-type':'application/json'},'PUT'),env)).status,403);
});
test('La portada se sirve desde la app y se precarga también para uso sin conexión',async()=>{
  const call=path=>worker.fetch(new Request('https://club.example'+path));
  const [html,css,sw]=await Promise.all(['/','/club.css','/sw.js'].map(async path=>(await call(path)).text()));
  const cover=html.match(/<link rel="preload" as="image" href="(\/img\/home\/[\w-]+\.webp)"/)?.[1];
  assert.equal(cover,'/img/home/smartlog.webp');
  assert.ok(sw.includes(cover));
  const agenda='/img/agenda-smartlog-2627.webp';
  assert.ok(css.includes(agenda)&&sw.includes(agenda));
  assert.equal((await call(agenda)).status,200);
  const image=await call(cover);
  assert.equal(image.status,200);
  assert.equal(image.headers.get('content-type'),'image/webp');
});
test('Cada sección tiene una foto local distinta y disponible sin conexión',async()=>{
  const call=path=>worker.fetch(new Request('https://club.example'+path));
  const [css,sw]=await Promise.all(['/club.css','/sw.js'].map(async path=>(await call(path)).text()));
  const photos=[];
  for(const section of ['resultados','equipos','clasificaciones','estadisticas']){
    const path='/img/headers/'+section+'.webp';
    const rule=css.split('.'+section+' .heroIm{')[1]?.split('}')[0];
    assert.ok(rule?.includes(path)&&sw.includes(path),section);
    const response=await call(path);
    assert.equal(response.status,200);
    assert.equal(response.headers.get('content-type'),'image/webp');
    const bytes=Buffer.from(await response.arrayBuffer());
    assert.equal(bytes.toString('ascii',8,12),'WEBP');
    assert.ok(!photos.some(photo=>photo.equals(bytes)),section);
    photos.push(bytes);
  }
});
test('La copia pública no incluye actas ni identificadores privados',async()=>{
  const call=path=>worker.fetch(new Request('https://club.example'+path));
  for (const path of ['/','/club.js','/club.css','/manifest.webmanifest','/sw.js']) assert.equal((await call(path)).status,200);
  assert.equal((await call('/api/index.mjs')).status,404);
  const publicFile=await (await call('/temporada.json')).text();
  assert.doesNotMatch(publicFile,/acta_url|uploads\/actas|fingerprint|"players"|scoresheet|licence|CLUB_API_KEY/i);
  assert.deepEqual(JSON.parse(publicFile),season);
  assert.equal(new Set(season.games.map(g=>g.id)).size,season.games.length);
  for(const g of season.games){
    assert.ok(season.stages[g.stage]&&season.teams[g.homeId||g.awayId]);
  }
});
test('La temporada diferencia a los tres cadetes y el histórico de copa y liga de Smartlog',()=>{
  const cadetes=Object.values(season.teams).filter(t=>t.category.startsWith('Cadete femenino'));
  assert.equal(cadetes.length,3);
  assert.equal(cadetes.filter(t=>t.pilot).length,1);
  assert.ok(season.teams['smartlog-lf2-2026'].entries.length>=2);
});
