import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {homeEdition,homeSchedule,readStory,teamLevel,official,youthLevels} from '../home.mjs';
import {homeView,newsView} from '../home-view.mjs';
import {localize,formatDate} from '../language.mjs';
import season from '../public/temporada.json' with {type:'json'};

const today='2026-12-23';
const last='feb-2524961',next='feb-2524964',lf='smartlog-lf2-2026';
// Congelar el corte navideño aunque la copia de la temporada reciba marcadores de enero.
function christmas(){
  const data=structuredClone(season);
  const stage=data.games.find(g=>g.id===last).stage;
  data.games=data.games.filter(g=>g.day<=today||g.id===next);
  const game=data.games.find(g=>g.id===next);
  Object.assign(game,{day:'2027-01-09',hour:'18:00',status:'scheduled',score:null});
  const table=data.stages[stage].table;
  const row=table.find(r=>r.club===lf);
  Object.assign(row,{played:12,won:10,position:1});
  return {data,row};
}

test('El destacado bilingüe contrasta el liderato y el balance de la fase',()=>{
  const {data,row}=christmas();
  const eu=homeEdition(data,today,true),es=homeEdition(data,today,false);
  assert.equal(eu.slides[0].headline,'Urtea lider amaitu dugu');
  assert.match(eu.slides[0].intro,/B multzoko liderra da, 12 partidatik 10/);
  assert.equal(es.slides[0].headline,'Cerramos el año como líderes');
  assert.match(es.slides[0].intro,/10 victorias en 12 partidos/);
  assert.equal(es.featured.id,next);
  assert.equal(es.slides[0].more.id,next);
  assert.ok(es.slides[0].details[0].includes('67–61'));
  assert.ok(es.front.some(s=>s.label==='Cantera'));
  for(const [position,played,won] of [[2,12,10],[1,11,10],[1,12,9]]){
    Object.assign(row,{position,played,won});
    const story=homeEdition(data,today).slides[0];
    assert.doesNotMatch(story.headline+story.intro,/lider|líder/i);
  }
});

test('El campus sale de portada tras el día 30, su enlace se conserva y enero abre con la previa',()=>{
  const {data}=christmas();
  const campus='kanpusa-2026';
  assert.ok(homeEdition(data,'2026-12-30').stories.some(s=>s.key===campus));
  assert.ok(homeEdition(data,'2026-12-31').stories.every(s=>s.key!==campus));
  assert.equal(readStory(data,'2027-01-01',true,campus).url,official('campus',true));
  const lead=homeEdition(data,'2027-01-04',true).slides[0];
  assert.equal(lead.target,'#partido/'+next);
  assert.match(lead.intro,/urtarrilak 9/);
  assert.equal(readStory(data,today,false,next),undefined);
});

test('La selección de la jornada respeta el parón, los favoritos y los partidos sin confirmar',()=>{
  const games=[
    {day:'2027-01-11',id:'later'},
    {day:'2027-01-09',id:'home',hour:'19:00'},
    {day:'2027-01-09',id:'away',hour:'11:00'},
    ...['suspended','postponed','cancelled'].map(status=>({day:'2026-12-27',status})),
    {day:'2026-12-21',score:null},{day:'2026-12-22',score:[null,null]},
    {day:'2026-12-20',score:[20,0]},{day:'2026-12-13',score:[45,46]}
  ];
  const {week,previous,fixtures,finals}=homeSchedule(games,today);
  assert.equal(week,'2027-01-04');
  assert.equal(previous,'2026-12-14');
  assert.deepEqual(fixtures.map(g=>g.id),['away','home']);
  assert.deepEqual(finals.map(g=>g.score),[[20,0]]);
  assert.equal(homeSchedule(games,today,g=>g.id==='later').week,'2027-01-11');
  assert.equal(games[0].id,'later');
});

test('Con el próximo encuentro aplazado se destaca el último resultado, sin fingir un horario',()=>{
  const {data}=christmas();
  data.games.find(g=>g.id===next).status='postponed';
  const page=homeEdition(data,today);
  assert.equal(page.featured.id,last);
  assert.equal(page.slides[0].more,undefined);
  assert.doesNotMatch(page.slides[0].headline,/Cerramos el año/);
  const empty=homeEdition({games:[],teams:{},stages:{}},'2026-08-01');
  assert.equal(empty.featured,undefined);
  assert.equal(empty.slides[0].target,'#equipos');
  assert.deepEqual(empty.schedule,{week:'',previous:'',fixtures:[],finals:[]});
});

