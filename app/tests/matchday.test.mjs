import test from 'node:test';
import assert from 'node:assert/strict';
import {matchday,personalSchedule,byArena,summaryText,trackSchedule} from '../matchday.mjs';
import {add} from '../domain.mjs';
import {portalWorker} from '../portal/worker.mjs';
import {orderedGames,orderedTeams} from '../team-order.mjs';
import season from '../public/temporada.json' with {type:'json'};

const today='2026-12-28',game={id:'g1',homeId:'lana',awayId:'',home:'Lana Ointxe',away:'Rival',
  day:'2027-01-09',hour:'12:00',venue:'pol. ibarra',town:'ARETXABALETA',stage:'one',status:'scheduled',score:null};
const pending={...game,id:'g2',venue:''};
const postponed={...game,id:'g3',status:'postponed'};
const other={...game,id:'g4',homeId:'other',hour:'18:00',venue:'IBARRA KIROLDEGIA Aretxabaleta (Guipúzcoa)',town:''};
const fixture=games=>({version:1,season:'2026/27',updated:'2026-12-28T15:00:00+01:00',
  teams:{lana:{entries:[{stage:'one'}]},other:{entries:[{stage:'one'}]}},
  stages:{one:{competition:'c',table:[{club:'lana',position:3,played:2}]}},competitions:{c:{rules:[]}},games});

test('La jornada del 9 y 10 de enero separa el aplazado de las trece citas con hora y pista',()=>{
  const games=orderedGames(season.games,orderedTeams(season.teams)).filter(g=>g.day>='2027-01-04'&&g.day<='2027-01-10');
  const parts=matchday(games);
  assert.deepEqual([parts.games.length,parts.home,parts.away,parts.pending.length],[13,8,5,0]);
  assert.deepEqual(parts.off.map(g=>g.id),['gisaski-3294189']);
  const venues=byArena(parts.games,g=>g.venue);
  assert.equal(venues.find(v=>v.label==='Ibarra · Aretxabaleta').games.length,3);
  assert.equal(venues.find(v=>v.label==='Musakola · Arrasate').games.length,4);
  assert.equal(venues.reduce((total,v)=>total+v.games.length,0),13);
});

test('Los aplazados con hora y las pistas sin publicar no se cuentan dos veces ni se anuncian como seguros',()=>{
  const list=[game,pending,postponed,{...game,id:'g5',status:'pending'},other,{...game,id:'g6',hour:''}];
  const parts=matchday(list);
  assert.deepEqual(parts.games,[game,other]);
  assert.deepEqual(parts.off,[postponed]);
  assert.deepEqual(parts.pending.map(g=>g.id),['g2','g5','g6']);
  const text=summaryText([pending,postponed],{t:s=>s,range:'4 – 10',full:d=>d,cat:()=> 'Infantil',
    status:()=> 'Aplazado',placeName:g=>g.venue});
  assert.match(text,/Por confirmar · 12:00/);
  assert.match(text,/Aplazado · Infantil/);
  assert.doesNotMatch(text,/ibarra/);
});

test('Dos favoritos conservan su último resultado aunque falte la nueva fase. Un derbi se muestra una sola vez',()=>{
  const last={...game,id:'derby',awayId:'other',score:[50,60],day:'2026-12-18'};
  const later={...game,id:'g7',day:'2027-01-24'};
  const schedule=personalSchedule(fixture([last,postponed,pending,game,later]),['other','lana'],today);
  assert.equal(schedule.week,'2027-01-04');
  assert.deepEqual(schedule.first,[game]);
  assert.deepEqual(schedule.later,[later]);
  assert.deepEqual(schedule.results,[last]);
  assert.equal(schedule.teams[0].next,undefined);
  assert.equal(schedule.teams[1].row.position,3);
  const none=personalSchedule(fixture([pending,postponed]),['lana'],today);
  assert.equal(none.week,'');
  assert.equal(none.off.length,1);
  assert.equal(none.pending.length,1);
});

