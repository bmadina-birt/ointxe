import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import postgres from 'postgres';
import {digest,makeBackup,unpack,restoreEmpty} from '../api/backup.mjs';
import {operations,registerRun,summary} from '../api/operations.mjs';
import calendar from '../public/temporada.json' with {type:'json'};

const dbAvailable=process.env.GITHUB_ACTIONS==='true'&&process.env.DATABASE_URL?.endsWith('@127.0.0.1:5432/ointxe');
const empty={total:0,retried:0,unavailable:0,recovered:0};
const result={phase:'done',saved:1,sources:{feb:empty,basketbasko:empty,
  gisaski:{total:2,retried:2,unavailable:1,recovered:1}}};

test('El resumen de ejecución admite solo recuentos coherentes y elimina datos ajenos',()=>{
  assert.deepEqual(summary({...result,secret:'x'}),result);
  assert.equal(summary({...result,saved:2}),null);
  assert.equal(summary({...result,sources:{...result.sources,feb:{...empty,retried:1}}}),null);
  assert.equal(summary({phase:'done'}),null);
});

test('Vistas por temporada, control del importador y recuperación cifrada en una base vacía',
  {skip:!dbAvailable},async t=>{
  const sql=postgres(process.env.DATABASE_URL,{max:1,prepare:false,onnotice:()=>{}});
  t.after(()=>sql.end());
  const files=await Promise.all(['schema','portal','management','operations'].map(n=>readFile('api/'+n+'.sql','utf8')));
  const rollback=new Error('fin de prueba');
  await assert.rejects(sql.begin(async db=>{
    // Las tablas y las vistas solo existen durante esta transacción local.
    await db.unsafe('CREATE SCHEMA test_origin; SET LOCAL search_path TO test_origin');
    for(const file of files)await db.unsafe(file.replaceAll('public.','test_origin.'));
    const [a,b]=Object.keys(calendar.teams);
    const game={...calendar.games[0],id:'g1',homeId:a,awayId:b,score:[22,24]};
    for(const season of ['2025/26','2026/27']){
      await db`INSERT INTO club_calendar VALUES (${season},now(),${db.json({...calendar,season,games:[game]})})`;
    }
    await db`INSERT INTO club_reports (game_id,data) VALUES (${'g1@'+a},
      ${db.json({team:a,players:[{points:22,started:null,number:8,played:true}]})})`;
    await db`INSERT INTO club_sheet_checks (game_id,meta) VALUES (${'g1@'+b},'{"status":"photo"}')`;
    await db`INSERT INTO club_media(id,mime,image) VALUES ('old','image/jpeg',${Buffer.alloc(64,68)})`;
    await db`INSERT INTO club_sessions VALUES ('test','test@example.org',now())`;
    const rows=await db`SELECT * FROM sport.player_game_stats`;
    assert.equal(rows.length,1);
    assert.equal(rows[0].season,'2026/27');
    assert.equal(rows[0].team_id,a);
    assert.equal(rows[0].started,null);
    assert.equal(rows[0].points,22);
    const claims={run_id:'582',run_attempt:'1'};
    for(const phase of [{phase:'start'},result,result])assert.ok(await registerRun(db,claims,phase));
    assert.equal(await registerRun(db,claims,{phase:'error'}),false);
    const {status,last}=await operations(db,'2026/27');
    assert.deepEqual([status.reports,status.played,status.paper,last.saved],[1,2,1,1]);
    // Dentro de la transacción de prueba, cada operación usa un punto de guardado.
    const scope=new Proxy(db,{get:(target,name)=>name==='begin'?((...args)=>db.savepoint(args.at(-1))):target[name]});
    const response=await makeBackup(scope);
    const bytes=Buffer.from(await response.arrayBuffer());
    assert.equal(response.headers.get('x-backup-sha256'),digest(bytes));
    const [{material}]=await db`SELECT material FROM continuity.recovery WHERE id=1`;
    const copy=unpack(bytes,material);
    assert.equal(copy.rows.club_sessions,undefined);
    assert.equal(copy.rows.club_reports.length,1);
    assert.throws(()=>unpack(bytes,Buffer.alloc(32)));
    bytes[35]^=1;
    assert.throws(()=>unpack(bytes,material));
    await db.unsafe('CREATE SCHEMA test_restored; SET LOCAL search_path TO test_restored');
    for(const file of files.slice(0,3))await db.unsafe(file);
    await db.unsafe('CREATE TABLE club_objects (LIKE test_origin.club_objects INCLUDING ALL)');
    await restoreEmpty(scope,copy);
    const [report]=await db`SELECT data FROM club_reports`;
    assert.equal(report.data.team,a);
    assert.deepEqual((await db`SELECT image FROM club_media`)[0].image,Buffer.alloc(64,68));
    assert.equal((await db`SELECT 1 FROM club_sessions`).length,0);
    await assert.rejects(restoreEmpty(scope,copy),/contiene datos/);
    throw rollback;
  }),err=>err===rollback);
});
