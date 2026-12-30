import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {withSports,local} from './sport-db.mjs';
import {readCalendar,publishCalendar,editReport,putReport} from '../api/sport.mjs';
import {operations} from '../api/operations.mjs';
import {makeBackup,restoreEmpty,unpack,tablesFor} from '../api/backup.mjs';
import {teamBoard} from '../api/ingest.mjs';
import {norm} from '../domain.mjs';
import calendar from '../public/temporada.json' with {type:'json'};

const year=calendar.season;
const old='2025/26';
const derby={...calendar.games.find(g=>g.id==='gisaski-3296916'),score:[20,0],status:'final'};
const {homeId:a,awayId:b}=derby;
const key=derby.id+'@'+a;
const other=derby.id+'@'+b;
const list={...calendar,games:[derby]};
const player=(name,number='03',points=11)=>({number,name,points,played:true,started:null,fouls:null,
  free_throws:null,twos:null,threes:null});
const doc={players:[player('Ane Prueba'),player('#7','7',5)],team:a,origin:'manual',verified:true,
  note:'revisión',periods:[[10,8],[6,9]]};
const fail=async (db,fn)=>assert.rejects(db.savepoint(fn));
const install=async sql=>{
  await sql`INSERT INTO club_calendar VALUES (${year},${list.updated},${sql.json(list)})`;
  await sql`INSERT INTO club_reports (game_id,data,revision) VALUES (${key},${sql.json(doc)},3)`;
  await sql`INSERT INTO club_sheet_checks (game_id,meta) VALUES (${other},'{"status":"photo","pencil":[["7",2]]}')`;
};

test('Migración sin pérdidas, derbi, tanteo administrativo, edición y exclusión de escrituras antiguas',
 {skip:!local},()=>withSports(async sql=>{
  assert.deepEqual(await readCalendar(sql),list);
  const {status}=await operations(sql,year);
  assert.deepEqual([status.reports,status.played,status.paper],[1,2,1]);
  assert.deepEqual((await sql`SELECT data FROM sport.report_feed`)[0].data,doc);
  const [scores]=await sql`SELECT * FROM sport.report_scores`;
  assert.deepEqual([scores.home_points,scores.away_points,+scores.sheet_home_points,+scores.sheet_away_points,scores.different],[20,0,16,17,true]);
  assert.equal((await sql`SELECT count(*)::int AS n FROM sport.players`)[0].n,1);
  assert.equal((await sql`SELECT player_id FROM sport.appearances WHERE jersey='7'`)[0].player_id,null);
  assert.equal(await putReport(sql,year,other,{...doc,team:b},0),1);
  assert.equal((await teamBoard(sql,list,b)).reports[0].revision,1);
  assert.equal((await teamBoard(sql,list,a)).reports[0].revision,3);
  assert.equal(await editReport(sql,year,key,2,doc),null);
  const change=await editReport(sql,year,key,3,{verified:false});
  assert.equal(change.revision,4);
  assert.equal(change.automatic,false);
  assert.deepEqual(change.players,doc.players);
  assert.equal((await sql`SELECT count(*)::int AS n FROM sport.players`)[0].n,2);
  assert.equal((await sql`SELECT revision FROM sport_v1.club_reports`)[0].revision,3);
  await fail(sql,db=>putReport(db,year,key,{...doc,team:b},4));
  await fail(sql,db=>putReport(db,year,key,{...doc,players:[player('A'),player('B')]},4));
  await fail(sql,db=>putReport(db,year,key,{...doc,unknown:true},4));
  assert.equal((await teamBoard(sql,list,a)).reports[0].revision,4);
  assert.equal(await publishCalendar(sql,list),false);
  const incoming={...list,updated:'2027-01-12T10:00:00+01:00'};
  await fail(sql,db=>publishCalendar(db,{...incoming,games:[]}));
  await fail(sql,db=>publishCalendar(db,{...incoming,games:[{...derby,awayId:''}]}));
  assert.equal(await publishCalendar(sql,incoming),true);
  assert.deepEqual(await readCalendar(sql),incoming);
  assert.equal((await teamBoard(sql,incoming,a)).reports[0].revision,4);
  assert.equal((await teamBoard(sql,incoming,b)).reports[0].revision,1);
  const rollback=await readFile('api/sport/rollback.sql','utf8');
  await sql.unsafe(rollback.replaceAll('public.','test_sports.'));
  assert.equal((await sql`SELECT revision FROM club_reports WHERE game_id=${key}`)[0].revision,4);
  assert.equal((await sql`SELECT revision FROM sport_v1.club_reports`)[0].revision,3);
},install));

