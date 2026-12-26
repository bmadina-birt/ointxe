import test from 'node:test';
import assert from 'node:assert/strict';
import {mean,breakdown,topGames,splitStage,summarize} from '../history.mjs';

test('La media pondera por partidos jugados, incluidos los ceros, sin imputar ausencias',()=>{
  const rows=[
    {season:'2026/27',games:3,points:9,total:7,included:5,partial:1,high:8,day:'2026-12-01',
      cup:{games:1,points:0,total:2,included:1,partial:0}},
    {season:'2026/27',games:1,points:12,total:2,included:2,partial:0,high:12,day:'2026-10-02'},
    {season:'2025/26',games:4,points:11,total:4,included:4,partial:0,high:7,day:'2025-10-02'}
  ];
  const {total,best,years}=summarize(rows);
  assert.equal(mean(total),'4,0');
  assert.equal(mean(years[1]),'5,3');
  assert.equal(best.high,12);
  assert.deepEqual(years.map(y=>y.incomplete),[false,true]);
  const [league,cup]=splitStage(rows[0]);
  assert.deepEqual(league,{games:2,points:9,total:5,included:4,partial:1});
  assert.equal(mean(cup),'0,0');
  assert.equal(mean({games:0,points:0}),'–');
});

test('El tanteo parcial no cuenta como acta completa. Récord con empate y sin dorsales anónimos',()=>{
  const reports=[
    {id:'a',players:[{name:'A',points:4,played:true},{name:'#9',points:12,played:true}]},
    {id:'b',origin:'hand',players:[{name:'B',points:4,played:true}]},
    {id:'c',players:[{name:'C',points:1,played:true}]}
  ];
  const rows=reports.map(included=>({included,status:'included'}));
  assert.deepEqual(breakdown([...rows,{status:'pending'},{status:'changed'}]),{total:5,included:3,partial:2});
  assert.deepEqual(topGames(reports).map(r=>r.id),['a','b']);
});
