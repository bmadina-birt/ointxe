import test from 'node:test';
import assert from 'node:assert/strict';
import season from '../public/temporada.json' with {type:'json'};
import {scoreRows,parsePlays,cleanGuide,paper} from '../pencil.mjs';
import {handPanel,startHandEditor} from '../hand-editor.mjs';
import {plan,inspect} from '../api/ingest.mjs';
import {rowsFor,selectedReports} from '../sheets.mjs';
import {reportData} from '../api/report.mjs';
import {suggestions} from '../advanced.mjs';

const game=plan(season,[]).find(g=>g.team==='gisaski-29-618-747');
const goal=game.score[game.side==='home'?0:1];
const source='https://www.afedegi.com/baloncesto/uploads/actas/baloncesto/test.jpg';
const marks=Array.from({length:goal},(_,i)=>['00',i+1]);
const bands=Array(2).fill(Array(28).fill([3100,3450]));
const item={...game,source,status:'photo',version:5,hash:'a'.repeat(64),guide:{marks,bands,privateText:'test'}};
const check={id:game.id,...inspect(item,season).meta};
test('Diferencias del tanteo, dorsales con cero y datos que se dejan en blanco',()=>{
  const rows=scoreRows(parsePlays('00/2 4/5, 00/6\n0/8'),8);
  assert.equal(rows.length,3);
  assert.deepEqual(rows[0],{number:'00',name:'#00',points:3,free_throws:1,twos:1,threes:0,played:true,started:null,fouls:null});
  assert.equal(rows[2].threes,1);
  for(const s of ['8/1 4/6','2/2 7/2 8/4','8/3 1/2','9/2','a/3 5/4','8/2 4/5','8/2 7/4x','']){
    assert.equal(scoreRows(parsePlays(s),4),null);
  }
  assert.equal(scoreRows(Array.from({length:19},(_,i)=>[String(i),i+1]),19),null);
});
test('Solo viajan lecturas numéricas válidas. El plan de sincronización no recibe las propuestas',()=>{
  assert.equal(paper(check),true);
  assert.equal(paper({status:'photo',source:'https://example.org/a.jpg'}),false);
  assert.deepEqual(check.guide,{marks,bands});
  assert.equal(cleanGuide({bands:[[null]],marks:[['1',4]]},4,true),null);
  assert.equal(cleanGuide({bands,marks:[]},2,false),null);
  assert.equal(inspect(item,season).report.origin,'hand');
  assert.equal(inspect({...item,guide:{bands,marks:[['1',4]]}},season).report,undefined);
  const next=plan(season,[{id:game.id,meta:{...check,pencil:marks}}]).find(p=>p.id===game.id);
  assert.ok(!('guide' in next.last||'pencil' in next.last));
});
test('La secuencia y la ficha guardada cuentan una sola vez, sin fingir revisión',()=>{
  const get=reports=>rowsFor(season,{team:game.team,checks:[check],reports}).find(r=>r.g.id===game.id);
  const entry=get([]);
  assert.equal(entry.status,'included');
  assert.equal(selectedReports([entry],false).length,1);
  assert.equal(entry.prepared[0].points,goal);
  const body={id:game.id,revision:0,players:entry.prepared,team:game.team,verified:true};
  assert.throws(()=>reportData(body,season),/nombres/);
  const draft={...body,revision:1,verified:false,players:entry.prepared.map(p=>({...p,name:'Prueba'})),origin:'hand'};
  assert.equal(get([draft]).prepared,false);
  assert.equal(selectedReports([get([draft])],false).length,1);
  assert.equal(selectedReports([get([draft])],true).length,0);
  assert.equal(suggestions([draft],'otro').length,1);
  assert.equal(selectedReports([get([{...draft,verified:true}])],true).length,1);
  const html=handPanel(entry,goal,s=>s);
  assert.match(html,/Tanteo por dorsal/);
  assert.match(html,/00\/1 /);
  assert.match(html,/Ampliar columnas/);
  assert.ok(!html.includes(source));
});
test('El editor añade y deshace tiros, rechaza excesos y conserva las ediciones',()=>{
  const fake=()=>({value:'',addEventListener(){},focus(){},select(){}});
  const nodes=Object.fromEntries(['#plays','#shirt','#running','#calculate','#undoPlay'].map(id=>[id,fake()]));
  const add=[1,2,3].map(points=>({dataset:{points}}));
  const root={querySelector:s=>nodes[s],querySelectorAll:()=>add};
  let saved=null;
  startHandEditor({root,entry:{check},goal:5,t:s=>s,fill:rows=>{if(saved)return false;saved=rows;return true;}});
  nodes['#shirt'].value='7';
  add[1].onclick();
  add[0].onclick();
  assert.equal(nodes['#calculate'].disabled,true);
  nodes['#undoPlay'].onclick();
  nodes['#shirt'].value='4';
  add[2].onclick();
  add[0].onclick();
  assert.equal(nodes['#plays'].value,'7/2 4/5');
  nodes['#calculate'].onclick();
  assert.deepEqual(saved.map(r=>r.points),[3,2]);
  nodes['#calculate'].onclick();
  assert.match(nodes['#running'].textContent,/conservar/);
});

test('Una propuesta v6, incluso exacta, nunca se convierte en una ficha ni en una secuencia aceptada',()=>{
  const sample=plan(season,[]).find(g=>g.stage.startsWith('gis-29-618-')&&g.score.every(v=>v>4&&v<100));
  const points=sample.score[sample.side==='home'?0:1];
  const rows=Array.from({length:points},(_,i)=>[0,190+i*3,'00',i+1,997,1000]);
  const draft={reverse:false,rows};
  const v6={...item,...sample,version:6,guide:{bands,marks:rows.map(r=>r.slice(2,4)),draft:{...draft,name:'ignorar'}}};
  const result=inspect(v6,season);
  assert.equal(result.report,undefined);
  assert.deepEqual(result.meta.guide,{bands,marks:[],draft});
  const entry=rowsFor(season,{team:sample.team,checks:[{id:sample.id,...result.meta}],reports:[]}).find(x=>x.g.id===sample.id);
  assert.equal(selectedReports([entry],false).length,0);
  const last=plan(season,[{id:sample.id,meta:result.meta}]).find(x=>x.id===sample.id).last;
  assert.equal(last.version,6);
  assert.ok(!('guide' in last||'draft' in last));
  for(const bad of [
    [[0,250,'nombre',2,990,995]],[[0,250,'7',points+1,993,994]],[[0,250,'7',1,995,1001]],
    [[0,250,'7',1,995,900],[0,255,'7',1,997,950]],[[2,249,'7',1,990,999],[1,300,'7',2,900,900]],
    [[0,249,null,null,0,0]],[[1,251,'7',1,999,999,'texto']]
  ]){
    const invalid=inspect({...v6,guide:{bands,marks,draft:{...draft,rows:bad}}},season);
    assert.deepEqual(invalid.meta.guide,{bands,marks:[]});
    assert.equal(invalid.report,undefined);
  }
  const scan=inspect({...v6,status:'scan',source:source.replace('.jpg','.pdf'),
    guide:{bands,draft:{reverse:true,rows:[[0,220,null,1,1,990]]}}},season);
  assert.deepEqual(scan.meta.guide.bands,[]);
  assert.equal(scan.meta.guide.draft.rows[0][2],null);
});
