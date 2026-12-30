import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import postgres from 'postgres';
import {withSports} from './sport-db.mjs';
import {putReport} from '../api/sport.mjs';
import {checkPage} from '../club-fields.mjs';
import {seed} from '../club-seed.mjs';
import {access,sessionStore} from '../api/access.mjs';
import {capabilities,changeGrant} from '../api/permissions.mjs';
import {management,publishedPages,writePage,overview} from '../api/management.mjs';
import calendar from '../public/temporada.json' with {type:'json'};

const actor='owner@example.org',env={NEON_AUTH_BASE_URL:'https://example.org/auth',CLUB_EDITOR_EMAIL:actor+',sport@example.org'};
const director={...capabilities(actor,env),account:actor};
const account='test@example.org';
const office={...capabilities(account,env,{role:'office'}),account};
const dbAvailable=process.env.GITHUB_ACTIONS==='true'&&process.env.DATABASE_URL?.endsWith('@127.0.0.1:5432/ointxe');
const call=(db,path,p=director,method='GET',body,type='application/json')=>management(db,
  new Request('https://example.org/'+path,{method,headers:{'Content-Type':type},body:type==='application/json'?JSON.stringify(body):body}),
  p,env,async()=>calendar);
async function database(t){
  const db=postgres(process.env.DATABASE_URL,{max:1,prepare:false});
  t.after(()=>db.end());
  for(const name of ['management','portal','operations']){
    const schema=await readFile('api/'+name+'.sql','utf8');
    for(const [query] of schema.matchAll(/CREATE TABLE IF NOT EXISTS [^;]+/g)){
      if(query.includes('continuity.'))continue;
      await db.unsafe(query.replace('CREATE TABLE IF NOT EXISTS','CREATE TEMP TABLE').replace('public.club_objects','club_objects'));
    }
  }
  return db;
}

