import assert from 'node:assert/strict';
import test from 'node:test';
import {generateKeyPair,SignJWT} from 'jose';
import {allowed,readReview,reconcile,refreshContinuity,withFallback} from '../portal/continuity.mjs';
import {agendaHealth,health,nextReview} from '../agenda-health.mjs';
import {portalWorker} from '../portal/worker.mjs';
import season from '../public/temporada.json' with {type:'json'};

const es=x=>x;
const today='2026-12-28',stamp=Date.parse(today+'T19:00:00+01:00');
const data={...season,updated:new Date(stamp).toISOString()};
const ids=Object.keys(data.teams);
const game=data.games.find(g=>g.id==='gisaski-3290613');
const prev={...data,updated:'2026-12-27T20:45:00.000Z'};
const clocks=Object.fromEntries(data.games.filter(g=>g.stage.startsWith('gis-29-620-')).map(g=>[g.id,[g.day,g.hour]]));
const report={times:{...clocks,[game.id]:['2027-02-13','18:00']},scores:[]};
const fresh={last:{phase:'done',finished:data.updated},status:{calendar:data.updated},storage:'r2',backup:data.updated,
  review:reconcile(data,report,null)};

function bucket(){
  const files=new Map();
  return {files,head:key=>files.get(key),get:key=>files.get(key),async put(key,raw,options){
    const value={customMetadata:options.customMetadata,etag:'123',
      json:()=>new Response(raw).json(),arrayBuffer:()=>new Response(raw).arrayBuffer()};
    files.set(key,value);
    return value;
  }};
}

test('El contraste se resuelve solo, conserva las diferencias al fallar la fuente y no mezcla temporadas',()=>{
  const r=reconcile(prev,report);
  assert.equal(r.checked,57);
  assert.equal(r.conflicts.length,1);
  assert.equal(r.conflicts[0].id,game.id);
  const partial=reconcile(data,null,r);
  assert.equal(partial.conflicts[0].checkedAt,prev.updated);
  assert.equal(partial.incompleteSince,data.updated);
  const restored=reconcile(data,{times:clocks},partial);
  assert.equal(restored.conflicts.length,0);
  assert.equal(restored.incompleteSince,null);
  assert.equal(reconcile({...data,season:'2027/28'},null,partial).conflicts.length,0);
  const changed=structuredClone(data);
  changed.games.find(g=>g.id===game.id).day='2027-02-20';
  assert.equal(reconcile(changed,null,r).conflicts.length,0);
  const altered=reconcile(data,{times:{...clocks,[game.id]:['2027-02-13','<img>']},players:['x']});
  assert.equal(altered.checked,56);
  assert.ok(!JSON.stringify(altered).includes('players'));
});

test('Dirección solo interviene por fechas próximas, fallos persistentes, huecos de respaldo o marcadores distintos',()=>{
  const normal=health(data,ids,today,es,fresh,stamp);
  assert.equal(normal.c.watch.length,1);
  assert.equal(normal.c.late.length,1);
  assert.equal(normal.count,0);
  assert.equal(health(data,ids,'2027-02-10',es,fresh,stamp).c.conflicts.length,1);
  assert.equal(health(data,ids,'2027-02-09',es,fresh,stamp).c.conflicts.length,0);
  const scored=data.games.find(g=>g.stage.startsWith('gis-29-620-')&&g.score);
  const review=reconcile(data,{times:clocks,scores:[scored.id]});
  assert.equal(reconcile(data,{times:clocks,unverified:[scored.id]},review).conflicts.length,1);
  assert.equal(reconcile(data,{times:clocks,scores:[]},review).conflicts.length,0);
  assert.equal(health(data,ids,today,es,{...fresh,review},stamp).c.conflicts[0].game.id,scored.id);
  for(const [phase,minutes,count] of [['error',1,1],['start',2,0],['start',21,1]]){
    const last={phase,started:new Date(stamp-60000*minutes).toISOString()};
    assert.equal(health(data,ids,today,es,{...fresh,last},stamp).count,count);
  }
  assert.equal(health(data,ids,today,es,{...fresh,backup:null},stamp).count,1);
  assert.ok(health(data,ids,today,es,null,stamp).count>0);
  assert.ok(health(data,ids,today,es,fresh,stamp+61*3600000).count>0);
  assert.equal(health(data,ids,today,es,{...fresh,review:reconcile(data,null)},stamp).count,0);
  const render=t=>agendaHealth({data,t,now:today,ids,label:id=>id,esc:v=>v,shortDay:v=>v},fresh,stamp);
  assert.match(render(es),/Sin tareas para el club/);
  assert.match(render((_,eu)=>eu),/Klubak ez du ezer egin behar/);
});

test('La próxima ejecución se calcula en hora de Madrid, incluidos fines de semana y cambios de hora',()=>{
  for(const [instant,day,hour] of [
    ['2026-12-28T17:16Z','2026-12-28','18:17'],
    ['2026-12-28T17:17Z','2026-12-30','18:17'],
    ['2027-03-27T20:38Z','2027-03-28','21:37'],
    ['2027-03-28T19:38Z','2027-03-29','18:17'],
    ['2027-10-30T19:37Z','2027-10-31','21:37']
  ])assert.deepEqual(nextReview(instant),{day,hour});
});