test('Los avisos de hora, pista, día y estado duran hasta el día del partido, salvo lectura, resultado o cambio de curso',()=>{
  const before=trackSchedule(null,fixture([game]),today);
  assert.deepEqual(Object.keys(before.changes),[]);
  assert.equal(before.slots.g1.home,undefined);
  for(const diff of [{venue:'Musakola'},{day:'2027-01-10'},{hour:'11:00'},{status:'postponed'}]){
    const after=fixture([{...game,...diff}]);
    const next=trackSchedule(before,after,today);
    assert.deepEqual(next.changes.g1.before,before.slots.g1);
    const weekLater=trackSchedule(next,after,'2027-01-04');
    assert.deepEqual(weekLater.changes.g1,next.changes.g1);
    const matchDay=trackSchedule(weekLater,after,after.games[0].day);
    assert.deepEqual(matchDay.changes.g1,next.changes.g1);
    const played=fixture([{...after.games[0],score:[67,71]}]);
    assert.equal(trackSchedule(matchDay,played,after.games[0].day).changes.g1,undefined);
    assert.equal(trackSchedule(matchDay,after,add(after.games[0].day,1)).changes.g1,undefined);
    assert.equal(trackSchedule(next,{...after,season:'2027/28'},today).changes.g1,undefined);
    delete next.changes.g1;
    assert.equal(trackSchedule(next,after,after.games[0].day).changes.g1,undefined);
  }
  const fresh=trackSchedule(before,fixture([{...game,venue:'POL. IBARRA'},other]),today);
  assert.equal(fresh.changes.g1,undefined);
  assert.equal(fresh.changes.g4.before,null);
  assert.deepEqual(trackSchedule(fresh,fixture([other]),other.day).changes.g4,fresh.changes.g4);
  assert.equal(trackSchedule(fresh,fixture([{...other,score:[20,0]}]),today).changes.g4,undefined);
});

test('Suscripción pública limitada a los equipos elegidos, con UID estable, cancelaciones y sin sesión en origen',async t=>{
  const worker=portalWorker(null);
  const request=(suffix,method='GET')=>worker.fetch(new Request('https://example.test/api/calendario.ics'+suffix,
    {method,headers:{cookie:'secret=never',Authorization:'Bearer never'}}),{},{});
  let data=fixture([game,other,pending,postponed,{...postponed,id:'g5',hour:''}]);
  const calls=[];
  t.mock.method(globalThis,'fetch',async (url,options)=>{
    calls.push([url,options.headers]);
    return Response.json(data);
  });
  for(const suffix of ['','?equipos=','?equipos=lana&extra=yes','?equipos=../actas','?equipos=lana&equipos=other']){
    assert.equal((await request(suffix)).status,400);
  }
  assert.equal((await request('?equipos=lana','POST')).status,405);
  assert.equal(calls.length,0);
  assert.equal((await request('?equipos=inexistente')).status,404);
  const calendar=await request('?equipos=lana');
  assert.match(calendar.headers.get('content-type'),/^text\/calendar/);
  assert.match(calendar.headers.get('x-robots-tag'),/noindex/);
  assert.equal(calendar.headers.has('set-cookie'),false);
  const first=await calendar.text();
  assert.match(first,/UID:g1@ointxe-arrasate/);
  assert.match(first,/DTSTART:20270109T110000Z/);
  assert.match(first,/UID:g3@[^]*STATUS:CANCELLED/);
  assert.match(first,/UID:g5@[^]*STATUS:CANCELLED\r\nDTSTART;VALUE=DATE:20270109/);
  assert.doesNotMatch(first,/g2@|g4@|secret|never|example.test/);
  assert.equal((await (await request('?equipos=lana')).text()),first);
  assert.equal((await (await request('?equipos=lana','HEAD')).text()),'');
  data={...fixture([{...game,hour:'11:00'},other]),updated:'2026-12-29T15:00:00+01:00'};
  const second=await (await request('?equipos=lana,other')).text();
  assert.match(second,/UID:g1@ointxe-arrasate/);
  assert.match(second,/UID:g4@ointxe-arrasate/);
  assert.match(second,/DTSTART:20270109T100000Z/);
  assert.ok(+second.match(/SEQUENCE:(\d+)/)[1]>+first.match(/SEQUENCE:(\d+)/)[1]);
  assert.ok(calls.every(([url,headers])=>url.endsWith('/agenda')&&Object.keys(headers).join()==='Accept'));
  data.games[0].players=[{name:'privado'}];
  assert.equal((await request('?equipos=lana')).status,503);
});