test('El contenido inicial es editable. Se validan idiomas, enlaces, campos y fechas en el servidor',()=>{
  for(const [key,data] of Object.entries(seed))assert.deepEqual(checkPage(key,data),{refs:[]});
  const shop=structuredClone(seed.shop);
  shop.products[0].title[1]='';
  assert.equal(checkPage('shop',shop).error.field,'products.0.title');
  assert.deepEqual(checkPage('shop',shop,false),{refs:[]});
  assert.ok(checkPage('club',{...seed.club,link:'javascript:alert(0)'},false).error);
  assert.ok(checkPage('club',{...seed.club,fake:true}).error);
  assert.ok(checkPage('campus',{...seed.campus,until:'2027-03-28T02:05'}).error);
  assert.ok(checkPage('docs',{...seed.docs,cover:'../../permisos'}).error);
  assert.ok(checkPage('members',{...seed.members,email:'x@example.org?cc=otro'}).error);
});
test('Dirección y administración no otorgan acceso implícito a las actas',()=>{
  assert.equal(director.manage,true);
  assert.equal(capabilities('sport@example.org',env).manage,false);
  for(const role of ['direction','office','coach','communication']){
    const p=capabilities(account,env,{role,teams:['team']});
    assert.equal(p.editor,false);
    assert.equal(p.manage,role==='direction');
    assert.equal(p.sections.includes('shop'),['office','direction'].includes(role));
    assert.equal(p.publisher,['direction','communication'].includes(role));
    assert.equal(p.posters,role!=='office');
  }
  assert.equal(capabilities(account,env,{role:'art'}),null);
  assert.equal(capabilities(account,env,{role:'none'}),null);
});
test('Versiones en PostgreSQL, recuperación, programación, cancelación y dos editores simultáneos',{skip:!dbAvailable},async t=>{
  const db=await database(t);
  const a=structuredClone(seed.shop),now='2026-12-25T10:00',future='2027-01-03T08:00';
  const save=(action,revision,starts='',p=director)=>writePage(db,p,'shop',{action,page:a,revision,starts},now);
  const live=async date=>(await publishedPages(db,date||now)).pages.shop;
  assert.equal((await save('draft',0)).status,200);
  assert.equal(await live(),undefined);
  assert.equal((await save('publish',1)).status,200);
  a.title=['Nuevo','Berria'];
  assert.equal((await save('publish',2,future)).status,200);
  assert.equal((await live()).title[0],'Tienda');
  assert.equal((await publishedPages(db,now)).next,future);
  assert.equal((await live(future)).title[0],'Nuevo');
  assert.equal((await overview(db,office,now))[0].live,2);
  assert.equal((await save('cancel',3)).status,200);
  assert.equal((await live(future)).title[0],'Tienda');
  assert.equal((await save('publish',3)).status,409);
  const writes=await Promise.all([save('draft',4),save('draft',4,'',office)]);
  assert.deepEqual(writes.map(r=>r.status).sort(),[200,409]);
  a.products[0].availability='hidden';
  assert.equal((await save('publish',5)).status,200);
  assert.equal((await live()).products.length,a.products.length-1);
  const {page,versions}=await (await call(db,'gestion/shop/2')).json();
  assert.equal(versions.length,6);
  assert.equal(page.title[0],'Tienda');
  assert.equal((await writePage(db,office,'shop',{action:'publish',page,revision:6},now)).status,200);
  assert.equal((await live()).products.length,a.products.length);
  assert.equal((await call(db,'gestion/club',office)).status,403);
  assert.equal((await call(db,'permisos',office)).status,403);
});
test('Los ficheros de borrador, archivados o de otra sección quedan fuera de la lectura pública',{skip:!dbAvailable},async t=>{
  const db=await database(t);
  const send=bytes=>call(db,'gestion/docs/archivo',director,'POST',bytes,'application/pdf');
  assert.equal((await send('texto')).status,415);
  const {id}=await (await send('%PDF-1.6\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF')).json();
  const file='recursos/'+id;
  assert.equal((await call(db,file,{})).status,403);
  assert.equal((await call(db,file)).status,200);
  const page=structuredClone(seed.docs);
  page.files[0].file=id;
  const save=(action,revision)=>call(db,'gestion/docs',director,'PUT',{page,action,revision});
  assert.equal((await save('draft',0)).status,200);
  assert.equal((await call(db,file,{})).status,403);
  assert.equal((await save('publish',1)).status,200);
  assert.equal((await call(db,file,{})).headers.get('content-type'),'application/pdf');
  page.files.shift();
  assert.equal((await save('publish',2)).status,200);
  assert.equal((await call(db,file,{})).status,403);
  const pic='pic-'+crypto.randomUUID();
  await db`INSERT INTO club_files VALUES (${pic},'shop','image/webp',${Buffer.alloc(64)},now())`;
  page.cover=pic;
  assert.equal((await save('draft',3)).status,422);
});
test('Un objeto R2 solo se hace visible durante la publicación autorizada y deja los bytes fuera de Neon',{skip:!dbAvailable},async t=>{
  const db=await database(t);
  const upload=new Request('https://example.org/gestion/docs/archivo',{method:'POST',
    headers:{'Content-Type':'application/pdf','X-Club-Storage':'r2'},
    body:'%PDF-1.6\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF'});
  const info=await management(db,upload,director,env,async()=>calendar);
  assert.equal(info.status,201);
  const {id,digest}=await info.json(),file='recursos/'+id;
  assert.match(digest,/^[0-9a-f]{64}$/);
  assert.equal((await db`SELECT 1 FROM club_files`).length,0);
  const page=structuredClone(seed.docs);
  page.files[0].file=id;
  const save=(action,revision)=>call(db,'gestion/docs',director,'PUT',{page,action,revision});
  assert.equal((await save('draft',0)).status,200);
  assert.equal((await call(db,file,{})).status,403);
  assert.equal((await save('publish',1)).status,200);
  const live=await call(db,file,{});
  assert.equal(live.headers.get('x-club-storage'),'r2');
  assert.equal((await live.json()).digest,digest);
  page.files.shift();
  assert.equal((await save('publish',2)).status,200);
  assert.equal((await call(db,file,{})).status,403);
});
test('Cuerpo técnico, protección de la cuenta inicial y revocación de sesiones',{skip:!dbAvailable},()=>withSports(async db=>{
  const team='jma-ointxe-oro-2026';
  const cmd={account,role:'coach',teams:[team],revision:0};
  const save=v=>changeGrant(db,actor,env,{...cmd,...v},calendar);
  assert.equal(await save({account:actor}),403);
  assert.equal(await save({account:'sport@example.org'}),403);
  assert.equal(await save({role:'art',teams:[]}),422);
  assert.equal(await save({teams:['otra']}),422);
  assert.equal(await save({}),200);
  assert.equal(await save({}),409);
  const store=sessionStore(db);
  const auth=access(store,env,async()=>Response.json({token:'ok',user:{email:account,emailVerified:true}}));
  const result=await auth.login(new Request('https://example.org/',{method:'POST',headers:{'content-type':'application/json'},
    body:JSON.stringify({email:account,code:'123456'})}),'/entrar');
  const req=new Request('https://example.org/',{headers:{authorization:'Bearer '+result.headers.get('x-club-session')}});
  const coach=await auth.identify(req);
  assert.deepEqual(coach.teams,[team]);
  assert.equal((await call(db,'equipo/otra',coach)).status,403);
  assert.equal((await call(db,'gestion/club',coach)).status,403);
  const g=calendar.games.find(g=>g.score&&[g.homeId,g.awayId].includes(team)&&!(g.homeId&&g.awayId));
  await putReport(db,calendar.season,g.id,{note:'privado',periods:[],players:[{name:'Prueba',number:'9',
    points:7,played:true,started:null,fouls:null,free_throws:null,twos:null,threes:null}]},0);
  const summary=await (await call(db,'equipo/'+team,coach)).json();
  assert.equal(summary.players[0].points,7);
  assert.doesNotMatch(JSON.stringify(summary),/privado|game_id|number/);
  assert.equal(await save({role:'none',teams:[],revision:1}),200);
  assert.equal((await auth.identify(req)).admin,undefined);
}));
