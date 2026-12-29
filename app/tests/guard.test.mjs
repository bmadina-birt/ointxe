import test from 'node:test';
import assert from 'node:assert/strict';
import {base64url} from 'jose';
import {read,save,stampKey,register,distribute,overview,validDevice} from '../portal/alerts.mjs';
import {guard,evaluate,inspectSchedule,lastSlot,recover} from '../portal/guard.mjs';
import {archive,checkSeason,identify,planSeason,references} from '../portal/season-watch.mjs';
import {portalWorker} from '../portal/worker.mjs';
import {reconcile} from '../portal/continuity.mjs';
import {agendaHealth} from '../agenda-health.mjs';
import calendar from '../public/temporada.json' with {type:'json'};

const now=Date.parse('2026-12-29T11:00:00+01:00'),today='2026-12-29',updated=new Date(now).toISOString();
const data={...calendar,updated};
const sample=data.games.find(g=>g.id==='gisaski-3290613');
const review=reconcile(data,{times:{[sample.id]:['2027-02-13','18:00']}});
const workflow={state:'active',busy:false,failed:false};
const normal={data,now,review,backup:updated,workflow};
const club='https://test.invalid';
function bucket(){
  const files=new Map();
  let rev=0;
  return {files,head:async k=>files.get(k),get:async k=>files.get(k),list:async()=>({objects:[{key:'recovery/v1/club-06.bin',uploaded:new Date(now)}]}),
    async put(key,value,opts){
      const old=files.get(key);
      if(opts.onlyIf.etagDoesNotMatch==='*'?old:opts.onlyIf.etagMatches!==old?.etag)return null;
      const entry={etag:String(++rev),json:async()=>JSON.parse(value),customMetadata:opts.customMetadata};
      files.set(key,entry);return entry;
    }};
}
const iso=n=>new Date(now+n*3600000).toISOString();
const html=(current,show=true)=>`<ul id="detalle_f_temporada"><li data-val="29" class="${current===29?'active':''}"><span>2026/2027</span></li>
  ${show?'<li data-val="32"><span>2027/2028</span></li>':''}
  <li data-val="28" class="${current===28?'active':''}"><span>2025/2026</span></li></ul>
  <ul id="detalle_f_referencia">${['PROVINCIAL FEDERADO Y ESCOLAR','Partidos ESCUELAS BCTO. Alevín y Benjamín',
    'COMPETICIÓN VASCA','COMPETICIÓN ESTATAL','ARRASATE - ESKORIATZA (Alto Deba)'].map((name,i)=>
    '<li data-val="'+(current===29?[618,619,620,621,633]:[589,590,592,593,606])[i]+'">'+name+' '+(current===29?'2026-27':'2025-26')+'</li>').join('')}</ul>`;
const get=async id=>html(id==='28'?28:29,false);
const wait=async path=>path?{workflow_runs:[{workflow_id:434850950,head_branch:'main',id:53,created_at:updated,status:'completed',conclusion:'success'}]}:
  {path:'.github/workflows/agenda.yml',id:434850950,state:'active'};

test('El cambio de temporada usa las referencias publicadas, nunca el número siguiente ni coincidencias ambiguas',async()=>{
  const plan=await planSeason({...data,season:'2025/26'},get);
  assert.equal(plan.current.id,'28');
  assert.equal(plan.current.refs.local,'606');
  assert.deepEqual(plan.candidate,{season:'2026/27',id:'29',complete:true,
    refs:{provincial:'618',schools:'619',region:'620',state:'621',local:'633'}});
  assert.equal(identify(html(29),2027).id,'32');
  assert.equal((await planSeason(data,get)).candidate,null);
  assert.throws(()=>references(html(28),2026));
  assert.equal(references(html(29).replace('COMPETICIÓN VASCA','Otra liga'),2026).complete,false);
  assert.throws(()=>identify('otra página',2027));
  const b=bucket(),prev={...data,season:'2025/26'};
  const ok=await checkSeason(b,prev,today,get);
  const retry=await checkSeason(b,prev,'2026-12-30',async()=>{throw Error();});
  assert.deepEqual(retry.candidate,ok.candidate);
  assert.equal(retry.failedSince,'2026-12-30');
  assert.equal((await checkSeason(b,data,'2026-12-31',get)).candidate,null);
  await archive(b,prev);await archive(b,data);await archive(b,{...data,updated:iso(-2)});
  assert.equal((await read(b,'operations/v1/history/2026-27.json')).value.updated,updated);
  assert.equal((await read(b,'operations/v1/history/2025-26.json')).value.season,'2025/26');
});

