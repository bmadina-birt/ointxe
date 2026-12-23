// Solo los dos servidores conocen la clave. El permiso de respaldo vale exclusivamente
// para la operación firmada desde la aplicación privada, durante 45 segundos.
export const service='https://br-purple-firefly-bhtr1war-club.compute.c-10.eu-central-1.aws.neon.tech';
export const clubOrigin='https://ointxe-arrasate.bmadina.chatgpt.site';
const encoder=new TextEncoder();
const payload=(method,until,body,path)=>encoder.encode(JSON.stringify(['ointxe-1',clubOrigin,path,method,until,body]));
const paths=['/actas','/edicion','/noticias'];
const key=(secret,operation)=>crypto.subtle.importKey('raw',encoder.encode(secret),{name:'HMAC',hash:'SHA-256'},false,[operation]);
export async function grant(secret,method,body='',now=Date.now(),path='/actas') {
  if(!secret||secret.length<32||!['GET','PUT'].includes(method)||!paths.includes(path))throw Error('Permiso no disponible');
  const until=now+45000;
  const signature=await crypto.subtle.sign('HMAC',await key(secret,'sign'),payload(method,until,body,path));
  return until+'.'+Array.from(new Uint8Array(signature),v=>v.toString(16).padStart(2,'0')).join('');
}
export async function checkGrant(req,secret,body='',now=Date.now()) {
  const path=new URL(req.url).pathname;
  if(!secret||secret.length<32||req.headers.get('origin')!==clubOrigin||!paths.includes(path)||
      !['GET','PUT'].includes(req.method))return false;
  const parts=/^(\d{13})\.([0-9a-f]{64})$/.exec(req.headers.get('x-club-pass')||'');
  if(!parts)return false;
  const until=Number(parts[1]);
  if(until<=now||until>now+60000)return false;
  const signature=Uint8Array.from(parts[2].match(/../g),s=>parseInt(s,16));
  return crypto.subtle.verify('HMAC',await key(secret,'verify'),signature,payload(req.method,until,body,path));
}
