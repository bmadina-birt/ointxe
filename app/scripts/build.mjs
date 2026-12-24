import {build} from 'esbuild';
import {readFile,mkdir,cp,readdir,rm} from 'node:fs/promises';
import {extname} from 'node:path';
import {existsSync} from 'node:fs';
await rm('dist',{recursive:true,force:true});
await mkdir('dist/server',{recursive:true});
await cp('public','dist/client',{recursive:true});
await build({entryPoints:['club.mjs'],define:{__OINTXE_DEMO__:'false',__OINTXE_PORTAL__:'false'},bundle:true,minify:true,format:'esm',target:'es2022',outfile:'dist/client/club.js'});
const types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.webmanifest':'application/manifest+json','.json':'application/json','.webp':'image/webp','.png':'image/png','.woff2':'font/woff2','.txt':'text/plain'};
const poster=(await build({entryPoints:['poster-studio.mjs'],bundle:true,minify:true,write:false,format:'esm',target:'es2022'})).outputFiles[0].text;
const files={};
for(const name of (await readdir('dist/client',{recursive:true,withFileTypes:true})).filter(f=>f.isFile())) {
  const path=name.parentPath+'/'+name.name;
  const type=types[extname(name.name)];
  if(!type) throw new Error('Tipo de archivo no previsto '+path);
  files[path.replace(/^dist\/client/,'')]=[type,(await readFile(path)).toString('base64')];
}
await build({
  stdin:{contents:"import {handler} from './server.mjs';export default handler("+JSON.stringify(files)+","+JSON.stringify(poster)+");",resolveDir:process.cwd()},
  bundle:true,format:'esm',target:'es2022',outfile:'dist/server/index.js'
});
if(existsSync('.openai/hosting.json')){
  await mkdir('dist/.openai',{recursive:true});
  await cp('.openai/hosting.json','dist/.openai/hosting.json');
}
