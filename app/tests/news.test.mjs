import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {articleHTML,changeNews,checkArticle,newArticle,statusOf,madridTime,publishedFeed,asStory} from '../news.mjs';
import {homeEdition,initialNews,matchArticle,readStory} from '../home.mjs';
import {clubOrigin,checkGrant,service} from '../bridge.mjs';
import {handler} from '../server.mjs';
import calendar from '../public/temporada.json' with {type:'json'};

const now='2026-12-23T09:30';
function announcement(){
  const p=newArticle('n-'+crypto.randomUUID());
  p.es.title='Campus de invierno';p.es.intro='Horarios del campus';
  p.eu.title='Neguko kanpusa';p.eu.intro='Kanpuseko ordutegiak';
  p.slot=1;
  return p;
}
const edit=(old,action,article)=>changeNews(old,{revision:old?.revision||0,action,article},calendar,now);
test('Los borradores no llegan al lector y el archivo se recupera sin publicar',()=>{
  const p=announcement();
  let row=edit(null,'draft',p);
  assert.equal(row.revision,1);
  assert.deepEqual(publishedFeed([row],now).items,[]);
  row=edit(row,'publish',p);
  assert.equal(statusOf(row,now),'published');
  p.es.title='Texto pendiente';
  row=edit(row,'draft',p);
  const feed=publishedFeed([row],now);
  assert.equal(feed.items[0].es.title,'Campus de invierno');
  assert.doesNotMatch(JSON.stringify(feed),/pendiente/);
  assert.equal(row.draft.es.title,'Texto pendiente');
  assert.throws(()=>changeNews(row,{action:'publish',article:p,revision:1},calendar,now),/conflict/);
  row=edit(row,'archive',p);
  assert.equal(statusOf(row,now),'archived');
  assert.equal(publishedFeed([row],now).items.length,0);
  row=edit(row,'restore',p);
  assert.equal(statusOf(row,now),'draft');
  assert.equal(row.draft.es.title,p.es.title);
});
test('Programar y retirar por hora de Madrid, incluidos cambios de hora y medianoche',()=>{
  assert.equal(madridTime(new Date('2026-12-22T23:10:00Z')),'2026-12-23T00:10');
  assert.equal(madridTime(new Date('2027-07-14T22:10:00Z')),'2027-07-15T00:10');
  const p={...announcement(),start:'2027-01-03T08:30',end:'2027-01-10T00:00'};
  const row=edit(null,'publish',p);
  assert.equal(statusOf(row,now),'scheduled');
  assert.deepEqual(publishedFeed([row],now),{items:[],hidden:[],next:p.start});
  assert.equal(publishedFeed([row],p.start).items.length,1);
  assert.equal(publishedFeed([row],p.start).next,p.end);
  assert.equal(publishedFeed([row],p.end).items.length,0);
  assert.equal(statusOf(row,p.end),'expired');
  assert.equal(checkArticle({...p,end:p.start},true,now),'end');
  for(const start of ['2027-02-29T13:00','2027-03-28T02:30','09:00'])assert.equal(checkArticle({...p,start},true,now),'date');
});
test('Un destacado elegido tiene prioridad y la jornada automática vuelve al retirarlo',()=>{
  const row=edit(null,'publish',announcement());
  const data={...calendar,news:publishedFeed([row],now)};
  const day=now.slice(0,10);
  assert.equal(homeEdition(data,day,true).slides[0].headline,'Neguko kanpusa');
  assert.equal(readStory(data,day,false,row.id).headline,'Campus de invierno');
  row.live.slot=3;
  const {slides}=homeEdition(data,day,true);
  assert.equal(slides[2].key,row.id);
  assert.equal(new Set(slides.map(s=>s.key)).size,3);
  data.news=publishedFeed([edit(row,'archive',row.live)],now);
  assert.equal(readStory(data,day,true,row.id),undefined);
  assert.equal(homeEdition(data,day).slides[0].key,homeEdition(calendar,day).slides[0].key);
});
test('Las noticias preexistentes se pueden ocultar y editar manteniendo la ruta',()=>{
  for(const r of initialNews()){
    const updated=edit(r,'publish',{...r.live,slot:1});
    const data={...calendar,news:publishedFeed([updated],now)};
    assert.equal(homeEdition(data,'2026-12-23').stories.filter(s=>s.key===r.id).length,1);
    data.news=publishedFeed([edit(updated,'archive',r.live)],now);
    assert.equal(readStory(data,'2026-12-23',true,r.id),undefined);
  }
});
test('Las crónicas usan el marcador federativo, los dos idiomas y solo partidos finalizados',()=>{
  const id=announcement().id;
  const p=matchArticle(id,calendar,'2026-12-23','gisaski-3294515');
  assert.match(p.eu.body,/20–0/);
  assert.match(p.es.body,/20–0/);
  assert.doesNotMatch(JSON.stringify(p),/34–41|acta_url|players|licence/);
  assert.equal(matchArticle(id,calendar,'2026-12-23','feb-2524964'),null);
  const row=edit(null,'publish',matchArticle(id,calendar,'2026-12-23','feb-2524961'));
  const ed=homeEdition({...calendar,news:publishedFeed([row],now)},'2026-12-23');
  assert.equal(ed.stories.filter(s=>s.game?.id==='feb-2524961').length,1);
  assert.ok(ed.stories.some(s=>s.key===id));
});
test('Se valida el contenido en servidor y el texto del editor no se interpreta como HTML',()=>{
  const p=announcement();
  p.eu.title='';
  assert.equal(asStory(p,calendar,true).lang,'es');
  const html=articleHTML('## Programa\n- **Uno**\n- __Dos__\n<img src=x>',s=>s.replaceAll('<','&lt;').replaceAll('>','&gt;'));
  assert.match(html,/<h3>Programa<\/h3><ul><li><strong>Uno<\/strong><\/li><li><em>Dos<\/em><\/li><\/ul>/);
  assert.doesNotMatch(html,/<img/);
  for(const change of [{category:'otro'},{photo:'../privado'},{slot:4},{team:'sin-equipo'},{game:'feb-2524961'},
    {es:{...p.es,url:'javascript:alert(1)'}},{eu:{...p.eu,title:'x'.repeat(131)}},{gallery:Array(7).fill('eskola')}]){
    assert.throws(()=>edit(null,'publish',{...p,...change}));
  }
});
const route=handler({});
const env={CLUB_EDITOR_EMAIL:'editor@example.org',CLUB_NEWS_EDITORS:'com@example.org',CLUB_API_KEY:'internal-test-only'.repeat(3),CLUB_TRANSFER_KEY:'bridge-test-only'.repeat(3)};
const press={'oai-authenticated-user-id':'test','oai-authenticated-user-email':'com@example.org'};
const reader={...press,'oai-authenticated-user-email':'guest@example.org'};
const call=(path,user,init={},bindings=env)=>route.fetch(new Request(clubOrigin+'/api/'+path,{...init,headers:{...user,...init.headers}}),bindings);
test('Comunicación puede editar noticias sin obtener actas ni exponer credenciales a lectores',async t=>{
  assert.deepEqual(await (await call('perfil',press)).json(),{editor:false,publisher:true});
  assert.equal((await call('actas',press)).status,403);
  assert.equal((await call('edicion',reader)).status,403);
  assert.equal((await call('noticias',{})).status,403);
  assert.equal((await call('noticias',press,{method:'PUT'})).status,405);
  const bad={method:'PUT',body:'{}',headers:{origin:'https://example.net','Content-Type':'application/json'}};
  assert.equal((await call('edicion',press,bad)).status,403);
  t.mock.method(globalThis,'fetch',async request=>{
    assert.equal(request.headers.get('authorization'),'Bearer '+env.CLUB_API_KEY);
    assert.equal(request.headers.has('oai-authenticated-user-id'),false);
    assert.ok([service+'/edicion',service+'/noticias'].includes(request.url));
    return Response.json({});
  });
  const result=await call('edicion',press);
  assert.equal(result.status,200);
  assert.match(result.headers.get('cache-control'),/no-store/);
  assert.equal((await call('noticias',reader)).status,200);
  assert.doesNotMatch(await readFile('public/sw.js','utf8'),/\/api\//);
});
test('El permiso temporal de Comunicación está ligado a su ruta y no autoriza actas',async t=>{
  t.mock.method(globalThis,'fetch',async()=>{throw Error('offline');});
  t.mock.method(console,'warn',()=>{});
  const result=await call('edicion',press,{headers:{'X-Club-Request':'1'}});
  assert.equal(result.status,202);
  const {transfer}=await result.json();
  const valid=path=>checkGrant(new Request(service+path,{headers:{origin:clubOrigin,'X-Club-Pass':transfer}}),env.CLUB_TRANSFER_KEY);
  assert.equal(await valid('/edicion'),true);
  assert.equal(await valid('/actas'),false);
  assert.equal(await valid('/noticias'),false);
});
test('Las imágenes requieren permiso. Solo se sirven al lector si una noticia publicada las usa',async t=>{
  const values=new Map();
  const bindings={...env,BUCKET:{put:(k,v,o)=>values.set(k,{...o,body:v}),get:k=>values.get(k)}};
  const body=await readFile('public/img/home/ondoan.webp');
  const headers={origin:clubOrigin,'Content-Type':'image/webp','X-Club-Request':'1'};
  const upload=(user,bytes)=>call('fotos',user,{method:'POST',headers,body:bytes},bindings);
  assert.equal((await upload(reader,body)).status,403);
  assert.equal((await upload(press,'<svg/>')).status,415);
  assert.equal((await upload(press,new Uint8Array(1600001))).status,413);
  const {id}=await (await upload(press,body)).json();
  assert.ok(id.startsWith('img-'));
  const photo=user=>call('fotos/'+id,user,{},bindings);
  assert.equal((await photo(press)).headers.get('content-type'),'image/webp');
  let items=[];
  t.mock.method(globalThis,'fetch',async()=>Response.json({items}));
  assert.equal((await photo(reader)).status,404);
  items=[{photo:id,gallery:[]}];
  assert.equal((await photo(reader)).status,200);
  assert.equal((await photo({})).status,403);
});

test('Preparar y programar otro campus conserva la edición previa y solo destaca una',async()=>{
  const {newCampusEdition}=await import('../news.mjs');
  const winter=initialNews()[0],before=structuredClone(winter);
  const a=newCampusEdition('n-'+crypto.randomUUID());
  assert.equal(a.category,'campus');
  assert.equal(a.photo,'campus');
  assert.notEqual(a.id,winter.id);
  for(const k of ['start','end','team','game','credit'])assert.equal(a[k],'');
  assert.deepEqual(a.gallery,[]);
  for(const k of ['eu','es'])assert.ok(Object.values(a[k]).every(v=>v===''));
  a.es.title='Campus de primavera';a.eu.title='Udaberriko kanpusa';
  a.es.intro='Consulta la convocatoria';a.eu.intro='Kontsultatu deialdia';
  a.start='2026-12-27T09:00';a.end='2027-03-31T23:59';a.slot=2;
  const draft=edit(null,'draft',a),scheduled=edit(draft,'publish',a);
  const data={...calendar,news:publishedFeed([scheduled],now)};
  assert.equal(data.news.items.length,0);
  assert.equal(data.news.next,a.start);
  data.news=publishedFeed([scheduled],a.start);
  const issue=homeEdition(data,'2026-12-27',true);
  assert.equal(issue.slides[1].key,a.id);
  assert.ok(!issue.slides.concat(issue.front).some(s=>s.key===winter.id));
  assert.equal(readStory(data,'2026-12-27',false,winter.id).key,winter.id);
  assert.deepEqual(winter,before);
  assert.deepEqual(publishedFeed([scheduled],a.end).items,[]);
});
