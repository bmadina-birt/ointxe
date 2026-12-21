import test from 'node:test';
import assert from 'node:assert/strict';
import postgres from 'postgres';
import season from '../public/temporada.json' with {type:'json'};
import {plan,inspect,receive,teamBoard} from '../api/ingest.mjs';
import {sheetTeam,reportData} from '../api/report.mjs';

const games=plan(season,[]);
const game=games.find(g=>g.team==='gisaski-29-618-747');
const source='https://www.afedegi.com/baloncesto/uploads/actas/baloncesto/test.pdf';
const players=Array.from({length:5},(_,i)=>({name:'Prueba '+i,number:String(i+1),started:true,played:true,
  fouls:0,points:i?0:game.score[game.side==='home'?0:1],free_throws:i?0:game.score[game.side==='home'?0:1],twos:0,threes:0}));
const data={...game,version:1,status:'pdf',source,hash:'a'.repeat(64),players,
  periods:[game.score,[0,0],[0,0],[0,0]]};

test('Cobertura de partidos con marcador y separación de procedencias',()=>{
  assert.equal(new Set(games.map(g=>g.team)).size,22);
  assert.equal(games.length,208);
  assert.equal(games.filter(g=>g.stage.startsWith('gis-29-620-')).length,37);
  assert.equal(games.filter(g=>g.stage==='2026-feb-lf2-b').length,12);
  assert.equal(games.filter(g=>g.youth===6).length,10);
  const g=season.games.find(g=>g.id===game.id);
  assert.equal(sheetTeam({...g,homeId:'x',awayId:game.team},season),null);
  assert.ok(games.some(g=>g.team==='gisaski-29-618-748'));
  assert.throws(()=>reportData({...data,revision:0,team:'gisaski-29-618-748'},season),/equipo/);
});
test('Las importaciones son borradores, validan parciales, equipo, marcador y origen',()=>{
  assert.equal(inspect(data,season).report.verified,false);
  assert.equal(inspect({...data,periods:[]},season).meta.status,'invalid');
  assert.equal(inspect({...data,players:players.slice(1)},season).meta.status,'invalid');
  assert.throws(()=>inspect({...data,team:'otro'},season));
  assert.throws(()=>inspect({...data,source:'https://example.com/a.pdf'},season));
  assert.throws(()=>inspect({...data,stamp:'anterior'},season));
  const meta=inspect(data,season).meta;
  const next=plan(season,[{id:game.id,meta}]).find(g=>g.id===game.id);
  assert.equal(next.last.hash,data.hash);
  assert.ok(!JSON.stringify(next).includes(source));
  assert.equal(inspect({...data,source:source.replace('.pdf','.jpg'),status:'photo'},season).report,undefined);
});

const dbAvailable=process.env.GITHUB_ACTIONS==='true'&&process.env.DATABASE_URL?.endsWith('@127.0.0.1:5432/ointxe');
test('PostgreSQL efímero: repetición, rectificación, bloqueo manual y aislamiento por equipo',{skip:!dbAvailable},async t=>{
  const sql=postgres(process.env.DATABASE_URL,{max:1});
  t.after(()=>sql.end());
  await sql`CREATE TEMP TABLE club_reports (game_id text PRIMARY KEY,revision integer DEFAULT 1,data jsonb,updated_at timestamptz DEFAULT now())`;
  await sql`CREATE TEMP TABLE club_sheet_checks (game_id text PRIMARY KEY,meta jsonb,checked_at timestamptz DEFAULT now())`;
  assert.equal((await receive(sql,season,[data])).saved,1);
  assert.equal((await receive(sql,season,[data])).kept,1);
  const old=await teamBoard(sql,season,game.team);
  assert.equal(old.reports.length,1);
  assert.equal(old.reports[0].revision,1);
  assert.equal((await teamBoard(sql,season,'gisaski-29-618-748')).reports.length,0);
  assert.equal((await receive(sql,season,[{...data,hash:'b'.repeat(64)}])).saved,1);
  await sql`UPDATE club_reports SET data=data||'{"verified":true}'::jsonb,revision=revision+1`;
  assert.equal((await receive(sql,season,[data])).kept,1);
  const now=await teamBoard(sql,season,game.team);
  assert.ok(now.reports[0].verified);
  assert.equal(now.reports[0].revision,3);
  assert.equal(now.checks[0].conflict,'3');
  await sql`UPDATE club_reports SET data=data||'{"verified":false,"automatic":false}'::jsonb`;
  assert.equal((await receive(sql,season,[data])).kept,1);
});

