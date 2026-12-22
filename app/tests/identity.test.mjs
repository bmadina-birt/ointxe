import test from 'node:test';
import assert from 'node:assert/strict';
import {changeLinks,mapping,consolidate,proposals} from '../identity.mjs';
import {playerStats} from '../domain.mjs';
import {rosterView} from '../names.mjs';
import {reportMessage} from '../language.mjs';

const p=(name,number='7')=>({name,number,points:5,played:true,box:{rating:8}});
const row=(id,...players)=>({id,players});
const reports=[row('a',p('Prueba Ejemplo')),row('b',p('Prueba Ejemplo A','12')),row('c',p('Prueba Ejempló','22'))];
const pair=['prueba ejemplo a','prueba ejemplo'];
const link=()=>changeLinks(reports,[],...pair);
test('Grafías y dorsales variables. Revisión reversible sin modificar los originales',()=>{
  const state=mapping(reports,[]);
  assert.equal(proposals(state).length,1);
  const links=link();
  const grouped=consolidate(reports,mapping(reports,links));
  assert.equal(playerStats(grouped)[0].points,15);
  assert.equal(grouped[1].players[0].box.rating,8);
  assert.equal(reports[1].players[0].name,'Prueba Ejemplo A');
  assert.deepEqual(changeLinks(reports,links,pair[0],null),[]);
  assert.equal(playerStats(reports).length,2);
  const future=row('d',p('Prueba Ejemplo A'));
  assert.equal(consolidate([future],mapping([...reports,future],links))[0].players[0].name,'Prueba Ejemplo');
});
test('Un dorsal compartido no es identidad. Los dorsales sin identificar se excluyen',()=>{
  const sample=[row('a',p('Persona Uno')),row('b',p('Nombre Distinto')),{...row('c',p('#7')),origin:'fvb'}];
  assert.equal(proposals(mapping(sample,[])).length,0);
  assert.throws(()=>changeLinks(sample,[],'persona uno','7'));
  assert.equal(mapping(sample,[]).people.size,2);
  assert.throws(()=>changeLinks(sample,[],'persona uno','otro'));
  const overlap=row('x',p('Prueba Ejemplo'),p('Prueba Ejemplo A','13'));
  assert.throws(()=>changeLinks([...reports,overlap],[],...pair),/Coinciden/);
  const state=mapping([...reports,overlap],link());
  assert.equal(state.paused.size,2);
  assert.equal(state.aliases.size,0);
  assert.match(reportMessage('Coinciden en un acta',true),/berean/);
});
test('La selección de revisadas conserva la equivalencia aunque el nombre esté en un borrador',()=>{
  const rows=reports.map((report,i)=>({report,status:i===1?'verified':'included'}));
  const result=rosterView({identity:{links:link()}},rows,true);
  assert.equal(result.valid.length,1);
  assert.equal(result.valid[0].players[0].name,'Prueba Ejemplo');
});
test('No se puede provocar una fusión indirecta entre compañeros',()=>{
  const list=[...reports,row('d',p('Prueba Ejemplo A'),p('Otra Grafía','14'))];
  assert.throws(()=>changeLinks(list,link(),'prueba ejemplo','otra grafia'),/Coinciden/);
  const unrelated=[...reports,row('e',p('Variante Final'))];
  const flat=changeLinks(unrelated,link(),'prueba ejemplo','variante final');
  assert.ok(flat.every(([,root])=>root==='variante final'));
  assert.equal(playerStats(consolidate(unrelated,mapping(unrelated,flat))).length,1);
});
