import test from 'node:test';
import assert from 'node:assert/strict';
import season from '../public/temporada.json' with {type:'json'};
import {sheetGames} from '../api/report.mjs';
import {playerStats,unassigned} from '../domain.mjs';
import {coverage,rowsFor,selectedReports} from '../sheets.mjs';
import {clubRequest} from '../requests.mjs';
import {handler} from '../server.mjs';
import {service,clubOrigin,checkGrant} from '../bridge.mjs';

const team='gisaski-29-618-747',other='gisaski-29-618-748';
const [a,b,c,d]=sheetGames(season,team),[e]=sheetGames(season,other);
const sheet=(g,verified=false)=>({id:g.id,verified,revision:1,players:[{name:'Ejemplo',played:true,points:5}]});

test('El mismo nombre en dos JMA no mezcla partidos, puntos ni coberturas',()=>{
  const reports=[sheet(a),sheet(b,true),sheet(e)];
  const totals=coverage(season,reports);
  assert.equal(totals.get(team).saved,2);
  assert.equal(totals.get(other).saved,1);
  const rows=rowsFor(season,{team,reports,checks:[]});
  assert.equal(playerStats(selectedReports(rows,false))[0].points,10);
  assert.equal(playerStats(selectedReports(rows,true))[0].points,5);
  assert.equal(rows.some(r=>r.g.id===e.id),false);
});
test('Una foto pendiente o una discrepancia no suman partidos, una revisión posterior sí',()=>{
  const reports=[sheet(a),sheet(b,true)];
  const checks=[{id:a.id,status:'photo'},{id:b.id,conflict:'1'},{id:c.id,status:'photo'},{id:d.id,status:'score'}];
  const rows=rowsFor(season,{team,reports,checks});
  const state=g=>rows.find(r=>r.g.id===g.id).status;
  assert.deepEqual([a,b,c,d].map(state),['included','changed','photo','pending']);
  assert.equal(selectedReports(rows,false).length,1);
  assert.equal(selectedReports(rows,true).length,0);
  reports[1].revision++;
  assert.equal(selectedReports(rowsFor(season,{team,reports,checks}),true).length,1);
});

test('Tanto el proxy como el permiso de respaldo conservan el equipo seleccionado',async t=>{
  const env={CLUB_EDITOR_EMAIL:'editor@example.org',CLUB_API_KEY:'internal-test-only'.repeat(3),CLUB_TRANSFER_KEY:'bridge-test-only'.repeat(3)};
  const editor={'oai-authenticated-user-id':'test','oai-authenticated-user-email':env.CLUB_EDITOR_EMAIL};
  const route=handler({}),path='/api/actas?team='+team;
  const remote=service+'/actas?team='+team;
  let fails=false;
  t.mock.method(console,'warn',()=>{});
  t.mock.method(globalThis,'fetch',async (target,init)=>{
    if(target instanceof Request){
      assert.equal(target.url,remote);
      if(fails)throw Error('offline');
      return Response.json({team});
    }
    if(target===path)return route.fetch(new Request(clubOrigin+path,{...init,headers:{...init.headers,...editor}}),env);
    assert.equal(target,remote);
    const req=new Request(target,{...init,headers:{...init.headers,origin:clubOrigin}});
    assert.ok(await checkGrant(req,env.CLUB_TRANSFER_KEY,team));
    assert.ok(!await checkGrant(req,env.CLUB_TRANSFER_KEY,other));
    return Response.json({team});
  });
  assert.equal((await route.fetch(new Request(clubOrigin+path),env)).status,403);
  for(fails of [false,true])assert.deepEqual(await (await clubRequest(path)).json(),{team});
  await assert.rejects(clubRequest(path+'&all=1'));
});

test('La imagen con suma válida entra en las medias, las discrepancias no',()=>{
  const score=a.score[a.homeId===team?0:1];
  const player={number:'9',name:'Ejemplo',played:true,started:null,points:score,free_throws:score,twos:0,threes:0,fouls:null};
  const get=report=>rowsFor(season,{team,reports:[report],checks:[]}).find(x=>x.g.id===a.id);
  for(const origin of ['fvb','hand']){
    const report={...sheet(a),origin,players:[player]};
    const row=get(report);
    assert.equal(row.status,'included');
    assert.equal(playerStats(selectedReports([row],false))[0].points,score);
    assert.equal(selectedReports([row],true).length,0);
    assert.equal(get({...report,team:other}).status,'changed');
    const invalid=get({...report,players:[{...player,points:score+1}]});
    assert.equal(invalid.status,'changed');
    assert.deepEqual(selectedReports([invalid],false),[]);
  }
});

test('El mismo dorsal sin identificar en dos partidos no crea un jugador ficticio',()=>{
  const reports=[a,b].map((g,i)=>({id:g.id,players:[
    {name:'#7',number:'7',points:i+1,played:true},{name:'Ejemplo',number:'19',points:4,played:true}
  ]}));
  assert.deepEqual(unassigned(reports).map(({id,points})=>[id,points]),[[a.id,1],[b.id,2]]);
  const people=playerStats(reports);
  assert.equal(people.length,1);
  assert.equal(people[0].points,8);
  assert.equal(people[0].avg,4);
});
