import test from 'node:test';
import assert from 'node:assert/strict';
import {portalWorker} from '../portal/worker.mjs';
import {digest,seal} from '../api/backup.mjs';
import {storageStatus} from '../portal/storage.mjs';
const origin='https://test.invalid';
const worker=portalWorker(null,'poster','panel');
const cookie='__Host-ointxe='+'a'.repeat(43);
function storage(){
  const files=new Map();
  return {files,async put(key,bytes,{sha256}){
    assert.equal(digest(new Uint8Array(bytes)),sha256);
    const value={key,body:bytes,size:bytes.byteLength,uploaded:new Date(),checksums:{sha256:Buffer.from(sha256,'hex')}};
    files.set(key,value);
    return value;
  },async get(key){return files.get(key);},
  async list({prefix}){return {objects:[...files.values()].filter(o=>o.key.startsWith(prefix))};}};
}
const request=(bucket,path,options={},ctx)=>worker.fetch(
  new Request(origin+'/api/'+path,options),{OINTXE_MEDIA:bucket},ctx);

test('La descarga de un PDF en R2 exige permiso de Neon y verifica tamaño y huella',async t=>{
  const bucket=storage(),body=Buffer.alloc(64,5),id='pdf-'+crypto.randomUUID();
  const result={id,size:body.length,digest:digest(body),mime:'application/pdf'};
  t.mock.method(globalThis,'fetch',async (path,init)=>{
    if(!init.headers.has('authorization'))return Response.json({},{status:403});
    const post=init.method==='POST';
    if(post){
      assert.equal(init.headers.get('x-club-storage'),'r2');
      assert.deepEqual(Buffer.from(await new Response(init.body).arrayBuffer()),body);
    }
    return Response.json(result,{status:post?201:200,headers:{'X-Club-Storage':'r2'}});
  });
  const headers={cookie,origin,'x-club-request':'1','content-type':result.mime};
  const upload=await request(bucket,'gestion/docs/archivo',{headers,method:'POST',body});
  assert.equal(upload.status,201);
  assert.deepEqual(await upload.json(),{id});
  assert.equal(bucket.files.size,1);
  assert.equal((await request(bucket,'recursos/'+id)).status,403);
  const get=()=>request(bucket,'recursos/'+id,{headers:{cookie}});
  const r=await get();
  assert.match(r.headers.get('content-security-policy'),/sandbox/);
  assert.match(r.headers.get('cache-control'),/no-store/);
  assert.deepEqual(Buffer.from(await r.arrayBuffer()),body);
  bucket.files.get('media/v1/'+id).checksums.sha256=new Uint8Array(32);
  assert.equal((await get()).status,503);
});

test('La copia solo acepta el flujo validado y nunca devuelve los datos. Rota por día UTC',async t=>{
  const bucket=storage();
  const encrypted=seal({test:'x'.repeat(30)},Buffer.alloc(32));
  const upstream=t.mock.method(globalThis,'fetch',async (url,options)=>{
    assert.match(url,/\/sheets\/backup$/);
    assert.equal(options.body,undefined);
    return new Response(encrypted,{headers:{'Content-Type':'application/octet-stream','X-Backup-SHA256':digest(encrypted)}});
  });
  const options={method:'POST',headers:{Authorization:'Bearer unit.test.only'}};
  assert.equal((await request(bucket,'operaciones')).status,403);
  assert.equal((await request(bucket,'respaldo')).status,403);
  assert.equal((await request(bucket,'respaldo',{...options,headers:{...options.headers,origin}})).status,403);
  assert.equal(upstream.mock.callCount(),0);
  const now=100*86400000;
  for(const days of [0,0,1,28]){
    t.mock.method(Date,'now',()=>now+days*86400000);
    assert.deepEqual(await (await request(bucket,'respaldo',options)).json(),{ok:true});
  }
  assert.equal(bucket.files.size,2);
  assert.ok((await storageStatus(bucket)).backup);
  assert.equal((await request(bucket,'recovery/v1/club-00.bin')).status,404);
});

test('Solo se reutiliza el contenido público anónimo. La edición lo invalida',async t=>{
  let cached;
  const before=globalThis.caches;
  t.after(()=>{globalThis.caches=before;});
  globalThis.caches={default:{
    async match(){return cached?.clone();},
    async put(key,value){assert.equal(value.headers.get('cache-control'),'public, max-age=35');cached=value;},
    async delete(){cached=null;}
  }};
  let count=0;
  t.mock.method(globalThis,'fetch',async ()=>Response.json({n:++count},{headers:{'X-Club-Feed':'published-v1','X-Club-TTL':'35'}}));
  const news=async headers=>(await request(null,'noticias',{headers},{waitUntil(){}})).json();
  assert.equal((await news()).n,1);
  assert.equal((await news()).n,1);
  assert.equal((await news({cookie})).n,2);
  assert.equal((await news({Authorization:'Bearer user'})).n,3);
  assert.equal((await news()).n,1);
  await request(null,'gestion/docs',{method:'PUT',body:'{}',headers:{cookie,origin,'x-club-request':'1','content-type':'application/json'}});
  assert.equal((await news()).n,5);
});

test('Las fotos de Noticias solo se borran con sesión, origen válido y reserva exacta de Neon',async t=>{
  const files=[],calls=[],id='img-'+crypto.randomUUID(),path='fotos/'+id;
  let mode='deny';
  const bucket={async delete(key){if(mode==='outage')throw Error('offline');files.push(key);}};
  const headers={cookie,origin,'x-club-request':'1','content-type':'application/json'};
  const remove=(values=headers)=>request(bucket,path,{method:'DELETE',headers:values});
  t.mock.method(globalThis,'fetch',async (url,init)=>{
    assert.equal(init.method,'DELETE');
    assert.ok(url.endsWith('/'+path));
    const stage=init.headers.get('x-club-storage');
    calls.push(stage);
    if(mode==='deny')return Response.json({},{status:403});
    if(mode==='inUse')return Response.json({},{status:409});
    if(mode==='wrong')return Response.json({pending:'img-'+crypto.randomUUID()});
    if(mode==='neon'||stage==='r2-removed')return Response.json({deleted:id});
    return Response.json({pending:id});
  });
  assert.equal((await request(bucket,'fotos')).status,403);
  assert.equal((await remove({...headers,cookie:''})).status,403);
  assert.equal((await remove({...headers,origin:'https://otro.invalid'})).status,403);
  assert.equal((await remove({...headers,'x-club-request':''})).status,403);
  assert.equal((await request(bucket,'recursos/pic-'+crypto.randomUUID(),{method:'DELETE',headers})).status,405);
  assert.equal(calls.length,0);
  for(const [kind,status] of [['deny',403],['inUse',409],['wrong',503],['neon',200],['outage',503]]){
    mode=kind;
    assert.equal((await remove()).status,status);
    assert.equal(files.length,0);
  }
  mode='ok';
  const result=await remove();
  assert.deepEqual(await result.json(),{deleted:id});
  assert.match(result.headers.get('cache-control'),/no-store/);
  assert.deepEqual(calls.slice(-2),['r2','r2-removed']);
  assert.deepEqual(files,['media/v1/'+id]);
});
