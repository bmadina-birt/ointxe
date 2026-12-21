import test from 'node:test';
import assert from 'node:assert/strict';
import season from '../public/temporada.json' with {type:'json'};
import {sheetGames} from '../api/report.mjs';
import {playerStats} from '../domain.mjs';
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
  assert.deepEqual([a,b,c,d].map(state),['draft','changed','photo','pending']);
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

test('La imagen leída queda fuera de las medias hasta su revisión',()=>{
  const row=rowsFor(season,{team,reports:[{...sheet(a),origin:'fvb'}],checks:[]}).find(x=>x.g.id===a.id);
  assert.equal(row.status,'proposal');
  assert.deepEqual(selectedReports([row],false),[]);
  assert.equal(selectedReports([{...row,status:'verified'}],true).length,1);
});
