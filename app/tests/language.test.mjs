import test from 'node:test';
import assert from 'node:assert/strict';
import season from '../public/temporada.json' with {type:'json'};
import {weekRange,formatDate,updatedAt,localize,reviewNote,reportMessage} from '../language.mjs';

const full={weekday:'long',day:'numeric',month:'long'};
test('Los nombres de los meses y días en euskera no dependen de que el navegador admita esa configuración',t=>{
  t.mock.method(Intl,'DateTimeFormat',()=>{throw Error('Idioma no disponible');});
  assert.equal(weekRange('2026-12-14',true),'Abenduak 14 – 20');
  assert.equal(weekRange('2026-12-28',true),'Abenduak 28 – urtarrilak 3');
  assert.equal(formatDate('2026-12-12',full,true),'larunbata, abenduak 12');
  assert.equal(formatDate('2026-12-01',{month:'long',year:'numeric'},true),'2026ko abendua');
  assert.equal(formatDate('2026-12-12',{weekday:'short',month:'short',day:'numeric'},true),'lr · abe 12');
  assert.equal(formatDate('2026-12-13',{weekday:'short'},true),'ig');
  for(const [i,name] of 'urtarrila otsaila martxoa apirila maiatza ekaina uztaila abuztua iraila urria azaroa abendua'.split(' ').entries()){
    assert.equal(formatDate('2026-'+String(i+1).padStart(2,'0')+'-15',{month:'long'},true),name);
  }
});
test('La fecha de sincronización usa la hora de Madrid. El castellano se conserva',()=>{
  assert.equal(updatedAt('2026-12-31T23:15:00Z',true),'2027ko urtarrilak 1 · 00:15');
  assert.equal(updatedAt('2026-06-30T22:15:00Z',true),'2026ko uztailak 1 · 00:15');
  assert.equal(weekRange('2026-12-14',false),'14 – 20 de diciembre');
  assert.equal(formatDate('2026-12-12',full,false),'sábado, 12 de diciembre');
  assert.equal(localize('Liga regular · Grupo B',false),'Liga regular · Grupo B');
});
test('Smartlog contra Viladecans, categorías de cantera y jornadas de escuelas',()=>{
  const game=season.games.find(g=>g.id==='feb-2524951');
  const stage=season.stages[game.stage];
  assert.equal(localize(game.round),'11. jardunaldia');
  assert.equal(localize(stage.name),'Liga erregularra · B multzoa');
  assert.equal(localize(season.competitions[stage.competition].name),'Emakumezkoen 2. Liga');
  assert.equal(localize('Jornada de escuelas · 19 Dic.-Bergara mñn'),'Saskibaloi eskolen jardunaldia · Abenduak 19 · Bergara (goizean)');
  assert.equal(localize('Primera fase · Grupo 4'),'Lehen fasea · 4. multzoa');
  const labels=[...season.games.map(g=>g.round),...Object.values(season.teams).map(t=>t.category),
    ...Object.values(season.stages).map(s=>s.name),...Object.values(season.competitions).map(c=>c.name)];
  for(const s of labels)assert.doesNotMatch(localize(s),/jornada|femenin|masculin|participación|rendimiento|regular\b|grupo|acceso|cuadro|primera|segunda|amistosos|vasca|división/i);
  for(const c of Object.values(season.competitions))for(const [title,content] of c.rules){
    if(title!=='Liga')assert.notEqual(localize(title),title);
    assert.notEqual(localize(content),content);
  }
});
test('Los mensajes de validación y las notas del acta conservan sus cantidades',()=>{
  assert.equal(reportMessage('La suma debe ser 82 puntos',true),'Guztira 82 puntu izan behar dira.');
  assert.match(reportMessage('Los tiros del dorsal 03 no cuadran',true),/^03 zenbakidun/);
  assert.match(reviewNote('Revisar el triple del punto 25 y la anotación del cierre del tercer cuarto.',true),/^Egiaztatu 25\./);
  assert.equal(reviewNote('Otra observación',true),'Otra observación');
});

test('Etiquetas del archivo, escuelas, fases y competiciones estatales',()=>{
  assert.equal(localize('Liga regular · Conferencia A · AA'),'Liga erregularra · A konferentzia · AA');
  assert.equal(localize('Infantil Txiki Femenina Participación'),'Haur neskak Txiki Partaidetza');
  assert.equal(localize('Jun. Masc. Participación - Grupo 4'),'Junior mutilak Partaidetza - 4. multzoa');
  assert.equal(localize('MINI FEM. 20 Oct.- Astigarraga'),'Mini neskak · Urriak 20 · Astigarraga');
  assert.equal(localize('Mini Fem. 15 Dic. - Musakola POL. Arrasate'),'Mini neskak · Abenduak 15 · Musakola Arrasate');
});

test('Se entiende la sigla de la fase de ascenso en los dos idiomas sin renombrar otras ligas',()=>{
  assert.equal(localize('Liga regular · FA LV',false),'Fase de ascenso a Liga Vasca');
  assert.equal(localize('Liga regular · FA LV',true),'Euskal Ligara igotzeko fasea');
  assert.equal(localize('Liga regular · Grupo B',false),'Liga regular · Grupo B');
});
