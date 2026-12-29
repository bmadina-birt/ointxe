import test from 'node:test';
import assert from 'node:assert/strict';
import {crestIndex,crestSource} from '../crests.mjs';
import catalog from '../portal/escudos.json' with {type:'json'};
import current from '../public/temporada.json' with {type:'json'};

test('Un escudo oficial por identidad y reutilización entre fases sin adivinar nombres',()=>{
  const table=[{name:'Club del Norte',badge:catalog.bergara.source},
    {name:'Baskonia',badge:catalog.easo.source},{name:'Rival sin identificar',badge:catalog.easo.source}];
  const find=crestIndex({liga:{table},copa:{table:[]}});
  assert.equal(crestSource(find('CLUB DEL NÓRTE','copa')),catalog.bergara.source);
  assert.equal(crestSource(find('Baskonia','liga')),catalog.baskonia.source);
  assert.equal(find('Rival sin identificar','liga'),'');
  assert.equal(find('Benjamín 2016','copa'),'');
  assert.equal(find('Club del Norte B','liga'),'');
  assert.equal(crestSource(find('ELMUBAS ISB 2018N 1','copa')),catalog.iraurgi.source);
  assert.equal(crestSource(find('Eibar Saskibaloia 2017','copa')),catalog.eibar.source);
  assert.equal(crestSource(find('Aloña Mendi 2 URT ALEBINAK')),catalog['alona-mendi'].source);
  assert.equal(crestSource(find('CB Santurtzi SK')),catalog.santurtzi.source);
  assert.notEqual(find('CB Santurtzi SK'),find('Fundación Bilbao Basket Fundazioa'));
  assert.equal(crestSource('https://otro.example/logo.png'),'');
});
test('Nombres ambiguos, web ajena y cambios de escudo entre fases',()=>{
  const rows=badge=>({table:[{name:'Aurten',badge}]});
  const get=crestIndex({a:rows(catalog.bergara.source),b:rows(catalog.eibar.source),
    c:rows('https://otro.example/x.jpg')});
  assert.equal(get('Aurten','c'),'');
  assert.equal(crestSource(get('Aurten','b')),catalog.eibar.source);
  assert.equal(get('Aurten','futura'),'');
});
test('Las imágenes de los rivales del calendario de partida se sirven desde el propio club',()=>{
  const find=crestIndex(current.stages);
  for(const [key,item] of Object.entries(catalog)){
    assert.match(item.file,/^[a-z0-9-]+\.(png|jpg)$/);
    assert.ok(item.file.startsWith(key+'.'));
    assert.match(item.source,/^https:\/\/(imagenes\.feb\.es|www\.afedegi\.com|d13j8yhozx8noo\.cloudfront\.net)\//);
    assert.match(item.sha256,/^[a-f0-9]{64}$/);
  }
  // El inventario de diciembre sirve de regresión. Una nueva alta nunca
  // debe bloquear la actualización de la agenda por falta de un escudo.
  if(current.season!=='2026/27'||current.games.length!==349)return;
  for(const g of current.games)for(const side of ['home','away']){
    if(g[side+'Id'])continue;
    const url=find(g[side],g.stage);
    assert.ok(url?.startsWith('/img/')||crestSource(url),g[side]);
  }
});
