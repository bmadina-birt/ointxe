// R2 privado. Las suscripciones y la clave de firma nunca se sirven como archivos del sitio.
import {buildPushPayload} from '@block65/webcrypto-web-push';
import {base64url} from 'jose';

const ROOT='operations/v1/';
const keys=ROOT+'vapid.json',devices=ROOT+'devices.json';
export const stampKey=ROOT+'status.json';
export const seasonKey=ROOT+'seasons.json';
export async function read(bucket,key){
  const entry=await bucket.get(key);
  return {value:entry?await entry.json():null,etag:entry?.etag};
}
export function save(bucket,key,value,etag){
  return bucket.put(key,JSON.stringify(value),{
    onlyIf:etag?{etagMatches:etag}:{etagDoesNotMatch:'*'},
    httpMetadata:{contentType:'application/json',cacheControl:'private, no-store'}
  });
}
async function credentials(bucket){
  const existing=(await read(bucket,keys)).value;
  if(existing)return existing;
  const pair=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);
  const fresh={subject:'https://ointxe.pages.dev/',privateKey:(await crypto.subtle.exportKey('jwk',pair.privateKey)).d,
    publicKey:base64url.encode(new Uint8Array(await crypto.subtle.exportKey('raw',pair.publicKey)))};
  return await save(bucket,keys,fresh)?fresh:(await read(bucket,keys)).value;
}
export const publicKey=async bucket=>(await credentials(bucket)).publicKey;

const hosts=new Map([
  ['fcm.googleapis.com',/^\/(?:fcm|wp)\/(?:send|[a-z0-9-]+)\/[\w:.-]+$/],
  ['updates.push.services.mozilla.com',/^\/wpush\/v[12]\/[\w.=-]+$/],
  ['web.push.apple.com',/^\/[\w.=-]+$/]
]);

export async function validDevice(input){
  try{
    const {endpoint,keys:{auth,p256dh}}=input;
    if(typeof endpoint!=='string'||endpoint.length>1400)return null;
    const url=new URL(endpoint);
    if(url.protocol!=='https:'||url.port||url.search||url.hash||url.username||url.password||
      !hosts.get(url.hostname)?.test(url.pathname)||url.href!==endpoint||
      typeof auth!=='string'||typeof p256dh!=='string'||!/^[\w-]{22}$/.test(auth)||!/^[\w-]{87}$/.test(p256dh))return null;
    await crypto.subtle.importKey('raw',base64url.decode(p256dh),{name:'ECDH',namedCurve:'P-256'},false,[]);
    return {endpoint,keys:{auth,p256dh}};
  }catch{return null;}
}
export async function register(bucket,input,now=Date.now()){
  const action=input?.action;
  if(!['enable','disable','status','reset'].includes(action))return {error:'invalid'};
  const device=await validDevice(input?.subscription);
  if(!device&&action!=='reset')return {error:'invalid'};
  const {value,etag}=await read(bucket,devices);
  const items=(value||[]).filter(d=>d.until>now);
  const mine=items.find(d=>d.subscription.endpoint===device?.endpoint);
  if(action==='status')return {enabled:!!mine};
  const next=action==='reset'?[]:items.filter(d=>d!==mine);
  if(action==='enable'){
    if(next.length>=6)return {error:'limit'};
    next.push({subscription:device,until:now+180*86400000,lang:input.lang==='eu'?'eu':'es',
      sent:mine?.sent||[],last:mine?.last||0});
  }
  if(!await save(bucket,devices,next,etag))return {error:'conflict'};
  return {enabled:action==='enable'};
}
export async function overview(bucket){
  if(!bucket)return null;
  const [stamp,season,list,preview]=await Promise.all([stampKey,seasonKey,devices,ROOT+'preview.json'].map(k=>read(bucket,k)));
  const next=season.value?.candidate;
  const {snapshot,...watch}=stamp.value||{};
  return {watch:stamp.value?watch:null,season:season.value,devices:(list.value||[]).filter(d=>d.until>Date.now()).length,
    preview:next&&preview.value?.season===next.season&&preview.value.id===next.id?preview.value:null};
}
async function deliver(device,vapid){
  const sub=await validDevice(device.subscription);
  if(!sub)return 410;
  const payload=await buildPushPayload({data:{lang:device.lang},options:{ttl:3600,topic:'ointxe-admin'}},sub,vapid);
  const response=await fetch(sub.endpoint,{...payload,redirect:'manual',signal:AbortSignal.timeout(6000)});
  await response.body?.cancel();
  return response.status;
}

// Una notificación genérica por incidencia, tras dos controles, respetando la noche.
// Las bajas concurrentes ganan a cualquier actualización de entrega.
export async function distribute(bucket,current,previous,hour,now,send=deliver){
  const {value,etag}=await read(bucket,devices);
  if(!value?.length)return {sent:0,failed:0};
  const list=[],retry=[],due=current.filter(id=>previous.includes(id));
  let sent=0,failed=0,dirty=false,attempts=0,vapid;
  for(const item of value){
    if(item.until<=now){dirty=true;continue;}
    const remembered=item.sent.filter(id=>current.includes(id));
    if(remembered.length!==item.sent.length){item.sent=remembered;dirty=true;}
    if(hour>=8&&hour<21&&now-item.last>=12*3600000&&due.some(id=>!item.sent.includes(id))&&attempts<2){
      attempts++;
      try{
        vapid??=await credentials(bucket);
        const code=await send(item,vapid);
        if(code===404||code===410){dirty=true;continue;}
        if(code>=200&&code<300){
          item.sent=due;item.last=now;sent++;dirty=true;
          list.push(item);
          continue;
        }
      }catch{}
      // Dos dispositivos en fallo no deben bloquear al resto de Dirección.
      failed++;dirty=true;retry.push(item);
      continue;
    }
    list.push(item);
  }
  if(dirty)await save(bucket,devices,list.concat(retry),etag);
  return {sent,failed};
}
