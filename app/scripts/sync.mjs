import {readFile} from 'node:fs/promises';
import {api} from '../server.mjs';

const path=process.argv[2];
const body=await readFile(path,'utf8');
if (/"(acta_url|players|periods|reports|scoresheet|fingerprint|licence)"\s*:/i.test(body)) throw Error('Se ha detectado un campo privado');
const authUrl=new URL(process.env.ACTIONS_ID_TOKEN_REQUEST_URL);
authUrl.searchParams.set('audience','ointxe-calendar');
const token=await fetch(authUrl,{headers:{Authorization:'Bearer '+process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN},redirect:'error'});
if (!token.ok) throw Error('Fallo de identidad en GitHub Actions');
const {value}=await token.json();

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
    console.log(result.total+' partidos. '+(result.updated?'Agenda actualizada.':'La agenda ya estaba al día.'));
    break;
  }
  await response.body?.cancel();
  if (!transient.has(response.status)||attempt===delays.length-1)
    throw Error('No se actualizó el calendario. HTTP '+response.status);
}
