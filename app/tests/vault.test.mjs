import test from 'node:test';
import assert from 'node:assert/strict';
import {zipSync,strToU8} from 'fflate';
import {classify,inspectZip} from '../vault-zip.mjs';
import {limits,originals,storeOriginal} from '../portal/vault.mjs';
import {official} from '../originals.mjs';

const game='gisaski-1234567',season='2025-26',origin='https://club.test';
const file=strToU8('%PDF-1.6'+' '.repeat(400)+'%%EOF'),other=strToU8('%PDF-1.5'+'x'.repeat(100)+'%%EOF');
const jar=entries=>new Blob([zipSync(entries)]);
const endpoint=area=>area+'/'+season+'/'+game;
const admin={token:'session',profile:async()=>({editor:true,manage:true}),calendar:async()=>({
  season:'2025/26',teams:{t:{pilot:true}},games:[{id:game,score:[64,72],homeId:'t'}]
})};
const call=(bucket,path,options={},actor=admin)=>originals(new Request(origin+'/api/'+path,options),bucket,
  {'Cache-Control':'private, no-store'},null,actor);
const upload={method:'PUT',body:file,headers:{Origin:origin,'X-Club-Request':'1','Content-Type':'application/octet-stream'}};
function memory(){
  const data=new Map();
  let rev=0;
  return {data,get:async k=>data.get(k),head:async k=>data.get(k),async put(k,body,opt={}){
    const pre=opt.onlyIf;
    if(pre?.etagMatches&&pre.etagMatches!==data.get(k)?.etag||pre?.etagDoesNotMatch==='*'&&data.has(k))return null;
    const value={body,size:body.length,etag:String(++rev),checksums:{sha256:Buffer.from(opt.sha256||'','hex')},
      customMetadata:opt.customMetadata,json:async()=>JSON.parse(body)};
    data.set(k,value);return value;
  }};
}
test('El visitante recibe solo una referencia vigente y comprobable de su partido',async()=>{
  const b=memory(),ref='L1234567.pdf';
  const get=()=>call(b,endpoint('federacion'),{},{});
  for(const name of ['https://otro.test/x.pdf','L9999999.pdf',ref+'?x=1',ref+'/../x','../../tema',{},'']){
    assert.equal(official(game,name),'');
  }
  assert.ok(official(game,'C1234567.JPEG').endsWith('C1234567.JPEG'));
  assert.ok(official(game,'12345678-9abc-4ccc-a321-123456789012').startsWith('https://basketbasko.com/es/match/'));
  assert.equal((await get()).status,204);
  for(const [at,value,status] of [[Date.now(),ref,200],[Date.now(),'L7654321.pdf',204],[0,ref,204],[Date.now(),'',204]]){
    await b.put('originals/v1/checks/'+season+'.json',JSON.stringify({[game]:{at,ref:value,secret:true}}));
    const r=await get();
    assert.equal(r.status,status);
    if(status===200)assert.deepEqual(await r.json(),{ref});
  }
});
test('Solo dirección con acceso deportivo puede importar. Las lecturas exigen permiso y sesión',async()=>{
  const b=memory(),path=endpoint('archivo');
  for(const v of [{},{manage:true},{editor:true},{publisher:true}]){
    const actor={...admin,profile:async()=>v};
    assert.equal((await call(b,path,upload,actor)).status,403);
    assert.equal((await call(b,'archivo/'+season,{},actor)).status,403);
    assert.equal((await call(b,path,{},{})).status,403);
  }
  assert.equal((await call(b,endpoint('custodia'),upload)).status,403);
  assert.equal((await call(b,path,{...upload,headers:{...upload.headers,Origin:'https://otro.test'}})).status,403);
  assert.equal((await call(b,endpoint('archivo').replace('1234567','2345678'),upload)).status,422);
  assert.equal((await call(b,path,{...upload,body:strToU8('<html>'+'z'.repeat(80))})).status,415);
  assert.equal(b.data.size,0);
  assert.equal((await call(b,path,upload)).status,201);
  assert.equal((await call(b,path,upload)).status,200);
  assert.equal((await call(b,endpoint('federacion'),{},{})).status,204);
  const read=await call(b,path,{}, {...admin,profile:async()=>({editor:true})});
  assert.equal(read.status,200);
  assert.match(read.headers.get('Content-Disposition'),/^attachment;/);
  assert.match(read.headers.get('Cache-Control'),/no-store/);
  assert.deepEqual(new Uint8Array(await read.arrayBuffer()),file);
  assert.equal((await call(b,path.replace(season,'2024-25'))).status,404);
});
test('Reserva condicional, reintento tras interrupción y conflictos sin copias duplicadas',async()=>{
  const b=memory(),save=(id=game,bytes=file)=>storeOriginal(b,season,id,bytes,'zip');
  const put=b.put.bind(b);
  b.put=async(k,...args)=>{if(k.includes('/private/'))throw Error('offline');return put(k,...args);};
  await assert.rejects(save());
  assert.equal((await call(b,endpoint('archivo'))).status,404);
  b.put=put;
  assert.equal(await save(),201);
  assert.equal(await save(game,other),409);
  assert.equal(await save('bb-12345'),409);
  assert.equal(b.data.size,2);
  assert.deepEqual((await(await call(b,'archivo/'+season)).json()).usage,{files:1,monthly:1,bytes:file.length});
  const race=memory();
  const results=await Promise.all([game,'bb-12345'].map(id=>storeOriginal(race,season,id,file,'zip')));
  assert.equal(results.filter(x=>x===201).length,1);
  assert.equal(race.data.size,2);
});
test('Los topes se aplican antes de escribir en R2, incluidos los originales pendientes',async()=>{
  for(const [size,count] of [[limits.bytes-1,0],[1,limits.monthly]]){
    const b=memory();
    await b.put('originals/v1/quota.json',JSON.stringify({files:{'bb-123':{size}},period:new Date().toISOString().slice(0,7),count}));
    assert.equal(await storeOriginal(b,season,game,file,'zip'),507);
    assert.equal(b.data.size,1);
  }
});
test('ZIP local con duplicados, cruce de temporadas, tipo engañoso, corrupción y expansión falsa',async()=>{
  const games=[{id:game}];
  const rows=await inspectZip(jar({'abril/L1234567.pdf':file,'gisaski-1234567.pdf':other,
    'C1234568.pdf':other,'foto.jpg':file,'otra.pdf':other}),games);
  assert.deepEqual(classify(rows,{}),['repeat','repeat','other','invalid','choose']);
  rows[1].selected=false;
  assert.equal(classify(rows,{})[0],'ready');
  assert.equal(classify(rows,{[game]:{digest:rows[0].hash,ready:true}})[0],'exists');
  assert.equal(classify(rows,{[game]:{digest:rows[1].hash,ready:true}})[0],'conflict');
  await assert.rejects(inspectZip(jar({'../acta.pdf':file}),games));
  const compressed=zipSync({'acta.pdf':file});
  const view=new DataView(compressed.buffer);
  const directory=view.getUint32(compressed.byteLength-6,true);
  view.setUint32(directory+24,42,true);
  await assert.rejects(inspectZip(new Blob([compressed]),games));
  view.setUint32(directory+24,file.length,true);
  view.setUint32(directory+16,0,true);
  await assert.rejects(inspectZip(new Blob([compressed]),games));
});
