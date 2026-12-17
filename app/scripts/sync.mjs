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
const response=await fetch(api+'sync',{method:'POST',body,headers:{'Content-Type':'application/json',Authorization:'Bearer '+value},redirect:'error',signal:AbortSignal.timeout(60000)});
if(!response.ok) throw Error('No se actualizó el calendario. HTTP '+response.status);
const result=await response.json();
console.log(result.total+' partidos. '+(result.updated?'Agenda actualizada.':'La agenda ya estaba al día.'));