test('Control independiente del programador, retrasos, dos horas civiles y casos con intervención manual',async()=>{
  assert.equal(lastSlot('2026-12-28T18:16'),'2026-12-27T21:37');
  assert.equal(lastSlot('2027-03-28T21:37'),'2027-03-28T21:37');
  assert.deepEqual(evaluate(normal).problems,[]);
  const old={...normal,data:{...data,updated:iso(-45)}};
  assert.ok(evaluate(old).problems.includes('delay'));
  assert.ok(evaluate(old).retry);
  assert.ok(!evaluate({...old,previous:{attempt:lastSlot('2026-12-29T11:00')}}).retry);
  assert.ok(!evaluate({...old,workflow:{...workflow,busy:true}}).retry);
  assert.ok(evaluate({...normal,backup:iso(-61)}).problems.includes('backup'));
  assert.ok(evaluate({...normal,workflow:{state:'inactive'}}).problems.includes('schedule'));
  assert.ok(evaluate({...normal,now:Date.parse('2027-02-10T09:00Z')}).problems.includes('source/'+sample.id));
  const calls=[];
  const call=async (path,init)=>calls.push([path,init.method,init.body]);
  assert.ok(!await recover('',workflow,call));
  assert.ok(!await recover('sample',{state:'disabled'},call));
  assert.ok(!await recover('sample',{state:'active',busy:true},call));
  assert.equal(calls.length,0);
  assert.ok(await recover('sample',{state:'inactive'},call));
  assert.deepEqual(calls,[['/enable','PUT',undefined],['/dispatches','POST','{"ref":"main"}']]);
  assert.ok((await inspectSchedule(wait)).state==='active');
  await assert.rejects(inspectSchedule(async()=>({id:42})));
});

async function subscription(){
  const client=await crypto.subtle.generateKey({name:'ECDH',namedCurve:'P-256'},true,['deriveBits']);
  const p256dh=base64url.encode(new Uint8Array(await crypto.subtle.exportKey('raw',client.publicKey)));
  return {endpoint:'https://fcm.googleapis.com/fcm/send/random:example',keys:{auth:base64url.encode(crypto.getRandomValues(new Uint8Array(16))),p256dh}};
}

test('La suscripción es privada, se verifica Dirección en cada operación y no se permiten destinos arbitrarios',async t=>{
  const b=bucket(),worker=portalWorker(null),headers={origin:club,'X-Club-Request':'1',
    'Content-Type':'application/json',cookie:'__Host-ointxe='+'z'.repeat(43)};
  let manage=false;
  const sub=await subscription();
  const doRequest=(action,extra={})=>worker.fetch(new Request(club+'/api/avisos',{method:'PUT',headers:{...headers,...extra},
    body:JSON.stringify({action,subscription:sub})}),{OINTXE_MEDIA:b},{});
  t.mock.method(globalThis,'fetch',async()=>Response.json({manage}));
  for(const endpoint of ['https://example.net/x','https://fcm.googleapis.com.example.org/fcm/send/x',
    'https://fcm.googleapis.com:8543/fcm/send/x','https://web.push.apple.com/foo?bad','http://web.push.apple.com/x']){
    assert.equal(await validDevice({...sub,endpoint}),null);
  }
  assert.equal(await validDevice({...sub,keys:{auth:'x',p256dh:'abc'}}),null);
  assert.equal((await doRequest('enable')).status,403);
  manage=true;
  assert.equal((await doRequest('enable',{origin:'https://other.invalid'})).status,403);
  assert.equal((await doRequest('enable',{cookie:''})).status,403);
  for(const action of ['enable','enable','status'])assert.deepEqual(await (await doRequest(action)).json(),{enabled:true});
  assert.equal((await overview(b)).devices,1);
  assert.ok(!JSON.stringify(await overview(b)).includes('endpoint'));
  assert.equal((await doRequest('disable')).status,200);
  assert.equal((await overview(b)).devices,0);
  assert.equal((await doRequest('unknown')).status,422);
});