test('En la prórroga contrastada se suman los puntos del acta, sin alterar el marcador de liga',()=>{
  const played=games.find(g=>g.id==='gisaski-2007407');
  assert.deepEqual(played.score,[84,90]);
  assert.deepEqual(season.games.find(g=>g.id===played.id).score,[74,74]);
  const roster=players.map((p,i)=>({...p,free_throws:i?0:90,points:i?0:90,started:null}));
  const entry={...data,...played,players:roster,periods:[[17,22],[23,20],[14,17],[20,15],[10,16]]};
  assert.equal(inspect(entry,season).report.players[0].points,90);
  assert.equal(inspect({...entry,periods:entry.periods.slice(0,4)},season).meta.status,'invalid');
  assert.equal(inspect({...entry,status:'scan'},season).report,undefined);
});

test('Derbi infantil con una sola cita en la agenda y dos fichas',()=>{
  const derby=season.games.find(g=>g.id==='gisaski-3296916');
  const g={...derby,score:[61,48]};
  const calendar={teams:season.teams,games:[g]};
  const entries=plan(calendar,[]);
  assert.deepEqual(entries.map(row=>row.team),[g.homeId,g.awayId]);
  for(const entry of entries){
    const points=entry.side==='home'?61:48;
    const lineup=players.map((p,i)=>({...p,free_throws:i?0:points,points:i?0:points}));
    const item={...data,...entry,periods:[g.score,[0,0],[0,0],[0,0]],players:lineup};
    assert.equal(inspect(item,calendar).report.players[0].points,points);
    assert.equal(inspect({...item,team:entry.team===g.homeId?g.awayId:g.homeId},calendar).meta.status,'invalid');
  }
});
test('En Mini se requieren seis parciales y el tanteo del acta prevalece en Txiki',()=>{
  const g=games.find(g=>g.youth===6);
  const pts=g.score[g.side==='home'?0:1];
  const item={...data,...g,periods:[g.score,...Array(5).fill([0,0])],players:players.map((p,i)=>({...p,free_throws:i?0:pts,points:i?0:pts}))};
  assert.equal(inspect(item,season).report.periods.length,6);
  assert.equal(inspect({...item,periods:item.periods.slice(0,4)},season).meta.status,'invalid');
  assert.deepEqual(games.find(p=>p.id==='gisaski-3294515').score,[34,41]);
  assert.throws(()=>inspect({...item,source:'https://baloncestoenvivo.feb.es/partido/2524885'},season));
});

test('Una imagen FVB requiere un partido vasco, un origen público y suma exacta',()=>{
  const g=games.find(g=>g.stage.startsWith('gis-29-620-'));
  const pts=g.score[g.side==='home'?0:1];
  const item={...data,...g,source:'https://basketbasko.com/es/match/?matchcalluuid=aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
    status:'fvb',periods:[],players:players.map((p,i)=>({...p,free_throws:i?0:pts,points:i?0:pts}))};
  const sheet=inspect(item,season).report;
  assert.equal(sheet.verified,false);
  assert.equal(sheet.origin,'fvb');
  assert.equal(inspect({...item,players:item.players.slice(1)},season).meta.status,'invalid');
  assert.throws(()=>inspect({...item,source:source},season));
  assert.throws(()=>inspect({...item,id:game.id,team:game.team,stamp:game.stamp},season));
});
