import test from 'node:test';
import assert from 'node:assert/strict';
import {withSports,local} from './sport-db.mjs';
import {route} from '../api/index.mjs';
import {publicCalendar} from '../demo/worker.mjs';
import {archiveFor,archivePath,currentSeason,seasonList,seasonsThrough,sportsUrl,sportPage} from '../seasons.mjs';
import {schoolMeeting} from '../scoreboard.mjs';
import {sheetTeams} from '../api/report.mjs';
import {orderedTeams} from '../team-order.mjs';
import {putReport} from '../api/sport.mjs';
import live from '../public/temporada.json' with {type:'json'};

test('Un solo catálogo, enlaces estables y sin datos privados en el archivo público',()=>{
  assert.equal(currentSeason,live.season);
  assert.equal(seasonList.at(-1),'2025/26');
  assert.deepEqual(seasonsThrough(2027),['2027/28','2026/27','2025/26']);
  assert.equal(archiveFor('?temporada=2024-25'),'');
  for(const query of ['','?temporada=2023-24','?temporada=2024-25&x=1'])assert.equal(archiveFor(query),'');
  assert.equal(archivePath('/agenda/2027-28'),'');
  assert.equal(archivePath('/agenda/2024-25'),'');
  assert.equal(archiveFor('?temporada=2025-26'),'2025/26');
  assert.equal(sportsUrl('2025/26',sportPage('partido')),'/?temporada=2025-26#resultados');
  assert.equal(sportsUrl(currentSeason,sportPage('estadisticas','actas')),'/#estadisticas/actas');
  assert.equal(schoolMeeting({stage:'gis-27-567-218-1'}),true);
  assert.deepEqual(orderedTeams({a:{category:'Liga Femenina 2'},b:{category:'Primera División Masculina vasca'},
    c:{category:'Tercera FEB Masculina'}}),['a','c','b']);
});

const team='gisaski-27-562-202',stage='2024-feb-tercera-aa',id='feb-123';
const game={id,stage,day:'2024-12-01',round:'Jornada 6',hour:'11:00',home:'Ointxe',away:'Rival',
  homeId:team,awayId:'',venue:'',town:'',source:'',status:'final',score:[6,5]};
const fixture={version:1,season:'2024/25',updated:'2026-12-29T11:00:00Z',
  competitions:{liga:{name:'Tercera FEB',organizer:'FEB',cup:'',url:'',rules:[]}},
  teams:{[team]:{name:'Ointxe',category:'Tercera FEB Masculina',pilot:true,entries:[{stage,position:null,played:2,outlook:''}]}},
  stages:{[stage]:{name:'AA',kind:'league',competition:'liga',url:'',updated:null,table:[]}},
  games:[game,{...game,id:'feb-124',day:'2024-12-08'}]};
test('Separación por curso, competición y modalidad',()=>{
  assert.deepEqual(sheetTeams(game,fixture),[team]);
  assert.deepEqual(sheetTeams({...game,stage:'2024-feb-lf2-b'},fixture),[]);
  assert.deepEqual(sheetTeams(game,{...fixture,season:'2025/26'}),[]);
  const id='gisaski-27-560-100';
  assert.deepEqual(sheetTeams({...game,homeId:id,stage:'gis-27-560-231-1'},
    {...fixture,teams:{[id]:{category:'Cadete 3x3 U17 Masculino'}}}),[]);
});
const activeTeam='smartlog-lf2-2025',activeStage='2025-feb-lf2-b';
const prior={...fixture,season:'2025/26',
  teams:{[activeTeam]:{...fixture.teams[team],entries:[{stage:activeStage,position:null,played:2,outlook:''}]}},
  stages:{[activeStage]:fixture.stages[stage]},
  games:fixture.games.map(g=>({...g,stage:activeStage,homeId:activeTeam,day:g.day.replace('2024','2025')}))};
test('Dirección con permiso de actas completa huecos. La ficha importada y el calendario activo quedan intactos',
 {skip:!local},()=>withSports(async db=>{
  await db`SELECT sport.put_calendar('ointxe',${db.json(fixture)})`;
  await db`SELECT sport.put_calendar('ointxe',${db.json(prior)})`;
  const person={name:'Alfa Ejemplo',number:'9',played:true,started:null,points:6,
    free_throws:null,twos:null,threes:null,fouls:null};
  const form={id,season:prior.season,team:activeTeam,revision:0,players:[person]};
  const role={manage:true,editor:true};
  const write=(body,who=role)=>route(new Request('https://test.invalid/actas',{method:'PUT',
    body:JSON.stringify(body),headers:{'Content-Type':'application/json'}}),who,db);
  const read=(path,who=null)=>route(new Request('https://test.invalid/'+path),who,db);
  assert.equal((await read('agenda/2024-25')).status,404);
  assert.equal((await read('actas?team='+team,role)).status,404);
  assert.equal((await write({...form,team,season:fixture.season})).status,403);
  await putReport(db,fixture.season,id,{team,origin:'feb',players:[{...person,points:120}],periods:[],verified:false},0);
  assert.equal((await write(form,null)).status,403);
  assert.equal((await write(form,{editor:true})).status,403);
  assert.equal((await write(form,{manage:true})).status,403);
  assert.equal((await write({...form,season:live.season})).status,403);
  assert.equal((await write({...form,action:'identity'})).status,403);
  assert.equal((await write({...form,players:[{...person,points:5}]})).status,422);
  assert.equal((await write(form)).status,200);
  assert.equal((await write(form)).status,409);
  assert.equal((await write({...form,revision:1})).status,200);
  const other='feb-124';
  await putReport(db,prior.season,other,{team:activeTeam,origin:'feb',players:[person],periods:[],verified:false},0);
  assert.equal((await write({...form,id:other,revision:1})).status,403);
  const pub=await (await read('agenda/2025-26')).json();
  assert.ok(publicCalendar(pub));
  assert.doesNotMatch(JSON.stringify(pub),/Ejemplo|players|fouls/);
  assert.equal((await (await read('agenda')).json()).season,live.season);
  assert.equal((await read('actas?team='+activeTeam)).status,403);
  assert.equal((await read('actas?team=otro',role)).status,404);
  const board=await (await read('actas?team='+activeTeam,role)).json();
  assert.equal(board.reports.length,2);
  assert.equal(board.careers[0].stages[0].games,2);
  assert.equal(board.peaks[0].season,'2025/26');
  assert.ok(board.peaks.every(p=>p.season!=='2024/25'));
}));
