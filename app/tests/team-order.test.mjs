import test from 'node:test';
import assert from 'node:assert/strict';
import {orderedTeams,orderedGames} from '../team-order.mjs';
import {homeSchedule} from '../home.mjs';
import season from '../public/temporada.json' with {type:'json'};

test('Directorio 2026/27 por edad, nivel y femenino antes de masculino en cada nivel',()=>{
  const keys=['smartlog-lf2-2026','29','30','174','90','858','859',
    '88','89','31','jma-ointxe-oro-2026','748','747','1012',
    '776','777','811','813','838','812','704','705','1005','1008','1626',
    '1036','1613','1006','1620'];
  const reversed=Object.fromEntries(Object.entries(season.teams).reverse());
  assert.deepEqual(orderedTeams(reversed).map(k=>k.replace(/^gisaski-29-\d+-/,'')),keys);
});

test('El nivel precede al género y el grupo se interpreta como número',()=>{
  const teams=Object.fromEntries([
    ['m','Senior Masculina · 1.ª División Gipuzkoa'],['f','Senior Femenina · 1.ª División Gipuzkoa'],
    ['v','Segunda División Masculina vasca'],['vet','Veteranas'],
    ['a','Cadete femenino · Participación G10'],['b','Cadete femenino · Participación G2'],
    ['c','Cadete Masculino · Rendimiento Plata'],['d','Cadete Femenina · Rendimiento Oro'],
  ].map(([id,category])=>[id,{name:id,category}]));
  assert.deepEqual(orderedTeams(teams),['v','f','m','vet','d','c','b','a']);
});

test('Los empates horarios respetan el directorio incluso al mostrar primero los últimos resultados',()=>{
  const day='2026-12-19';
  const original=[{day,hour:'11:00',awayId:'junior'},{day,hour:'11:00',homeId:'lf2'},{day,hour:'09:00',homeId:'mini'}];
  const games=orderedGames(original,['lf2','junior','mini']);
  const names=list=>list.map(x=>x.homeId||x.awayId);
  assert.deepEqual(names(original),['junior','lf2','mini']);
  assert.deepEqual(names(homeSchedule(games,day).fixtures),['mini','lf2','junior']);
  const finished=games.map(g=>({...g,score:[61,63]}));
  assert.deepEqual(names(homeSchedule(finished,day).finals),['lf2','junior','mini']);
});