test('El envío real se prepara cifrado sin red. Sin aviso nocturno, duplicado o por incidencia pasajera',async t=>{
  const b=bucket(),sub=await subscription(),problem=['schedule'];
  await register(b,{action:'enable',subscription:sub},now);
  let count=0;
  t.mock.method(globalThis,'fetch',async(url,r)=>{
    count++;
    assert.equal(url,sub.endpoint);
    assert.equal(r.redirect,'manual');
    assert.equal(r.headers['content-encoding'],'aes128gcm');
    assert.match(r.headers.authorization,/^vapid /);
    assert.equal(r.body.byteLength,4096);
    return new Response(null,{status:201});
  });
  await distribute(b,problem,[],10,now);
  await distribute(b,problem,problem,23,now);
  assert.equal(count,0);
  assert.equal((await distribute(b,problem,problem,10,now)).sent,1);
  await distribute(b,problem,problem,10,now+86400000);
  assert.equal(count,1);
  await distribute(b,[],problem,10,now+86400000);
  await distribute(b,problem,problem,11,now+86400000,async()=>410);
  assert.equal((await overview(b)).devices,0);
});

test('Dos pasadas del Worker con GitHub inactivo generan un aviso y una única recuperación',async()=>{
  const b=bucket(),sub=await subscription();
  await register(b,{action:'enable',subscription:sub},now);
  await save(b,'continuity/v1/calendar.json',data);
  await save(b,'continuity/v1/review.json',review);
  let dispatches=0,sent=0;
  const options={github:async(path,init)=>{
    if(init)dispatches++;
    return {...await wait(''),state:'disabled_inactivity'};
  },page:get,send:async()=>{sent++;return 201;}};
  for(let i=0;i<3;i++)await guard({OINTXE_MEDIA:b,AGENDA_ACTIONS_TOKEN:'test-only'},now+i*1800000,options);
  assert.equal(dispatches,2);
  assert.equal(sent,1);
  const result=await guard({OINTXE_MEDIA:b},now+5500000,{...options,github:wait});
  assert.deepEqual(result.problems,[]);
  assert.equal((await read(b,stampKey)).value.automatic,false);
  const control=await overview(b);
  const view=agendaHealth({data,t:v=>v,now:today,ids:[],label:v=>v,shortDay:v=>v,esc:v=>v},
    {review,control,status:{calendar:updated},last:{phase:'done',finished:updated},backup:updated},now+5500000);
  assert.match(view,/Sin tareas para el club/);
  assert.match(view,/2027\/28/);
  assert.doesNotMatch(view,/random:example|test-only/);
});

test('Solo la identidad de pretemporada puede proponer un inventario y los datos no pasan a la agenda',async()=>{
  const {inventory,intake}=await import('../portal/season-preview.mjs');
  const {seasonKey}=await import('../portal/alerts.mjs');
  const plan=await planSeason({...data,season:'2025/26'},get);
  const b=bucket();
  await save(b,seasonKey,plan);
  const entry={id:'29-618-20',stage:'4-2',name:'Ointxe',category:'Júnior',first:'2026-09-11',games:3};
  const preview={season:'2026/27',id:'29',games:3,entries:[{...entry,players:['private']}]};
  const endpoint=async (action,preview,auth='Bearer a.b.c')=>intake(new Request(club+'/api/pretemporada',{method:'POST',
    headers:{authorization:auth,'Content-Type':'application/json'},body:JSON.stringify({action,preview})}),b,{},
    async(token,_,aud)=>token==='a.b.c'&&aud==='ointxe-season');
  assert.equal((await endpoint('check',null,'Bearer a.b.d')).status,403);
  assert.deepEqual((await (await endpoint('check')).json()).candidate,plan.candidate);
  assert.equal((await endpoint('save',preview)).status,200);
  assert.equal((await endpoint('save',{...preview,games:0,entries:[]})).status,409);
  for(const changed of [{id:'28-589-20'},{id:'29-622-20'},{first:'2025-09-11'},{first:'2027-02-31'},{name:'<image>'}]){
    assert.equal(inventory(plan,{...preview,entries:[{...entry,...changed}]}),null);
  }
  assert.deepEqual((await overview(b)).preview.entries,[entry]);
  const switched={...preview,entries:[{...entry,id:'29-618-21'}]};
  assert.equal((await endpoint('save',switched)).status,409);
  assert.ok((await overview(b)).preview.discrepancy);
  assert.deepEqual((await overview(b)).preview.entries,[entry]);
  assert.equal((await endpoint('save',{...preview,entries:[{...entry,name:'Nuevo patrocinador'}]})).status,200);
  assert.ok(!(await overview(b)).preview.discrepancy);
  assert.ok(!b.files.has('continuity/v1/calendar.json'));
});

