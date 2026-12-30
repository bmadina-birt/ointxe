import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import postgres from 'postgres';
import {writeNews,newsRows,listNewsPhotos,removeNewsPhoto} from '../api/news.mjs';
import {newArticle} from '../news.mjs';
import calendar from '../public/temporada.json' with {type:'json'};

const dbAvailable=process.env.GITHUB_ACTIONS==='true'&&process.env.DATABASE_URL?.endsWith('@127.0.0.1:5432/ointxe');
test('PostgreSQL efímero permite editar, programar y archivar con revisión atómica',{skip:!dbAvailable},async t=>{
  const sql=postgres(process.env.DATABASE_URL,{max:1});
  t.after(()=>sql.end());
  const schema=await readFile('api/schema.sql','utf8');
  const definition=schema.match(/CREATE TABLE IF NOT EXISTS club_news [^;]+/)[0];
  await sql.unsafe(definition.replace('CREATE TABLE IF NOT EXISTS','CREATE TEMP TABLE'));
  const article=newArticle('n-'+crypto.randomUUID());
  article.es.title='Nuevo campus';
  article.es.intro='Inscripción';
  const save=(action,revision)=>writeNews(sql,{action,revision,article},calendar);
  const draft=await save('draft',0);
  assert.equal(draft.row.revision,1);
  assert.equal((await newsRows(sql,true))[0].draft.es.title,'Nuevo campus');
  assert.equal((await newsRows(sql,false)).items.length,0);
  assert.equal((await save('draft',0)).status,409);
  assert.equal((await save('publish',1)).row.revision,2);
  article.es.title='Cambios privados';
  assert.equal((await save('draft',2)).row.revision,3);
  assert.equal((await newsRows(sql,false)).items[0].es.title,'Nuevo campus');
  const results=await Promise.all([save('draft',3),save('draft',3)]);
  assert.equal(results.filter(r=>r.status===409).length,1);
  article.start='2098-01-01T12:30';
  assert.equal((await save('publish',4)).row.revision,5);
  assert.equal((await newsRows(sql,false)).items.length,0);
  assert.equal((await newsRows(sql,false)).next,article.start);
  await save('archive',5);
  assert.equal((await newsRows(sql,false)).next,'');
  assert.equal((await save('restore',6)).row.draft.es.title,'Cambios privados');
});

async function newsroom(t,shared=false){
  const name='photos_'+crypto.randomUUID().replaceAll('-','');
  const db=postgres(process.env.DATABASE_URL,{max:shared?3:1,prepare:false,
    ...(shared?{connection:{search_path:name}}:{})});
  if(shared)await db`CREATE SCHEMA ${db(name)}`;
  t.after(async()=>{
    try{if(shared)await db`DROP SCHEMA ${db(name)} CASCADE`;}
    finally{await db.end();}
  });
  for(const [name,table] of [['schema','club_news'],['portal','club_media'],['operations','public.club_objects']]){
    const schema=await readFile('api/'+name+'.sql','utf8');
    const definition=schema.match(new RegExp('CREATE TABLE IF NOT EXISTS '+table+' [^;]+'))[0];
    await db.unsafe(definition.replace('CREATE TABLE IF NOT EXISTS',shared?'CREATE TABLE':'CREATE TEMP TABLE').replace('public.club_objects','club_objects'));
  }
  return db;
}

test('Eliminar respeta la revisión, retira todas las versiones y protege las noticias originales',{skip:!dbAvailable},async t=>{
  const db=await newsroom(t);
  for(const action of ['draft','publish','schedule','archive']){
    const article=newArticle('n-'+crypto.randomUUID());
    article.es.title='Ensayo';
    article.es.intro='Texto';
    if(action==='schedule')article.start='2098-01-01T10:00';
    const save=(action,revision)=>writeNews(db,{action,revision,article},calendar);
    await save(action==='draft'?'draft':'publish',0);
    article.es.title='Segundo texto';
    await save(action==='archive'?'archive':'draft',1);
    const remove=revision=>writeNews(db,{action:'delete',article:{id:article.id},revision},calendar);
    assert.equal((await remove(1)).status,409);
    assert.equal((await remove(0)).status,422);
    assert.equal((await newsRows(db,true)).length,1);
    assert.deepEqual(await remove(2),{deleted:article.id});
    assert.equal((await remove(2)).status,409);
    assert.equal((await save('publish',2)).status,409);
    assert.equal((await newsRows(db,true)).length,0);
    assert.deepEqual(await newsRows(db,false),{items:[],hidden:[],next:''});
  }
  const article={id:'kanpusa-2026'};
  await writeNews(db,{action:'archive',revision:0,article},calendar);
  assert.equal((await writeNews(db,{action:'delete',revision:1,article},calendar)).status,422);
  assert.deepEqual((await newsRows(db,false)).hidden,[article.id]);
});

