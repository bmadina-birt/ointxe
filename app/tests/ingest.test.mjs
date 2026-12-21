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

test('Solo territoriales Sénior, Júnior y Cadete con un equipo del club y resultado',()=>{
  assert.equal(new Set(games.map(g=>g.team)).size,10);
  assert.ok(games.every(g=>g.stage.startsWith('gis-29-618-')&&g.score));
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
