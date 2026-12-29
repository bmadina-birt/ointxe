import test from 'node:test';
import assert from 'node:assert/strict';
import {clubPages,official} from '../home.mjs';
import {clubPage,content} from '../club-pages.mjs';
import {campusForm,join} from '../club-activities.mjs';
import manifest from '../portal/club-media.json' with {type:'json'};
import {checkAsset} from '../portal/club-media.mjs';
import season from '../public/temporada.json' with {type:'json'};

function view(key,eu,now='2026-12-25'){
  const ctx={t:(es,eus)=>eu?eus:es,eu,esc:String,tr:String,I:()=>'',now,shortDay:String,status:g=>g.hour,data:season};
  return clubPage(key,ctx);
}
test('El archivo del club cubre todos los recursos locales, incluidos los dos PDF distintos, el vídeo y las miniaturas',()=>{
  const found=new Set(),covers=new Set();
  for(const eu of [false,true])for(const key of Object.keys(clubPages)){
    const page=view(key,eu);
    covers.add(page.match(/class="infoCover [^"]+"><img src="([^"]+)"/)[1]);
    assert.doesNotMatch(page,/https?:\/\/(?:www\.)?ointxe\.eus\/|undefined|NaN/);
    for(const [,name] of page.matchAll(/(?:src|href|poster)="\/archivo\/([^"]+)"/g))found.add(name);
  }
  assert.equal(covers.size,Object.keys(clubPages).length);
  assert.deepEqual(found,new Set(Object.keys(manifest)));
  assert.equal(manifest['dokumentuak/estatutos.pdf'].source,'2026/11/Estatutos-2025-1.pdf');
  assert.equal(manifest['dokumentuak/lopivi.pdf'].source,'2026/10/Protocolo-LOPIVI-OINTXE.pdf');
  assert.throws(()=>checkAsset('dokumentuak/estatutos.pdf',new Uint8Array(4)));
  assert.throws(()=>checkAsset('../privado.pdf',new Uint8Array(4)));
});
test('Las fichas distinguen archivo histórico y temporada actual en euskera y castellano',()=>{
  for(const eu of [false,true]){
    const page=view('club',eu);
    assert.match(page,/1966.*Basurko/s);
    assert.match(page,/1968.*Txangurro Iturriotz.*51–50/s);
    assert.match(page,/301 .*60/);
    assert.match(page,/2024.*Granada.*2024\/25/s);
    assert.ok(page.includes(official('archive')));
    assert.match(page,/3×3/);
    const archive=view('archive',eu);
    assert.equal((archive.match(/data-photo=/g)||[]).length,45);
    assert.ok(archive.includes(join));
    assert.ok(view('school',eu).includes(join));
    assert.equal((view('school',eu).match(/<h4>/g)||[]).length,4);
    const docs=view('docs',eu);
    assert.match(docs,/LOPIVI.*lopivi\.pdf.*estatutos\.pdf/s);
    assert.equal((docs.match(/download href=/g)||[]).length,2);
    assert.match(docs,/#clasificaciones/);
    const logos=view('partners',eu);
    assert.equal((logos.match(/class="infoLogos"/g)||[]).length,4);
    assert.equal((logos.match(/<img .*? loading="lazy"/g)||[]).length,23);
  }
});
test('La tienda mantiene precios y tallas y cada pedido se prepara mediante un correo independiente',()=>{
  for(const eu of [false,true]){
    const page=view('shop',eu);
    const rows=[...page.matchAll(/<section><a class="clubPhoto".*?<\/section>/gs)].map(r=>r[0]);
    assert.equal(rows.length,4);
    ['parka','sudadera','galtzerdiak','motxila'].forEach((slug,i)=>{
      assert.ok(rows[i].includes('/'+slug+'.webp'));
      assert.ok(rows[i].includes([45,35,15,30][i]+' €'));
      assert.ok(rows[i].includes('mailto:denda@ointxe.eus?subject='));
    });
    assert.match(rows[1],/11\/12.*4XL/);
    assert.match(rows[2],/31–34.*43–47/);
  }
});
test('El campus conserva programa, precios y contacto sin anunciar altas tras la última sesión',()=>{
  for(const eu of [false,true]){
    const page=view('campus',eu);
    assert.match(page,/09:30–13:00.*2009.*2018.*75 €.*20 €/s);
    assert.ok(page.includes(campusForm));
    assert.match(page,/tel:\+34653014860/);
    assert.match(page,/2026-kartela\.webp/);
    assert.equal((page.match(/data-photo=/g)||[]).length,7);
    const finished=view('campus',eu,'2026-12-31');
    assert.ok(!finished.includes(campusForm));
    assert.match(finished,/2026-kartela\.webp/);
  }
});
test('Los abonos muestran el vídeo, modalidades y solo los partidos de casa de LF2',()=>{
  for(const eu of [false,true]){
    const page=view('members',eu);
    assert.match(page,/50 €.*40 €.*mailto:administrazioa@ointxe.eus.*IBAN.*<video .*?preload="none"/s);
    assert.doesNotMatch(page,/<input|<form |<textarea/);
    assert.ok(!page.match(/mailto:[^"]+body=[^"]+/)?.[0].includes('IBAN'));
    const matches=season.games.filter(g=>g.id.startsWith('feb-')&&g.homeId&&!g.archived&&g.status!=='cancelled');
    assert.deepEqual([...page.matchAll(/href="#partido\/([^"]+)"/g)].map(m=>m[1]),matches.map(g=>g.id));
  }
});

test('El enlace estable del campus presenta la nueva edición y conserva el programa anterior sin su formulario',()=>{
  const story={id:'n-'+crypto.randomUUID(),category:'campus',start:'2027-03-01T10:00',photo:'campus',
    es:{title:'Campus de primavera',intro:'En Arrasate'},eu:{title:'Udaberriko kanpusa',intro:'Arrasaten'}};
  for(const eu of [false,true]){
    const ctx={t:(es,eus)=>eu?eus:es,eu,esc:String,tr:String,I:()=>'',now:'2027-03-05',data:{...season,news:{items:[story]}}};
    const page=clubPage('campus',ctx);
    assert.ok(page.includes('#noticia/'+story.id));
    assert.ok(page.includes(eu?story.eu.title:story.es.title));
    assert.ok(!page.includes(campusForm));
    assert.match(page,/pastCampus.*2026-kartela\.webp/s);
    assert.equal((page.match(/data-photo=/g)||[]).length,7);
    const updated={...content(season,'campus'),title:[story.es.title,story.eu.title],until:'2027-03-20T17:00',registration:'https://example.org/campus'};
    ctx.data.news.pages={campus:updated};
    const program=clubPage('campus',ctx);
    assert.ok(program.includes(updated.registration));
    assert.doesNotMatch(program,/pastCampus/);
  }
});
