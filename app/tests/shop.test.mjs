import test from 'node:test';
import assert from 'node:assert/strict';
import {seed} from '../club-seed.mjs';
import {checkPage} from '../club-fields.mjs';
import {line,queryText,reconcileBag,total} from '../shop.mjs';

const products=seed.shop.products;
const [black,grey,pants,,pack]=products;
test('Consulta familiar con dos tallas, cantidades, conjunto y bufanda en castellano y euskera',()=>{
  const bag=reconcileBag(products,[line(black,'4'),line(black,'M',2),line(black,'4'),
    line(pack,'S'),line(products[9],''),line(pants,'4'),line(grey,'inventada')]);
  assert.equal(bag.length,4);
  assert.equal(total(bag),22000);
  assert.match(queryText(bag,a=>a),/2 × Sudadera negra · 4 años · 70 €/);
  assert.match(queryText(bag,(_,b)=>b),/Txandal beltza · S · 65 €/);
  assert.equal(total(reconcileBag(products,[line(pack,'M')])),6500);
  assert.equal(total(reconcileBag(products,[line(black,'M'),line(pants,'M')])),7000);
});
test('El mensaje indica el total de la cesta y pregunta por el pago y la recogida en ambos idiomas',()=>{
  const bag=reconcileBag(products,[line(pack,'M')]);
  assert.deepEqual(queryText(bag,(_,eu)=>eu).split('\n').slice(-2),[
    'Guztira zenbatekoa · 65 €','Esango didazue ordainketa nola egin eta noiz jaso? Eskerrik asko.'
  ]);
  assert.deepEqual(queryText(bag,es=>es).split('\n').slice(-2),[
    'Total · 65 €','¿Me podéis indicar cómo pagar y cuándo recoger el pedido? Gracias.'
  ]);
});
test('Un cambio del catálogo invalida las líneas antiguas y no se confía en el precio del navegador',()=>{
  const saved=line(black,'M',2);
  assert.equal(total(reconcileBag(products,[{...saved,price:0,product:{price:'0'}}])),7000);
  for(const change of [{availability:'out'},{availability:'hidden'},{price:'8,50'},{sizes:'XL'}]){
    assert.deepEqual(reconcileBag([{...black,...change}],[saved]),[]);
  }
  assert.deepEqual(reconcileBag(products,[{},null,{...saved,qty:-1},{...saved,qty:0.5}]),[]);
  const p={...black,price:'1,10'};
  assert.equal(total(reconcileBag([p],[line(p,'M',3)])),330);
});
test('La edición admite las fotos de la campaña, conserva las versiones anteriores y evita imágenes externas',()=>{
  const data=structuredClone(seed.shop);
  assert.deepEqual(checkPage('shop',data),{refs:[]});
  for(const r of data.products){delete r.sizes;delete r.second;}
  assert.deepEqual(checkPage('shop',data),{refs:[]});
  data.products[0].second='https://externo.invalid/x.jpg';
  assert.equal(checkPage('shop',data).error.field,'products.0.second');
});