test('El borrado distingue portada, galería, borradores, archivos, uso compartido y retirada pendiente en R2',{skip:!dbAvailable},async t=>{
  const db=await newsroom(t);
  const a=newArticle('n-'+crypto.randomUUID()), b=newArticle('n-'+crypto.randomUUID());
  for(const item of [a,b]){item.es.title='Noticia';item.es.intro='Texto';}
  const img=()=> 'img-'+crypto.randomUUID();
  const cover=img(),extra=img(),other=img(),legacy=img();
  await db`INSERT INTO club_media(id,mime,image) VALUES (${legacy},'image/jpeg',${Buffer.alloc(64)})`;
  for(const id of [cover,extra,other])await db`INSERT INTO club_objects(id,section,mime,size,digest)
    VALUES (${id},${id===other?'shop':'news'},'image/webp',64,repeat('a',64))`;
  const save=(article,action,revision)=>writeNews(db,{article,action,revision},calendar);
  const remove=id=>removeNewsPhoto(db,id,'r2');
  assert.equal((await listNewsPhotos(db)).length,3);
  assert.equal((await remove('eskola')).status,422);
  assert.equal((await remove(other)).status,404);
  assert.equal((await db`SELECT section FROM club_objects WHERE id=${other}`)[0].section,'shop');
  a.photo=cover;a.gallery=[extra];
  assert.ok((await save(a,'publish',0)).row.live);
  a.photo='lf2';a.gallery=[legacy];
  assert.ok((await save(a,'draft',1)).row.draft);
  for(const id of [cover,extra,legacy])assert.equal((await remove(id)).status,409);
  await save(a,'archive',2);
  assert.equal((await remove(cover)).status,409);
  b.photo=extra;
  await save(b,'draft',0);
  assert.deepEqual(await save(a,'delete',3),{deleted:a.id});
  assert.equal((await remove(extra)).status,409);
  assert.deepEqual(await remove(legacy),{deleted:legacy});
  assert.equal((await removeNewsPhoto(db,cover,'neon')).status,503);
  assert.deepEqual(await remove(cover),{pending:cover});
  assert.equal((await listNewsPhotos(db)).find(f=>f.id===cover).pending,true);
  b.photo=cover;
  assert.equal((await save(b,'draft',1)).error,'photoMissing');
  assert.deepEqual(await remove(cover),{pending:cover});
  assert.deepEqual(await removeNewsPhoto(db,cover,'r2-removed'),{deleted:cover});
  assert.equal((await save(b,'publish',1)).error,'photoMissing');
  assert.equal((await listNewsPhotos(db)).length,1);
  assert.equal((await remove(extra)).status,409);
});

test('Dos conexiones no pueden borrar y asignar la misma foto a la vez',{skip:!dbAvailable},async t=>{
  const db=await newsroom(t,true);
  for(let i=0;i<6;i++){
    const photo='img-'+crypto.randomUUID(),article=newArticle('n-'+crypto.randomUUID());
    article.es.title='Ensayo';
    article.es.intro='Texto';
    article.photo=photo;
    await db`INSERT INTO club_objects(id,section,mime,size,digest)
      VALUES (${photo},'news','image/webp',64,repeat('a',64))`;
    const save=()=>writeNews(db,{article,action:'draft',revision:0},calendar);
    const remove=()=>removeNewsPhoto(db,photo,'r2');
    const [saved,removed]=i%2?(await Promise.all([remove(),save()])).reverse():await Promise.all([save(),remove()]);
    if(saved.row)assert.equal(removed.status,409);
    else{
      assert.equal(saved.error,'photoMissing');
      assert.equal(removed.pending,photo);
    }
  }
  const orphaned=await db`SELECT n.id FROM club_news n LEFT JOIN club_objects o
    ON o.id=n.draft->>'photo' AND o.section='news' WHERE o.id IS NULL`;
  assert.equal(orphaned.length,0);
});
