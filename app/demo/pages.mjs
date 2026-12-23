import {mkdir,writeFile} from 'node:fs/promises';
import {strToU8,zipSync} from 'fflate';
import {buildWorker,publicFiles} from './build.mjs';
import {headers} from './worker.mjs';

// La lista cerrada de archivos es la misma que en la presentación de Sites.
// No se recorre el directorio de compilación de la aplicación privada.
export async function pagesZip(){
  const files=await publicFiles();
  const archive={};
  for(const [path,[,body]] of Object.entries(files)){
    archive[path.slice(1)]=Buffer.from(body,'base64');
  }
  archive['404.html']=strToU8('<!doctype html><meta charset="utf-8"><title>404 · Ointxe</title><a href="/">Ointxe Saskibaloia</a>');
  archive['_headers']=strToU8(['/*',...Object.entries(headers).map(([k,v])=>'  '+k+': '+v),
    '/sw.js','  Cache-Control: no-cache',''].join('\n'));
  archive['_routes.json']=strToU8(JSON.stringify({version:1,include:['/api/*'],exclude:[]}));
  archive['_worker.js']=await buildWorker(null);
  return zipSync(archive,{level:6});
}

if(import.meta.main){
  const bytes=await pagesZip();
  await mkdir('demo/dist',{recursive:true});
  await writeFile('demo/dist/Ointxe-Cloudflare.zip',bytes);
  console.log('Cloudflare Pages · '+bytes.byteLength+' bytes');
}