test('El resultado oficial de Bergara se conserva sin atribuir una causa a la diferencia con el acta',()=>{
  const s=readStory(season,today,true,'gisaski-3294515');
  assert.match(s.details[0],/emaitza ofiziala 20–0/);
  assert.doesNotMatch(JSON.stringify(s),/34–41|acta_url|players|licence|impugn/i);
});

test('Todas las categorías de cantera tienen entrada en el directorio',()=>{
  const levels=Object.values(season.teams).map(t=>teamLevel(t.category));
  assert.deepEqual(youthLevels.map(k=>levels.filter(l=>l===k).length),[2,5,6,5,4]);
  assert.equal(teamLevel('JUNIOR FEMENINA'),'Júnior');
  assert.equal(teamLevel('Liga Femenina 2'),'Sénior');
});

test('La vista enlaza partido, fase, cantera, agenda y carteles en euskera y conserva las fotos locales',async()=>{
  const {data}=christmas();
  const date=d=>formatDate(d,{day:'numeric',month:'long'},true);
  const ctx={canPosters:true,t:(_,eu)=>eu,eu:true,esc:String,now:today,tr:v=>localize(v,true),data,stars:new Set(),
    I:()=>'',cat:id=>localize(data.teams[id].category,true),shortDay:date,full:date,status:g=>g.hour,
    placeName:g=>g.venue,matchName:(g,k)=>g[k],matchRow:g=>g.id,badge:()=>''};
  const page=homeView(ctx,0,false),story=newsView(ctx,last);
  for(const href of ['#equipos/cadete','#agenda/2027-01-04','#carteles/agenda/2027-01-04','#partido/'+next,'#noticia/'+last,official('school',true)])
    assert.ok(page.includes('href="'+href+'"'),href);
  assert.ok(story.includes('#clasificaciones/'+lf+'/2026-feb-lf2-b'));
  assert.match(story,/Artxiboko argazkia/);
  assert.doesNotMatch(page+story,/Jornada \d|diciembre|enero|Liga regular|Grupo B|\/api\/actas/i);
  const cache=await readFile('public/sw.js','utf8');
  assert.ok(cache.includes('/home.css'));
  for(const key of ['smartlog','almeda','lf2','campus','harrobia','eskola','ondoan','ointxapeldunak']){
    assert.ok(cache.includes(key));
    assert.equal((await readFile('public/img/home/'+key+'.webp')).toString('ascii',8,12),'WEBP');
  }
});

test('Las crónicas cuentan lo que pasó en casa y en la visita a Hondarribia sin sumar puntos de la fase',()=>{
  const {data}=christmas();
  const ondoan='gisaski-3290966',junior='gisaski-3290166';
  for(const eu of [false,true]){
    const stories=homeEdition(data,today,eu).stories.filter(s=>s.game);
    const copy=id=>{const s=stories.find(r=>r.key===id);return [s.headline,s.intro,...s.details].join(' ');};
    assert.match(copy(ondoan),eu?/66–59.*Etxean jokatutako azken bi.*Tabirako Baque/:/66–59.*dos victorias seguidas en casa.*Tabirako Baque/);
    assert.match(copy(junior),eu?/puntu bakarraz.*lehen garaipena.*81–82.*Musakola/:/por la mínima.*primera victoria.*81–82.*Musakola/);
    assert.match(copy(last),eu?/zazpi garaipen.*67–61/:/siete victorias.*67–61/);
    for(const s of stories)assert.doesNotMatch(copy(s.key),/puntos a favor|puntu sartu|569|747|746|1301|847|759/i);
  }
  const game=data.games.find(g=>g.id===junior);
  const old=data.games.find(g=>g.stage===game.stage&&g.homeId===game.awayId&&g.away===game.home);
  old.score=null;
  const incomplete=readStory(data,today,false,junior);
  assert.doesNotMatch(incomplete.intro+incomplete.details.join(' '),/primera victoria|Musakola/);
  assert.match(incomplete.details[0],/81–82/);
});