test('Una consulta parcial o redirigida preserva el control de fechas sin acusar un parón ni relanzar',async t=>{
  const b=bucket(),old={...data,updated:iso(-45)};
  await save(b,'continuity/v1/calendar.json',old);
  await save(b,'continuity/v1/review.json',review);
  const env={OINTXE_MEDIA:b,AGENDA_ACTIONS_TOKEN:'test-only'};
  let calls=0;
  t.mock.method(globalThis,'fetch',async(url,init)=>{
    calls++;
    assert.equal(init.redirect,'manual');
    assert.equal(init.headers.Authorization,undefined);
    return new Response(null,{status:302,headers:{Location:'https://example.invalid/'}});
  });
  const a=await guard(env,now,{page:get});
  assert.equal(calls,1);
  assert.deepEqual(a.workflow,{state:'unknown',reason:'github-302'});
  assert.equal(a.unconfirmedSince,updated);
  assert.deepEqual(a.problems,['delay']);
  assert.equal(a.attempt,null);
  const partial=async path=>{
    if(path)throw Error('detalle que no se debe guardar');
    return wait('');
  };
  const v=await guard(env,now+1800000,{page:get,github:partial});
  assert.deepEqual(v.workflow,{state:'active',reason:'unavailable'});
  assert.equal(v.unconfirmedSince,updated);
  assert.equal(v.attempt,null);
  assert.equal(await recover('token',v.workflow,async()=>assert.fail()),false);
  const ok=await guard({OINTXE_MEDIA:b},now+3600000,{page:get,github:wait});
  assert.equal(ok.unconfirmedSince,null);
  assert.equal(ok.workflow.id,53);
  const panel=agendaHealth({data,t:v=>v,now:today,ids:[],label:v=>v,shortDay:v=>v,esc:v=>v},
    {review,control:{watch:a},status:{calendar:updated},last:{phase:'done',finished:updated},backup:updated},now);
  assert.match(panel,/Sin confirmar/);
  assert.doesNotMatch(panel,/Detenida|github-302/);
});

test('Dos dispositivos que no responden ceden el turno de envío a los demás',async()=>{
  const b=bucket(),problems=['schedule'],seen=[];
  for(const id of [1,2,3]){
    const device=await subscription();
    device.endpoint+=id;
    await register(b,{action:'enable',subscription:device},now);
  }
  const send=async item=>{
    const id=item.subscription.endpoint.slice(-1);
    seen.push(id);
    return id==='3'?201:503;
  };
  assert.deepEqual(await distribute(b,problems,problems,11,now,send),{sent:0,failed:2});
  assert.deepEqual(await distribute(b,problems,problems,12,now+1800000,send),{sent:1,failed:1});
  assert.deepEqual(seen,['1','2','3','1']);
});

test('El supervisor reutiliza el análisis solo el mismo día de Madrid con la misma agenda y el mismo contraste',async()=>{
  const b=bucket(),env={OINTXE_MEDIA:b},opts={page:get,github:wait},key='continuity/v1/calendar.json';
  const reviewKey='continuity/v1/review.json';
  const minutes=Date.parse('2026-12-29T22:50:00Z');
  const copy={...data,updated:new Date(minutes).toISOString()};
  await save(b,key,copy);
  const reviewTag=await save(b,reviewKey,{...review,updated:copy.updated});
  const getEntry=b.get;
  let loads=0;
  b.get=async k=>{if(k===key)loads++;return getEntry(k);};
  const first=await guard(env,minutes,opts);
  assert.equal(first.snapshot.day,'2026-12-29');
  const second=await guard(env,minutes+60000,{...opts,github:async()=>({...await wait(''),state:'disabled_manually'})});
  assert.equal(loads,1);
  assert.ok(second.problems.includes('schedule'));
  assert.ok(!('snapshot' in (await overview(b)).watch));
  const next=await guard(env,minutes+600000,opts);
  assert.equal(loads,2);
  assert.equal(next.snapshot.day,'2026-12-30');
  assert.ok(!next.problems.includes('schedule'));
  await save(b,reviewKey,{...review,updated:copy.updated,conflicts:review.conflicts.map(c=>({...c,score:true}))},reviewTag.etag);
  const changed=await guard(env,minutes+1200000,opts);
  assert.equal(loads,3);
  assert.ok(changed.problems.includes('source/'+sample.id));
  const later=await guard(env,minutes+1800000,opts);
  assert.equal(loads,3);
  assert.deepEqual(later.problems,changed.problems);
  await save(b,key,{...copy,games:copy.games.filter(g=>g.id!==sample.id)},b.files.get(key).etag);
  const fixed=await guard(env,minutes+2400000,opts);
  assert.equal(loads,4);
  assert.ok(!fixed.problems.includes('source/'+sample.id));
  b.files.delete(key);
  assert.ok((await guard(env,minutes+3000000,opts)).problems.includes('agenda'));
});
