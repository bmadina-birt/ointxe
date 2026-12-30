import {readFile} from 'node:fs/promises';
import {api} from '../server.mjs';

const path=process.argv[2];
let body=await readFile(path,'utf8');
if (/"(acta_url|players|periods|reports|scoresheet|fingerprint|licence)"\s*:/i.test(body)) throw Error('Se ha detectado un campo privado');
const calendar=JSON.parse(body);
const hasReview=Object.hasOwn(calendar,'_review');
const review=calendar._review;
if(hasReview){
  delete calendar._review;
  body=JSON.stringify(calendar);
}
const authUrl=new URL(process.env.ACTIONS_ID_TOKEN_REQUEST_URL);
async function identity(audience){
  authUrl.searchParams.set('audience',audience);
  const token=await fetch(authUrl,{headers:{Authorization:'Bearer '+process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN},
    redirect:'error',signal:AbortSignal.timeout(7000)});
  if(!token.ok)throw Error('Fallo de identidad en GitHub Actions');
  return (await token.json()).value;
}
const value=await identity('ointxe-calendar');

// El servidor solo acepta una fecha posterior. Reenviar el mismo cuerpo es idempotente.
const transient=new Set([408,429,500,502,503,504]);
const delays=[0,3000,12000,27000];
for (const [attempt,delay] of delays.entries()) {
  if (delay) {
    console.warn('Servicio temporalmente no disponible. Reintento '+attempt+' de '+(delays.length-1)+'.');
    await new Promise(resolve=>setTimeout(resolve,delay));
  }
  let response;
  try {
    response=await fetch(api+'sync',{
      method:'POST', body, redirect:'error', signal:AbortSignal.timeout(22000),
      headers:{'Content-Type':'application/json',Authorization:'Bearer '+value},
    });
  } catch (error) {
    if (attempt===delays.length-1) throw error;
    continue;
  }
  if (response.ok) {
    const result=await response.json();
    if(result.extra===false)console.warn('::warning::Sin actualización de amistosos. Se conserva la última publicada.');
    console.log(result.total+' partidos. '+(result.updated?'Agenda actualizada.':'La agenda ya estaba al día.'));
    break;
  }
  await response.body?.cancel();
  if (!transient.has(response.status)||attempt===delays.length-1)
    throw Error('No se actualizó el calendario. HTTP '+response.status);
}

// La agenda ya está publicada. Un problema en el control complementario no la bloquea.
if(hasReview){
  let stored=false,status;
  for(const wait of [0,3500,10000]){
    if(wait)await new Promise(resolve=>setTimeout(resolve,wait));
    try{
      const token=await identity('ointxe-continuity');
      const response=await fetch('https://ointxe.pages.dev/api/seguimiento',{
        method:'POST',redirect:'error',signal:AbortSignal.timeout(18000),
        headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},
        body:JSON.stringify({season:calendar.season,updated:calendar.updated,review})
      });
      status=response.status;
      if(response.ok&&(await response.json()).ok===true){
        stored=true;
        console.log('Parte de seguimiento y agenda de reserva actualizados.');
        break;
      }
      if(!transient.has(response.status))break;
    }catch{}
  }
  if(!stored)console.warn('::warning::Agenda publicada. Pendiente de actualizar el parte de seguimiento y la reserva en R2.'+(status?' HTTP '+status:''));
}
