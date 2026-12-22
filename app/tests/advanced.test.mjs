import {test} from 'node:test';
import assert from 'node:assert/strict';
import {aggregate,displayStat,extended,suggestions} from '../advanced.mjs';
import {playerStats} from '../domain.mjs';
import {reportMessage} from '../language.mjs';

const line={name:'Ejemplo',number:'9',played:true,points:3,free_throws:1,twos:1,threes:0,
  box:{seconds:602,ftAttempts:1,twoAttempts:2,threeAttempts:0,rebounds:4,plusMinus:-6,rating:3}};
const next={...line,name:'EJEMPLO',number:'18',points:2,free_throws:0,box:{...line.box,
  seconds:661,ftAttempts:3,twoAttempts:3,threeAttempts:0,plusMinus:11}};
test('FEB acumula aciertos e intentos, promedia tiempos y excluye ausencias y otras competiciones',()=>{
  const games=[line,next,{...line,played:false},{...line,box:undefined}].map(p=>({players:[p]}));
  const [row]=extended(playerStats(games),games);
  assert.equal(row.count,2);
  assert.equal(row.points,5);
  assert.equal(displayStat(row,'avg'),'2,5');
  assert.equal(displayStat(row,'minutes'),'10:32');
  assert.equal(displayStat(row,'plusMinus'),'+5');
  assert.equal(displayStat(row,'rebounds'),'8');
  assert.equal(displayStat(row,'ftPct'),'25,0 %');
  assert.deepEqual(row.shots.twoPct,[2,5]);
  assert.equal(displayStat(row,'threePct'),'–');
  assert.equal(displayStat(row,'assists'),'–');
  assert.equal(displayStat(aggregate([line,{...next,box:{...next.box,plusMinus:null}}]),'plusMinus'),'–');
  assert.equal(displayStat(aggregate([]),'minutes'),'–');
});
test('Las sugerencias no copian estadísticas, la propia hoja ni dorsales sin nombre',()=>{
  const cases=[
    {id:'nueva',players:[{name:'Otra',number:'7'}]},
    {id:'segunda',players:[next]},
    {id:'primera',players:[line]},
    {id:'foto',origin:'fvb',verified:false,players:[{name:'Pendiente',number:'8'}]},
    {id:'foto2',origin:'fvb',verified:true,players:[{name:'Validado',number:'6'},{name:'#7',number:'7'}]}];
  assert.deepEqual(suggestions(cases,'nueva'),[{name:'Validado',number:'6'},{name:'Pendiente',number:'8'},{name:'EJEMPLO',number:'18'}]);
  assert.equal(reportMessage('Comprueba los nombres leídos',true),'Egiaztatu irakurritako izenak.');
});
