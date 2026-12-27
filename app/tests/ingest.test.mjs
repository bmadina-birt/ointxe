import {updateLinks} from '../api/links.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {withSports} from './sport-db.mjs';
import {putReport} from '../api/sport.mjs';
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
test('PostgreSQL efímero: repetición, rectificación, bloqueo manual y aislamiento por equipo',{skip:!dbAvailable},()=>withSports(async sql=>{
  const sourcePhoto=source.replace('.pdf','.jpg');
  const goal=game.score[game.side==='home'?0:1];
  const marks=Array.from({length:goal},(_,i)=>['9',i+1]);
  const photo={...data,status:'photo',source:sourcePhoto,version:5,guide:{marks}};
  const draft={reverse:false,rows:[[0,240,'7',2,990,992]]};
  const proposed={...photo,version:6,guide:{draft,marks}};
  assert.equal((await receive(sql,season,[proposed])).pending,1);
  assert.equal((await receive(sql,season,[{...proposed,unchanged:true}])).kept,1);
  const queued=await teamBoard(sql,season,game.team);
  assert.equal(queued.reports.length,0);
  assert.equal(queued.totals.length,0);
  assert.equal(queued.checks[0].guide.draft,undefined);
  const [stored]=await sql`SELECT guide FROM sport.sheet_checks`;
  assert.deepEqual(stored.guide.draft,draft);
  assert.deepEqual(stored.guide.marks,[]);
  assert.equal((await receive(sql,season,[photo])).saved,1);
  assert.equal((await receive(sql,season,[photo])).kept,1);
  await sql`UPDATE sport.sheet_checks SET pencil=${sql.json(marks)}`;
  await receive(sql,season,[photo]);
  const board=await teamBoard(sql,season,game.team);
  assert.deepEqual(board.checks[0].pencil,marks);
  assert.deepEqual(board.checks[0].guide.marks,marks);
  assert.equal(board.reports.length,1);
  assert.equal(board.reports[0].origin,'hand');
  assert.equal(board.totals[0].partial,true);
  assert.equal(board.totals[0].disputed,false);
  assert.equal(board.reports[0].verified,false);
  assert.equal(board.reports[0].players[0].points,goal);
  await receive(sql,season,[{...photo,guide:null,hash:'e'.repeat(64)}]);
  const conflict=await teamBoard(sql,season,game.team);
  assert.ok(!conflict.checks[0].pencil);
  assert.equal(conflict.checks[0].conflict,'1');
  assert.equal(conflict.totals[0].disputed,true);
  await sql`DELETE FROM sport.reports WHERE game_id=${game.id}`;
  assert.equal((await receive(sql,season,[data])).saved,1);
  assert.equal((await receive(sql,season,[data])).kept,1);
  const old=await teamBoard(sql,season,game.team);
  assert.equal(old.reports.length,1);
  assert.deepEqual(old.identity,{revision:0,links:[]});
  const another=games.find(g=>g.team===game.team&&g.id!==game.id);
  const otherName={...players[1],name:'Otro texto',number:'9',points:5,free_throws:5};
  await putReport(sql,season.season,another.id,{players:[otherName],periods:[]},0);
  const link={team:game.team,revision:0,from:'otro texto',to:'prueba 1'};
  assert.equal((await updateLinks(sql,season,{...link,from:'prueba 2'})).status,422);
  assert.equal((await updateLinks(sql,season,{...link,team:'gisaski-29-618-748'})).status,422);
  const saved=await updateLinks(sql,season,link);
  assert.equal(saved.revision,1);
  assert.deepEqual((await teamBoard(sql,season,game.team)).identity.links,[[link.from,link.to]]);
  assert.equal((await updateLinks(sql,season,link)).status,409);
  assert.deepEqual((await updateLinks(sql,season,{...link,to:null,revision:1})).links,[]);
  await sql`DELETE FROM sport.reports WHERE game_id=${another.id}`;
  assert.equal(old.reports[0].revision,1);
  assert.equal((await teamBoard(sql,season,'gisaski-29-618-748')).reports.length,0);
  assert.equal((await receive(sql,season,[{...data,hash:'b'.repeat(64)}])).saved,1);
  await sql`UPDATE sport.reports SET verified=true,revision=revision+1`;
  assert.equal((await receive(sql,season,[data])).kept,1);
  const now=await teamBoard(sql,season,game.team);
  assert.ok(now.reports[0].verified);
  assert.equal(now.reports[0].revision,3);
  assert.equal(now.checks[0].conflict,'3');
  await sql`UPDATE sport.reports SET verified=false,automatic=false`;
  assert.equal((await receive(sql,season,[data])).kept,1);
}));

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
