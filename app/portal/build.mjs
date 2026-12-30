import {build} from 'esbuild';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {zipSync,strToU8} from 'fflate';
import {clubMedia} from './club-media.mjs';
import {publicFiles} from '../demo/build.mjs';
import {headers} from '../demo/worker.mjs';

export async function buildPortal(pages=false,media={}){
  const files=await publicFiles(true);
  const poster=(await build({entryPoints:['poster-studio.mjs'],bundle:true,minify:true,write:false,format:'esm',target:'es2022'})).outputFiles[0].text;
  const panel=(await build({entryPoints:['panel.mjs'],bundle:true,minify:true,write:false,format:'esm',target:'es2022'})).outputFiles[0].text;
  const entry="import {portalWorker} from './portal/worker.mjs';export default portalWorker("+JSON.stringify(pages?null:files)+","+JSON.stringify(poster)+","+JSON.stringify(panel)+");";
  const worker=(await build({stdin:{contents:entry,resolveDir:process.cwd()},bundle:true,format:'esm',minify:true,target:'es2022',write:false})).outputFiles[0].contents;
  if(!pages)return worker;
  const archive={...media};
  for(const [path,[,body]] of Object.entries(files))archive[path.slice(1)]=Buffer.from(body,'base64');
  archive['404.html']=strToU8('<!doctype html><meta charset="utf-8"><title>404 · Ointxe</title><a href="/">Ointxe Saskibaloia</a>');
  archive['_headers']=strToU8(['/*',...Object.entries(headers).map(([k,v])=>'  '+k+': '+v),
    '/manifest.webmanifest','  Cache-Control: no-cache',
    '/sw.js','  Cache-Control: no-cache','/club.js','  Cache-Control: no-cache',''].join('\n'));
  archive['_routes.json']=strToU8(JSON.stringify({version:1,include:['/api/*'],exclude:[]}));
  archive['_worker.js']=worker;
  return zipSync(archive,{level:6});
}
if(import.meta.main){
  const pages=process.argv.includes('--pages');
  await mkdir('portal/dist/server',{recursive:true});
  await writeFile('portal/dist/'+(pages?'Ointxe.zip':'server/index.js'),await buildPortal(pages,pages?await clubMedia():{}));
}
