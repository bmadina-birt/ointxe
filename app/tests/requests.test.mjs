import test from 'node:test';
import assert from 'node:assert/strict';
import {handler} from '../server.mjs';
import {service,clubOrigin,checkGrant,grant} from '../bridge.mjs';
import {clubRequest} from '../requests.mjs';
import {playerStats} from '../domain.mjs';
import worker from '../dist/server/index.js';

const env={CLUB_EDITOR_EMAIL:'editor@example.org',CLUB_API_KEY:'internal-test-only'.repeat(3),CLUB_TRANSFER_KEY:'bridge-test-only'.repeat(3)};
const editor={'oai-authenticated-user-id':'test','oai-authenticated-user-email':env.CLUB_EDITOR_EMAIL};
const local=(params={})=>new Request(clubOrigin+'/api/actas',{...params,headers:{...editor,'X-Club-Request':'1',...params.headers}});
const remote=(pass,method='GET',origin=clubOrigin)=>new Request(service+'/actas',{method,headers:{origin,'X-Club-Pass':pass}});
const sheet={id:'g1',revision:2,players:[{name:'Ejemplo',points:10,played:true}]};

test('El Worker puede leer las actas sin AbortSignal.timeout y solo envía al servidor la credencial interna',async t=>{
  t.mock.method(AbortSignal,'timeout',()=>{throw Error('no disponible');});
  t.mock.method(globalThis,'fetch',async req=>{
    assert.equal(req.url,service+'/actas');
    assert.equal(req.headers.get('authorization'),'Bearer '+env.CLUB_API_KEY);
    assert.equal(req.headers.has('oai-authenticated-user-email'),false);
    assert.equal(req.redirect,'manual');
    return Response.json([sheet]);
  });
  const result=await worker.fetch(local(),env);
  assert.match(result.headers.get('cache-control'),/no-store/);
  assert.deepEqual(await result.json(),[sheet]);
});
test('Una denegación de acceso y una petición externa nunca generan permisos',async t=>{
  t.mock.method(globalThis,'fetch',async()=>new Response('',{status:403}));
  const route=handler({});
  for(const request of [local(),local({headers:{'oai-authenticated-user-id':''}}),local({headers:{'oai-authenticated-user-email':'other@example.org'}}),local({method:'PUT',body:'{}',headers:{origin:'https://example.org','Content-Type':'application/json'}})]){
    const r=await route.fetch(request,env);
    assert.equal(r.status,403);
    assert.equal((await r.json()).transfer,undefined);
  }
});
test('El permiso está limitado al origen, ruta, operación, texto exacto y caducidad',async()=>{
  const key=env.CLUB_TRANSFER_KEY;
  const now=Date.now(),body=JSON.stringify(sheet);
  const pass=await grant(key,'PUT',body,now);
  assert.ok(await checkGrant(remote(pass,'PUT'),key,body,now));
  assert.equal(await checkGrant(remote(pass,'PUT'),key,body,now+45000),false);
  assert.equal(await checkGrant(remote(pass,'PUT'),key,body+' ',now),false);
  assert.equal(await checkGrant(remote(pass,'PUT'),key+'!',body,now),false);
  assert.equal(await checkGrant(remote(pass,'PUT','https://other.example'),key,body,now),false);
  assert.equal(await checkGrant(remote(pass),key,body,now),false);
  assert.equal(await checkGrant(remote(pass.slice(0,-1)+'x','PUT'),key,body,now),false);
  assert.equal(await checkGrant(new Request(service+'/sync',{method:'PUT',headers:remote(pass).headers}),key,body,now),false);
});
for (const method of ['GET','PUT'])test('Se recuperan las estadísticas tras un fallo de transporte durante '+method,async t=>{
  let calls=0;
  t.mock.method(console,'warn',()=>{});
  t.mock.method(globalThis,'fetch',async (target,init)=>{
    ++calls;
    if(target instanceof Request)throw TypeError('fallo de conexión');
    if(target==='/api/actas')return worker.fetch(local({...init,headers:{...init.headers,origin:clubOrigin}}),env);
    assert.equal(target,service+'/actas');
    assert.equal(init.credentials,'omit');
    assert.equal(init.cache,'no-store');
    assert.ok(!JSON.stringify(init.headers).includes(env.CLUB_API_KEY));
    assert.ok(!JSON.stringify(init.headers).includes(env.CLUB_TRANSFER_KEY));
    const req=new Request(target,{...init,headers:{...init.headers,origin:clubOrigin}});
    assert.ok(await checkGrant(req,env.CLUB_TRANSFER_KEY,await req.text()));
    return Response.json(method==='GET'?[sheet]:sheet);
  });
  const r=await clubRequest('/api/actas',method==='GET'?undefined:JSON.stringify(sheet));
  const result=await r.json();
  if(method==='GET')assert.equal(playerStats(result)[0].points,10);
  else assert.deepEqual(result,sheet);
  assert.equal(calls,3);
});
test('La agenda tiene respaldo público y las actas no se almacenan en la caché',async t=>{
  t.mock.method(globalThis,'fetch',async target=>{
    if(target==='/api/agenda')return new Response(null,{status:503});
    assert.equal(target,service+'/agenda');
    return Response.json({games:[1,2]});
  });
  assert.equal((await (await clubRequest('/api/agenda')).json()).games.length,2);
  const file=async path=>(await worker.fetch(new Request(clubOrigin+path))).text();
  assert.doesNotMatch(await file('/sw.js'),/actas|\/api\//);
  assert.doesNotMatch(await file('/club.js'),/CLUB_(TRANSFER|API)_KEY|CLUB_EDITOR_EMAIL/);
});
