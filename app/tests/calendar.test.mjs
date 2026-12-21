import test from 'node:test';
import assert from 'node:assert/strict';
import {acceptsCalendar,retainSuspensions} from '../api/calendar.mjs';

const game={id:'gisaski-1',homeId:'escuela',awayId:'',day:'2026-12-19',hour:'12:15',town:'Bergara',venue:'A',round:'Jornada 1',stage:'s',score:null,status:'scheduled'};
const other={...game,id:'gisaski-2',hour:'13:00'};
const replacement={...game,id:'gisaski-3',hour:'10:00',homeId:'',awayId:'escuela'};
const fourth={...game,id:'gisaski-4',hour:'11:30'};
const data={version:1,season:'2026/27',updated:'2026-12-20T23:42:25Z',teams:{escuela:{},otra:{},oro:{pilot:true}},
  stages:{s:{name:'Jornada de escuelas · 19 Dic.'},liga:{name:'Liga regular'}},games:[game,other]};
const check=(games,old=data)=>acceptsCalendar(old,{...data,games},Date.parse(data.updated));

test('Los emparejamientos de una misma jornada escolar se pueden reemplazar uno por uno',()=>{
  assert.equal(check([replacement,fourth]),true);
  assert.equal(check([other,fourth]),true);
  assert.equal(check([other]),false);
  assert.equal(check([replacement]),false);
  assert.equal(check([replacement,replacement]),false);
  for(const change of [{day:'2026-12-20'},{stage:'liga'},{round:'Jornada 2'},{homeId:'otra'},{venue:'B'},{town:'Arrasate'},{id:'feb-4'}]){
    assert.equal(check([replacement,{...fourth,...change}]),false);
  }
});
test('Se conservan los resultados, los partidos del piloto y los demás campeonatos',()=>{
  const final={...game,score:[42,41],status:'final'};
  const previous={...data,games:[final,other]};
  assert.equal(check([replacement,fourth],previous),false);
  assert.equal(check([game,other],previous),false);
  assert.equal(check([final,fourth],previous),true);
  for(const change of [{homeId:'oro'},{stage:'liga'},{status:'postponed'}]){
    assert.equal(check([other,{...fourth,...change}],{...data,games:[other,{...game,...change}]}),false);
  }
  assert.equal(check([{...game,players:[]},other]),false);
  assert.equal(check([{...game,score:[-1,12]},other]),false);
});

test('Una concentración escolar suspendida y retirada mantiene su equipo y su fase',()=>{
  const stage='gis-29-619-17-1';
  const suspended={...game,status:'suspended',stage};
  const old={...data,games:[suspended,other],competitions:{a:{}},teams:{escuela:{entries:[{stage}]}},
    stages:{...data.stages,[stage]:{name:'Jornada de escuelas · 19 Dic.',competition:'a'}}};
  const fresh=()=>({...data,games:[other],stages:{...data.stages},teams:{},competitions:{}});
  const result=retainSuspensions(old,fresh());
  assert.equal(acceptsCalendar(old,result,Date.parse(data.updated)),true);
  assert.equal(result.teams.escuela.entries.length,1);
  assert.equal(result.games.find(g=>g.id===game.id).archived,true);
  assert.equal(retainSuspensions(old,result).games.length,2);
  for(const diff of [{score:[18,20]},{status:'scheduled'},{day:'2027-02-01'},{stage:'liga'}]){
    assert.equal(retainSuspensions({...old,games:[{...suspended,...diff}]},fresh()).games.length,1);
  }
});
