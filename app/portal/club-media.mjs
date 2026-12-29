import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {dirname} from 'node:path';
import club from './club-media.json' with {type:'json'};
import crests from './escudos.json' with {type:'json'};

const manifest={...club,...Object.fromEntries(Object.values(crests).map(item=>['escudos/'+item.file,item]))};

// El historial de Git guarda la procedencia y la huella, sin duplicar fotos ni documentos.
// La copia de Pages sirve para preparar la siguiente publicación desde un checkout vacío.
export function checkAsset(name,bytes){
  if(!/^[a-z0-9-]+\/[a-z0-9-]+\.(webp|pdf|mp4|png|jpg)$/.test(name)||
    createHash('sha256').update(bytes).digest('hex')!==manifest[name]?.sha256)
    throw Error('Revisar el archivo del club '+name);
  return bytes;
}

export async function clubMedia(){
  const source=process.env.OINTXE_ARCHIVE_HOST||'ointxe.pages.dev';
  if(!/^(?:[a-z0-9-]+\.)?ointxe\.pages\.dev$/.test(source))throw Error('Origen del archivo no válido');
  const files={},queue=Object.keys(manifest);
  async function load(){
    while(queue.length){
      const name=queue.shift(),path='archivo/'+name,dest='portal/dist/'+path;
      let bytes;
      try{
        bytes=await readFile(dest);
      }catch(err){
        if(err.code!=='ENOENT')throw err;
        const response=await fetch('https://'+source+'/'+path,{redirect:'error',signal:AbortSignal.timeout(45000)});
        if(!response.ok)throw Error('No se pudo recuperar '+path+' ('+response.status+')');
        bytes=checkAsset(name,Buffer.from(await response.arrayBuffer()));
        await mkdir(dirname(dest),{recursive:true});
        await writeFile(dest,bytes);
      }
      files[path]=checkAsset(name,bytes);
    }
  }
  await Promise.all(Array.from({length:4},load));
  return files;
}