test('Dos clubes, dos temporadas, identificadores repetidos y confirmación de identidad explícita',
 {skip:!local},()=>withSports(async sql=>{
  await sql`INSERT INTO sport.clubs VALUES ('segundo','Segundo')`;
  for(const [club,season] of [['ointxe',old],['segundo',year]]){
    await sql`SELECT sport.put_calendar(${club},${sql.json({...list,season})})`;
    await sql`SELECT sport.put_report(${club},${season},${key},${sql.json(doc)},0)`;
  }
  const who=async (club,season)=>(await sql`SELECT player_id FROM sport.player_seasons
    WHERE club_id=${club} AND season=${season}`)[0].player_id;
  const now=await who('ointxe',year),before=await who('ointxe',old),different=await who('segundo',year);
  assert.equal(new Set([now,before,different]).size,3);
  assert.equal((await teamBoard(sql,list,a)).totals.length,1);
  assert.equal((await operations(sql,year)).status.played,2);
  assert.equal((await operations(sql,old)).status.reports,1);
  const confirm=(db,oldId,newId)=>db`SELECT sport.confirm_player('ointxe',${old},${a},'ane prueba',${oldId},${newId}) AS ok`;
  await fail(sql,db=>confirm(db,before,different));
  assert.equal((await confirm(sql,before,now))[0].ok,true);
  assert.equal((await confirm(sql,before,now))[0].ok,false);
  assert.equal(await who('ointxe',old),now);
  assert.equal(await who('segundo',year),different);
  const [career]=await sql`SELECT * FROM sport.player_careers WHERE club_id='ointxe' AND player_id=${now}`;
  assert.deepEqual([+career.seasons,+career.appearances,+career.points,+career.points_per_game],[2,2,22,11]);
  assert.equal((await sql`SELECT 1 FROM sport.season_overview`).length,3);
  const rollback=await readFile('api/sport/rollback.sql','utf8');
  await fail(sql,db=>db.unsafe(rollback.replaceAll('public.','test_sports.')));
  assert.equal((await confirm(sql,now,before))[0].ok,true);
  for(const value of ['Iñáki   Etxe-Berria','MAIALEN N.','Aizá · #5']){
    assert.equal((await sql`SELECT sport.name_key(${value}) AS k`)[0].k,norm(value));
  }
},install));

test('La copia v2 restaura las veintiuna tablas deportivas y excluye otros clubes y las credenciales',
 {skip:!local},()=>withSports(async sql=>{
  const rollback=new Error('vaciar');
  let payload;
  await assert.rejects(sql.savepoint(async db=>{
    await db`INSERT INTO sport.clubs VALUES ('ointxe','Ointxe'),('segundo','Otro')`;
    await db`SELECT sport.put_calendar('segundo',${db.json(list)})`;
    await db`SELECT sport.put_calendar('ointxe',${db.json(list)})`;
    await putReport(db,year,key,doc,0);
    await db`SELECT sport.put_check('ointxe',${year},${key},'{"status":"photo","guide":{"marks":[]}}')`;
    const scoped=new Proxy(db,{get:(target,name)=>name==='begin'?((...args)=>db.savepoint(args.at(-1))):target[name]});
    const response=await makeBackup(scoped);
    const [{material}]=await db`SELECT material FROM continuity.recovery WHERE id=1`;
    payload=unpack(Buffer.from(await response.arrayBuffer()),material);
    assert.equal(payload.version,2);
    assert.equal(payload.rows['sport.clubs'].length,1);
    assert.equal(payload.rows['sport.seasons'].length,1);
    assert.equal(payload.rows['sport.player_game_stats'].length,2);
    assert.equal(payload.rows.club_sessions,undefined);
    assert.equal(payload.rows['continuity.recovery'],undefined);
    const tables=await db`SELECT 'sport.'||tablename AS name FROM pg_tables WHERE schemaname='sport'`;
    assert.deepEqual(tables.map(t=>t.name).sort(),tablesFor(2).filter(t=>t.startsWith('sport.')).sort());
    throw rollback;
  }),err=>err===rollback);
  await restoreEmpty(sql,payload);
  assert.deepEqual(await readCalendar(sql),list);
  assert.deepEqual((await sql`SELECT data FROM sport.report_feed`)[0].data,doc);
  assert.equal((await sql`SELECT player_id FROM sport.player_seasons`)[0].player_id,payload.rows['sport.players'][0].player_id);
  await assert.rejects(restoreEmpty(sql,payload),/contiene datos/);
},async()=>{}));