test('La única identidad aceptada es la del flujo de agenda en main con su audiencia específica',async()=>{
  const keys=await generateKeyPair('RS256');
  const claims={iss:'https://token.actions.githubusercontent.com',repository:'bmadina-birt/ointxe',
    repository_id:'1476898409',repository_owner_id:'67912572',ref:'refs/heads/main',
    workflow_ref:'bmadina-birt/ointxe/.github/workflows/agenda.yml@refs/heads/main',
    event_name:'schedule',aud:'ointxe-continuity'};
  const sign=body=>new SignJWT({...claims,...body}).setIssuedAt().setNotBefore('0s')
    .setExpirationTime('5m').setProtectedHeader({alg:'RS256'}).sign(keys.privateKey);
  assert.equal(await allowed(await sign({}),keys.publicKey),true);
  for(const field of ['repository','repository_id','repository_owner_id','ref','event_name','workflow_ref','aud','iss']){
    assert.equal(await allowed(await sign({[field]:'other'}),keys.publicKey),false);
  }
  assert.equal(await allowed('',keys.publicKey),false);
});

test('El control solo copia la agenda de Neon. La reserva sirve la web y la suscripción ante averías, nunca datos privados',async t=>{
  const store=bucket(),worker=portalWorker(null);
  let live=data;
  t.mock.method(globalThis,'fetch',async()=>live?Response.json(live):new Response(null,{status:503}));
  const request=(path,init)=>worker.fetch(new Request('https://test.invalid/api/'+path,init),{OINTXE_MEDIA:store},{});
  for(const path of ['seguimiento','operaciones','actas','panel.js']){
    assert.equal((await request(path)).status,403);
  }
  assert.equal((await request('seguimiento',{method:'POST',body:'{}'})).status,403);
  assert.equal(store.files.size,0);
  const input={updated:data.updated,season:data.season,review:report,calendar:{players:['private']}};
  assert.ok(await refreshContinuity(store,input));
  assert.equal((await readReview(store)).checked,57);
  live={...data,players:[]};
  assert.equal(await refreshContinuity(store,input),false);
  live=prev;
  assert.equal(await refreshContinuity(store,{...input,updated:prev.updated}),false);
  assert.equal(store.files.size,2);
  live=null;
  const response=await request('agenda');
  assert.equal(response.headers.get('x-ointxe-agenda'),'reserva');
  assert.match(response.headers.get('cache-control'),/no-store/);
  assert.deepEqual(await response.json(),data);
  const ics=await request('calendario.ics?equipos=smartlog-lf2-2026');
  assert.equal(ics.status,200);
  assert.match(await ics.text(),/BEGIN:VCALENDAR/);
  assert.notEqual((await request('agenda/2025-26')).status,200);
  assert.equal((await withFallback(()=>Response.json({},{status:403}),store)).status,403);
  assert.equal((await withFallback(()=>{throw Error();},store)).status,200);
  live=data;
  assert.equal((await request('agenda')).headers.get('x-ointxe-agenda'),null);
});

test('En Pages la comprobación manual actualiza también la copia compartida y agrupa pulsaciones',async t=>{
  const original=Object.getOwnPropertyDescriptor(globalThis,'caches');
  t.after(()=>original?Object.defineProperty(globalThis,'caches',original):delete globalThis.caches);
  const copies=new Map();
  const cache={
    async match(key){return copies.get(key.url)?.clone();},
    async put(key,value){copies.set(key.url,value);}
  };
  Object.defineProperty(globalThis,'caches',{configurable:true,value:{default:cache}});
  let checked=stamp,live=prev;
  t.mock.method(Date,'now',()=>checked);
  const calls=t.mock.method(globalThis,'fetch',async(url,init)=>{
    assert.deepEqual(Object.keys(init.headers),['Accept']);
    return live?Response.json(live):new Response(null,{status:503});
  });
  const worker=portalWorker(null);
  const get=(force,path='agenda')=>{
    const headers=force?{'X-Club-Refresh':'1'}:{};
    return worker.fetch(new Request('https://test.invalid/api/'+path,{headers}),{},{waitUntil(){}});
  };
  assert.equal((await (await get(false)).json()).updated,prev.updated);
  live=data;
  assert.equal((await (await get(false)).json()).updated,prev.updated);
  assert.equal((await (await get(true)).json()).updated,data.updated);
  assert.equal((await (await get(false)).json()).updated,data.updated);
  checked+=29000;
  assert.equal((await (await get(true)).json()).updated,data.updated);
  assert.equal(calls.mock.callCount(),2);
  checked+=1000;
  live=null;
  assert.equal((await get(true)).status,503);
  assert.equal(calls.mock.callCount(),3);
  assert.equal((await (await get(false)).json()).updated,data.updated);
  copies.set('https://test.invalid/api/agenda/2025-26',Response.json({past:true}));
  assert.equal((await (await get(true,'agenda/2025-26')).json()).past,true);
  assert.equal((await get(true,'lf2')).status,404);
  assert.equal((await get(true,'actas')).status,403);
  assert.equal(calls.mock.callCount(),3);
});
