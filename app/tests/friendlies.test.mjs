import test from 'node:test';
import assert from 'node:assert/strict';
import calendar from '../public/temporada.json' with {type:'json'};
import {withSports,local} from './sport-db.mjs';
import {publishCalendar,publishFriendlies,readAgenda,readCalendar} from '../api/sport.mjs';
import {publicCalendar} from '../demo/worker.mjs';
import {agendaGames,newerAgenda} from '../friendlies.mjs';
import {ics,record} from '../domain.mjs';
import {situation} from '../competition.mjs';
import {personalSchedule,trackSchedule,summaryText} from '../matchday.mjs';
import {orderedGames,orderedTeams} from '../team-order.mjs';
import {coverage} from '../sheets.mjs';
import {sheetTeams} from '../api/report.mjs';
import {homeEdition,matchArticle,readStory} from '../home.mjs';
import {unresolved} from '../scoreboard.mjs';
import {localize} from '../language.mjs';

const team='gisaski-29-620-29',day='2026-12-30';
const f={key:'1017345',category:'170',label:'Selección Junior Masculina',day,hour:'19:00',
  team,opponent:'GIPUZKOA',atHome:false,inferred:true,venue:'pol. ibarra',town:'ARETXABALETA'};
const snapshot={...calendar,friendlies:[{...f,cancelled:false}]};
const t=(_,eu)=>eu;
test('Ibarra aparece en la agenda, en favoritos y en el calendario sin cambiar la competición',()=>{
  assert.equal(publicCalendar(snapshot),true);
  assert.equal(newerAgenda(snapshot,calendar),true);
  assert.equal(newerAgenda(calendar,snapshot),false);
  const games=orderedGames(agendaGames(snapshot),orderedTeams(snapshot.teams)),view={...snapshot,games};
  const g=games.find(x=>x.friendly);
  assert.equal(g.away,'MONDRAGON UNIBERTSITATEA');
  assert.equal(g.home,'GIPUZKOA');
  assert.equal(g.source,'https://www.gisaski.eus/es/competicion/jornada-actual/?referencia=618&jornada=2027-01-03&categoria=170');
  assert.equal(personalSchedule(view,[team],day).first[0],g);
  assert.equal(localize(g.round,true),'Lagunartekoa');
  assert.match(summaryText([g],{t,full:()=>day,placeName:()=>f.venue,status:()=>g.hour,cat:()=>'',range:''}),/Lagunartekoa/);
  const cal=ics([g],'https://ointxe.pages.dev',calendar.updated);
  assert.match(cal,/DTSTART:20261230T180000Z/);
  assert.match(cal,/SUMMARY:Amistoso \/ Lagunartekoa/);
  assert.equal(unresolved(g,'2026-12-31'),false);
  assert.deepEqual(coverage(view),coverage(calendar));
  assert.deepEqual(record(games,team),record(calendar.games,team));
  assert.deepEqual(situation(view,team,day,t),situation(calendar,team,day,t));
  const schedule=trackSchedule(trackSchedule(null,calendar,day),view,day);
  assert.ok(schedule.changes[g.id]&&!schedule.changes[g.id].phase);
  assert.equal(agendaGames(view).length,games.length);
  assert.equal(agendaGames({...view,games:[{...g,id:'gisaski-1'}]}).length,1);
});
test('El 91–60 va a resultados y favoritos sin acta, crónica de liga ni cambio de balance',()=>{
  const data={...calendar,friendlies:[{...f,cancelled:false,score:[91,60]}]};
  assert.ok(publicCalendar(data));
  const games=orderedGames(agendaGames(data),orderedTeams(data.teams)),view={...data,games};
  const g=games.find(x=>x.friendly);
  assert.deepEqual(g.score,[91,60]);
  assert.equal(g.status,'final');
  assert.equal(g.awayId,team);
  assert.deepEqual(personalSchedule(view,[team],day).results,[g]);
  assert.ok(homeEdition(view,day).schedule.finals.includes(g));
  assert.equal(matchArticle('test',view,day,g.id),null);
  assert.equal(readStory(view,day,false,g.id),undefined);
  assert.deepEqual(record(games,team),record(calendar.games,team));
  assert.deepEqual(coverage(view),coverage(calendar));
  assert.deepEqual(sheetTeams({...g,awayId:'jma-ointxe-oro-2026'},view),[]);
  assert.deepEqual(situation(view,team,day,t),situation(calendar,team,day,t));
  assert.deepEqual(agendaGames(view),games);
});
test('La copia pública no acepta datos adicionales, URLs ni equipos desconocidos',()=>{
  for(const extra of [{players:[]},{source:'https://example.net'},{key:'1&x'},{team:'extra'}, {opponent:'<img>'},{hour:'29:00'},{score:[91]},{score:[91,60,2]},
    {score:[91,-1]},{score:[0,0]},{score:[1.5,2]},{score:['91',60]},{score:[91,60],cancelled:true},{score:[91,60],players:[]}]){
    assert.equal(publicCalendar({...snapshot,friendlies:[{...snapshot.friendlies[0],...extra}]}),false);
  }
});
test('El amistoso conserva su UID, sobrevive a fallos y solo se anula tras dos lecturas completas distintas',
 {skip:!local},()=>withSports(async db=>{
  const update=async (n,games,complete=true)=>{
    const data={...calendar,updated:'2026-12-2'+n+'T21:00:00+01:00'};
    await publishCalendar(db,data);
    await publishFriendlies(db,data,{'2027-01-03':{complete,games}});
    return agendaGames(await readAgenda(db)).filter(g=>g.friendly);
  };
  const [g]=await update(3,[f]);
  assert.equal(g.awayId,team);
  assert.equal((await readCalendar(db)).friendlies,undefined);
  assert.equal((await update(4,[],false))[0].status,'scheduled');
  assert.equal((await update(5,[]))[0].status,'scheduled');
  assert.equal((await update(5,[]))[0].status,'scheduled');
  const [off]=await update(6,[]);
  assert.equal(off.status,'cancelled');
  assert.match(ics([off],'https://ointxe.pages.dev',calendar.updated),/STATUS:CANCELLED/);
  const latest=await update(7,[{...f,hour:'20:00'}]);
  assert.deepEqual(latest,[{...g,hour:'20:00'}]);
  assert.deepEqual(await update(4,[f]),latest);
  assert.equal((await readCalendar(db)).games.length,calendar.games.length);
}));

test('Gisaski puede completar y corregir el resultado sin perderlo ante una lectura parcial ni duplicarlo',
 {skip:!local},()=>withSports(async db=>{
  const update=async (day,score)=>{
    const data={...calendar,updated:day+'T21:00:00+01:00'};
    await publishCalendar(db,data);
    await publishFriendlies(db,data,{'2027-01-03':{complete:!!score,games:[score?{...f,score}:f]},
      '2027-01-10':{complete:true,games:[]},'2027-01-17':{complete:true,games:[]}});
    const result=await readAgenda(db);
    assert.ok(publicCalendar(result));
    assert.equal(result.friendlies.length,1);
    return result.friendlies[0].score;
  };
  assert.equal(await update('2026-12-28'),undefined);
  assert.deepEqual(await update('2027-01-04',[91,60]),[91,60]);
  assert.deepEqual(await update('2027-01-05'),[91,60]);
  assert.deepEqual(await update('2027-01-06',[91,61]),[91,61]);
  assert.deepEqual(await update('2027-01-04',[90,59]),[91,61]);
  assert.equal((await readCalendar(db)).games.length,calendar.games.length);
}));