test('Una persona en dos temporadas, variante corta, homónimo simultáneo y separación reversible',
 {skip:!local},()=>withSports(async sql=>{
  const {careers,clubPeaks}=await import('../api/sport.mjs');
  const second={...derby,id:'gisaski-9999998',day:'2025-11-02'};
  const games=[{...derby,day:'2025-10-25'},second];
  const short='A. Prueba', alias='a prueba',root='ane prueba';
  const shortDoc={...doc,players:[player(short)]};
  await sql`SELECT sport.put_calendar('ointxe',${sql.json({...list,season:old,games})})`;
  await putReport(sql,old,key,doc,0);
  const next=second.id+'@'+a;
  await putReport(sql,old,next,shortDoc,0);
  const [current]=await sql`SELECT player_id FROM sport.roster WHERE season=${year}`;
  const [former]=await sql`SELECT player_id FROM sport.roster WHERE season=${old} AND name_key=${alias}`;
  const rows=[{team:a,season:year,root,keys:[root],prior:current.player_id},{team:a,season:old,root,keys:[root,alias]}];
  const batch=[{name:'Ane Prueba',team:a,season:year,root,rows}];
  const apply=(db,input)=>db`SELECT sport.apply_rosters('ointxe',${db.json(input)}) AS total`;
  await fail(sql,db=>apply(db,[{...batch[0],rows:[rows[0],{...rows[1],keys:[root]}]}]));
  assert.equal((await apply(sql,batch))[0].total,1);
  assert.equal((await sql`SELECT * FROM sport.players`).length,1);
  const [combined]=await careers(sql,old,a);
  assert.equal(combined.id,current.player_id);
  assert.deepEqual(combined.stages.map(s=>[s.season,s.games,s.points]),[[year,1,11],[old,2,22]]);
  assert.deepEqual(combined.stages.map(s=>[s.total,s.included,s.partial,s.high,s.average]),[[1,1,1,11,11],[2,2,1,11,11]]);
  assert.equal(combined.stages[1].day,'2025-10-25');
  const peaks=await clubPeaks(sql);
  assert.deepEqual(peaks.map(p=>[p.season,p.points]),[[year,11],[old,11],[old,11]]);
  assert.ok(peaks.every(p=>!p.name.startsWith('#')));
  assert.equal(await putReport(sql,old,next,{...doc,players:[player(short),player(doc.players[0].name,'4')]},1),2);
  const [split]=await sql`SELECT * FROM sport.resolved_roster WHERE season=${old} AND name_key=${alias}`;
  assert.equal(split.paused,true);
  assert.equal(split.player_id,former.player_id);
  await fail(sql,db=>apply(db,batch));
  assert.equal(await putReport(sql,old,next,shortDoc,2),3);
  assert.equal((await sql`SELECT * FROM sport.players`).length,1);
  await sql`SELECT sport.put_links('ointxe',${old},${a},'[]'::jsonb,1)`;
  const [separate]=await sql`SELECT player_id FROM sport.roster WHERE season=${old} AND name_key=${alias}`;
  assert.equal(separate.player_id,former.player_id);
  assert.equal((await careers(sql,old,a)).length,2);
},install));
