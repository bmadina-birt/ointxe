import test from 'node:test';
import assert from 'node:assert/strict';
import season from '../public/temporada.json' with {type:'json'};
import {record,ics} from '../domain.mjs';
import {differentScore,shouldCheck,unresolved} from '../scoreboard.mjs';
import {clubRequest} from '../requests.mjs';
import worker from '../dist/server/index.js';

const txiki=season.games.find(g=>g.id==='gisaski-3294515');
test('Bergara–Aritu muestra el acta sin sustituir el resultado federativo',()=>{
  const game={...txiki,score:[20,0]};
  assert.deepEqual(differentScore(game),[34,41]);
  assert.deepEqual(record([game],game.awayId),{won:0,lost:1,n:1,pf:0,pa:20,form:['l']});
  assert.equal(differentScore({...game,score:[34,41]}),null);
  assert.equal(differentScore({...game,score:null}),null);
  assert.equal(differentScore({...game,id:'otro'}),null);
  assert.equal(differentScore({...game,awayId:'otro'}),null);
  assert.equal(differentScore({...game,day:'2026-11-13'}),null);
});
test('Un partido sin resultado no cuenta como derrota y una suspensión no se exporta al calendario',()=>{
  const missing={...txiki,score:null,status:'scheduled'};
  const off={...missing,status:'suspended'};
  assert.equal(unresolved(missing,'2026-12-21'),true);
  assert.equal(unresolved(missing,'2026-12-12'),false);
  assert.equal(unresolved({...missing,stage:'gis-29-619-17-15'},'2026-12-21'),false);
  assert.equal(unresolved(off,'2026-12-21'),true);
  assert.equal(record([missing,off],missing.awayId).n,0);
  assert.doesNotMatch(ics([off],'https://example.org'),/BEGIN:VEVENT/);
});
test('Se reutiliza la lectura reciente de agenda al abrir o recuperar la pestaña',()=>{
  const check={version:'A',at:10};
  assert.equal(shouldCheck(undefined,'A',11),true);
  assert.equal(shouldCheck(check,'A',11),false);
  assert.equal(shouldCheck(check,'A',10+30*60*1000),true);
  assert.equal(shouldCheck(check,'B',11),true);
  assert.equal(shouldCheck(check,'A',9),true);
});
test('La caché solo cubre la agenda. Una recarga manual va a la fuente y el fallo de caché no impide leer',async t=>{
  const before=Object.getOwnPropertyDescriptor(globalThis,'caches');
  t.after(()=>{if(before)Object.defineProperty(globalThis,'caches',before);else delete globalThis.caches;});
  let result,calls=0,writes=0,task;
  const cache={
    async match(){return result?.clone();},
    async put(key,value){
      writes++;
      assert.equal(key.headers.has('authorization'),false);
      assert.match(key.url,/api\/agenda/);
      assert.match(value.headers.get('cache-control'),/max-age=600/);
      result=value;
    }
  };
  Object.defineProperty(globalThis,'caches',{configurable:true,value:{default:cache}});
  const ctx={waitUntil(p){task=p;}};
  const get=async (path,options={})=>worker.fetch(new Request('https://club.example'+path,options),{},ctx);
  t.mock.method(globalThis,'fetch',async (url,options)=>{
    if(typeof url==='string')return get(url,options);
    return Response.json({edition:++calls});
  });
  const first=await clubRequest('/api/agenda');
  await task;
  assert.equal((await first.json()).edition,1);
  const next=await clubRequest('/api/agenda');
  assert.match(next.headers.get('cache-control'),/no-store/);
  assert.equal((await next.json()).edition,1);
  assert.equal((await get('/api/actas')).status,403);
  assert.equal((await (await get('/api/perfil')).json()).editor,false);
  assert.equal(writes,1);
  const force=await clubRequest('/api/agenda',undefined,true);
  await task;
  assert.equal((await force.json()).edition,2);
  assert.equal(writes,2);
  cache.match=async()=>{throw Error('offline');};
  cache.put=async()=>{throw Error('offline');};
  assert.equal((await (await clubRequest('/api/agenda')).json()).edition,3);
  await task;
});
