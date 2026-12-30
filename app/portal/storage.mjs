import {service} from '../bridge.mjs';

const validHash=s=>typeof s==='string'&&/^[0-9a-f]{64}$/.test(s);
const validId=s=>/^(img|pic|pdf)-[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(s);
const binary=(id,mime)=>id.startsWith('pdf-')?mime==='application/pdf':['image/jpeg','image/webp'].includes(mime);
const backupPrefix='recovery/v1/';
const hex=bytes=>Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');

async function write(bucket,key,bytes,sha256,mime){
  if(!validHash(sha256))throw Error('digest');
  const stored=await bucket.put(key,bytes,{sha256,httpMetadata:{contentType:mime,cacheControl:'private, no-store'}});
  if(!stored||stored.size!==bytes.byteLength||hex(stored.checksums?.sha256)!==sha256)throw Error('object');
}

// Confiar solo en la respuesta de la función que comprueba la sesión y la publicación.
export async function objectResponse(bucket,path,result,copy,headers){
  const {id,digest,size,mime}=await result.json();
  if(!bucket||!validId(id)||!validHash(digest)||!binary(id,mime))throw Error('metadata');
  const key='media/v1/'+id;
  if(copy){
    if(copy.headers.get('content-type')?.split(';')[0]!==mime||result.status!==201||
      (path==='/fotos')!==id.startsWith('img-'))throw Error('upload');
    const bytes=await copy.arrayBuffer();
    if(bytes.byteLength!==size)throw Error('size');
    await write(bucket,key,bytes,digest,mime);
    return Response.json({id},{status:201,headers});
  }
  if(path!==(id.startsWith('img-')?'/fotos/':'/recursos/')+id)throw Error('key');
  const object=await bucket.get(key);
  if(!object||object.size!==size||hex(object.checksums?.sha256)!==digest)throw Error('integrity');
  const out=new Headers(headers);
  out.set('Content-Type',mime);
  if(mime==='application/pdf'){
    out.set('Content-Disposition','inline; filename="Ointxe.pdf"');
    out.set('Content-Security-Policy',"sandbox; default-src 'none'; frame-ancestors 'none'");
  }
  return new Response(object.body,{headers:out});
}

// El navegador nunca proporciona la clave de R2. Solo se borra una foto de Noticias
// si Neon ha reservado exactamente ese archivo después de comprobar permisos y usos.
export async function deletePhoto(bucket,path,headers,authorize){
  const fail=status=>new Response(null,{status,headers});
  const id=path.slice(7);
  if(!validId(id)||!id.startsWith('img-'))return fail(400);
  const start=await authorize(bucket?'r2':'neon');
  if(!start.ok)return fail([403,404,409].includes(start.status)?start.status:503);
  const result=await start.json();
  if(result.pending===id&&bucket){
    await bucket.delete('media/v1/'+id);
    const end=await authorize('r2-removed');
    if(!end.ok||(await end.json()).deleted!==id)return fail(503);
  }else if(result.deleted!==id)return fail(503);
  return Response.json({deleted:id},{headers});
}

// El cliente de GitHub no aporta bytes ni elige la clave. Solo la función de Neon
// puede producir el contenido después de verificar la identidad del flujo.
export async function backup(req,bucket,headers){
  const auth=req.headers.get('Authorization')||'';
  const fail=status=>new Response(null,{status,headers});
  if(req.method!=='POST'||req.headers.has('cookie')||req.headers.has('origin')||
    !/^Bearer [\w-]+\.[\w-]+\.[\w-]+$/.test(auth)||auth.length>8200)return fail(403);
  if(!bucket)return fail(503);
  const r=await fetch(service+'/sheets/backup',{method:'POST',headers:{Authorization:auth},redirect:'error'});
  if(!r.ok)return fail(r.status===403?403:503);
  if(r.headers.get('content-type')!=='application/octet-stream')return fail(503);
  const bytes=await r.arrayBuffer();
  if(bytes.byteLength<64||new TextDecoder().decode(bytes.slice(0,8))!=='OINTXE01')return fail(503);
  const slot=Math.floor(Date.now()/86400000)%28;
  const key=backupPrefix+'club-'+String(slot).padStart(2,'0')+'.bin';
  await write(bucket,key,bytes,r.headers.get('x-backup-sha256'),'application/octet-stream');
  return Response.json({ok:true},{headers});
}

export async function storageStatus(bucket){
  if(!bucket)return {storage:'neon',backup:null};
  try{
    const files=await bucket.list({prefix:backupPrefix,limit:32});
    const last=files.objects.filter(f=>/\/club-\d\d\.bin$/.test(f.key)).sort((a,b)=>b.uploaded-a.uploaded)[0];
    return {storage:'r2',backup:last?.uploaded||null};
  }catch{return {storage:'unknown',backup:null};}
}
