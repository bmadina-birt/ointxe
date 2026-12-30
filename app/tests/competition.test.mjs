import test from 'node:test';
import assert from 'node:assert/strict';
import season from '../public/temporada.json' with {type:'json'};
import {activeEntry,situation} from '../competition.mjs';
import {personalSchedule,trackSchedule} from '../matchday.mjs';
import {checks} from '../agenda-health.mjs';

const today='2026-12-28',es=x=>x,eu=(_,x)=>x;
const oro='jma-ointxe-oro-2026',key='gis-29-618-8-1';
const gip=n=>'gisaski-29-618-'+n;
const model=(id,data=season)=>situation(data,id,today,es);
function complete(){
  const data=structuredClone(season);
  for(const row of data.stages[key].table)row.played=14;
  return data;
}

test('El cuadro de Oro se deriva de las posiciones y se mantiene fuera de la agenda',()=>{
  const data=complete(),before=JSON.stringify(data.games);
  data.stages[key].table.reverse();
  const s=model(oro,data);
  assert.equal(s.row.position,4);
  assert.equal(s.next,undefined);
  assert.ok(s.finished&&s.waiting&&s.conditional);
  assert.deepEqual(s.projection.bracket.map(pair=>pair.map(r=>r.position)),[[2,5],[3,4]]);
  assert.match(s.projection.detail,/Aldapeta/);
  assert.match(s.source,/2026-2027-5.pdf#page=16$/);
  assert.equal(JSON.stringify(data.games),before);
  assert.equal(situation(data,oro,'2027-01-11',es).projection,null);
  assert.equal(situation(data,oro,today,eu).projection.goal,'Igoera fasea');
  data.stages[key].table.at(-1).played=13;
  assert.equal(model(oro,data).finished,false);
  data.stages[key].table[0].position=4;
  assert.equal(model(oro,data).projection,null);
  assert.equal(model(oro,{...data,season:'2025/26'}),null);
});

test('El resultado del acceso, el amistoso y los dos grupos de participación no se mezclan',()=>{
  const a=model(gip(748)),b=model(gip(747));
  assert.equal(a.projection.goal,'Rendimiento Plata');
  assert.deepEqual(a.access[0].score,[64,74]);
  assert.equal(b.projection.goal,'A-2');
  assert.equal(b.key,'gis-29-618-168-4');
  const data=structuredClone(season);
  const tie=data.games.find(g=>g.id===a.access[0].id);
  tie.score=[75,74];
  assert.equal(model(gip(748),data).projection.goal,'A-1');
  tie.score=null;
  assert.equal(model(gip(748),data).projection.goal,'Acceso a Plata');
  tie.day='2027-01-04';
  assert.equal(model(gip(748),data).projection,null);
  assert.equal(model(gip(748),data).next.id,tie.id);
  assert.equal(model(gip(88)).projection.goal,'A-2');
  assert.match(model(gip(88)).projection.detail,/119–126/);
  assert.equal(model(gip(1012)).projection.goal,'A-1');
});

test('Se usa la segunda fase por fecha, los puestos con cero partidos no tienen proyección',()=>{
  for(const n of [811,813]){
    const id=gip(n);
    const s=model(id);
    assert.equal(s.key,'gis-29-618-10-8');
    assert.equal(s.previous.length,1);
    assert.equal(s.projection.goal,'B-'+s.row.position);
    assert.equal(personalSchedule(season,[id],today).teams[0].phase,s.key);
  }
  assert.equal(model(gip(704)).projection,null);
  assert.equal(model('gisaski-29-619-1005').school,true);
  assert.equal(model('gisaski-29-620-31').projection,null);
});

test('LF2 preserva el orden deportivo y separa los puestos sin derecho a ascenso',()=>{
  const s=model('smartlog-lf2-2026');
  assert.deepEqual(s.zones.find(z=>z.label==='Fase de ascenso').positions,[2,4,5]);
  assert.deepEqual(s.zones.find(z=>z.label==='Descenso').positions,[12,13,14]);
  assert.equal(s.row.position,1);
});

test('Una nueva fase sin tabla sustituye la previsión y se anuncia una vez por equipo',()=>{
  const data=complete();
  const before=trackSchedule(null,data,today);
  const stage='nuevo';
  data.stages[stage]={name:'Segunda fase',kind:'promotion',competition:data.stages[key].competition,table:[]};
  data.teams[oro].entries.push({stage});
  const first={id:'nuevo1',homeId:oro,awayId:'',hour:'11:00',venue:'Ibarra',stage,day:'2027-01-09',status:'scheduled'};
  data.games.push({...first,id:'nuevo2',day:'2027-01-16'},first);
  const s=model(oro,data);
  assert.equal(activeEntry(data,oro,today).stage,stage);
  assert.equal(s.next.id,'nuevo1');
  assert.equal(s.projection,null);
  assert.equal(s.waiting,false);
  const next=trackSchedule(before,data,today);
  assert.equal(next.changes.nuevo1.phase,stage);
  assert.equal(next.changes.nuevo2,undefined);
  const matchDay=trackSchedule(next,data,first.day);
  assert.equal(matchDay.changes.nuevo1.phase,stage);
  assert.deepEqual(Object.keys(trackSchedule(matchDay,data,'2027-01-10').changes),[]);
  delete next.changes.nuevo1;
  assert.deepEqual(Object.keys(trackSchedule(next,data,today).changes),[]);
  assert.deepEqual(Object.keys(trackSchedule(null,data,today).changes),[]);
});

test('Las incidencias distinguen transición, dato pendiente, posibles duplicados y escuelas',()=>{
  const d=complete(),ids=Object.keys(d.teams);
  const c=checks(d,ids,today,es);
  assert.equal(c.waiting.length,6);
  assert.equal(c.late.length,1);
  assert.equal(c.late[0].id,'gisaski-3294493');
  assert.equal(c.conflicts.length,0);
  assert.equal(c.duplicates.length,0);
  d.games.push({...c.late[0],id:'copy'});
  const next=checks(d,ids,today,es);
  assert.equal(next.duplicates.length,1);
  assert.equal(next.conflicts.length,0);
});

test('El ascenso de Oro publicado sustituye al cuadro estimado sin inventar una final',()=>{
  const data=complete(),stage='gis-29-618-8-3';
  data.stages[stage]={name:'Liga regular · FA LV',kind:'league',competition:data.stages[key].competition,table:[]};
  data.teams[oro].entries.push({stage});
  data.games.push({id:'semifinal',homeId:oro,awayId:'',stage,day:'2027-01-09',status:'scheduled'});
  const s=model(oro,data);
  assert.equal(s.next.id,'semifinal');
  assert.equal(s.projection,null);
  assert.equal(s.conditional,true);
  assert.match(s.source,/#page=16$/);
  assert.match(s.phaseNote,/Liga Vasca/);
  assert.match(situation(data,oro,today,eu).phaseNote,/Euskal Ligara/);
  assert.equal(data.games.filter(g=>g.stage===stage).length,1);
  data.stages[stage].name='Otra fase';
  assert.equal(model(oro,data).phaseNote,'');
});

test('Los dos grupos de participación distinguen el acceso a la final y esperan a que se juegue para ordenar',()=>{
  for(const [suffix,group,page] of [['167-9','A-1',18],['168-8','A-2',19]]){
    const data=complete(),stage='gis-29-618-'+suffix;
    const table=data.stages[key].table.map(r=>({...r,played:0}));
    data.stages[stage]={name:'Segunda fase · '+group,kind:'league',table};
    data.teams[oro].entries.push({stage});
    data.games.push({id:'apertura',homeId:oro,awayId:'',stage,day:'2027-01-09',status:'scheduled'});
    const s=model(oro,data);
    assert.equal(s.total,14);
    assert.ok(s.phaseNote.includes(group));
    assert.ok(situation(data,oro,today,eu).phaseNote.includes(group));
    assert.ok(s.source.endsWith('#page='+page));
    assert.deepEqual(s.zones,[]);
    assert.equal(s.projection,null);
    for(const row of table)row.played=1;
    assert.deepEqual(model(oro,data).zones.map(z=>z.positions),group==='A-1'?[[1,2]]:[]);
    table.pop();
    assert.equal(model(oro,data).phaseNote,'');
    assert.deepEqual(model(oro,data).zones,[]);
  }
});
