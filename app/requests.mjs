import {service} from './bridge.mjs';

async function timed(url,init) {
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),22000);
  try {
    return await fetch(url,{cache:'no-store',redirect:'error',signal:controller.signal,...init});
  } finally {clearTimeout(timer);}
}
async function request(path,body,force) {
  const isReport=path!=='/api/agenda';
  const init=body===undefined?{method:'GET'}:{method:'PUT',body};
  const headers=body===undefined?{}:{'Content-Type':'application/json'};
  let response;
  try {
    response=await timed(path,{...init,headers:isReport?{...headers,'X-Club-Request':'1'}:force?{'X-Club-Refresh':'1'}:headers});
  } catch(e) {if(isReport)throw e;}
  if(isReport) {
    if(response.status!==202)return response;
    const {transfer}=await response.json();
    if(!/^\d{13}\.[0-9a-f]{64}$/.test(transfer))throw Error('Permiso incorrecto');
    return timed(service+path.slice(4),{...init,headers:{...headers,'X-Club-Pass':transfer},credentials:'omit',referrerPolicy:'no-referrer'});
  }
  if(!response||response.status>=500)return timed(service+'/agenda',{credentials:'omit',referrerPolicy:'no-referrer'});
  return response;
}
async function readOnly(path,body){
  if(!['/api/agenda','/api/lf2'].includes(path)||body!==undefined)throw Error('Ruta incorrecta');
  return timed(path,{method:'GET',credentials:'omit'});
}
async function requestWithRetry(path,body,force=false){
  if((!['/api/actas','/api/agenda','/api/edicion','/api/noticias'].includes(path)&&!/^\/api\/actas\?team=[a-z0-9-]{1,70}$/.test(path))||(body!==undefined&&!['/api/actas','/api/edicion'].includes(path)))throw Error('Ruta incorrecta');
  // Un único reintento para lecturas transitorias. Las escrituras nunca se repiten en un bucle.
  if(body===undefined) {
    try {
      const first=await request(path,body,force);
      if(first.status<500)return first;
    } catch { /* Revalidar la sesión y obtener, si procede, un permiso nuevo. */ }
    await new Promise(resolve=>setTimeout(resolve,450));
  }
  return request(path,body,force);
}

export const clubRequest=typeof __OINTXE_DEMO__!=='undefined'&&__OINTXE_DEMO__?readOnly:requestWithRetry;
