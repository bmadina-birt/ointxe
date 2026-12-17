import {build} from 'esbuild';
import {readFile,mkdir,writeFile,cp,readdir,rm} from 'node:fs/promises';
import {extname} from 'node:path';
import {existsSync} from 'node:fs';
await rm('dist',{recursive:true,force:true});
await mkdir('dist/server',{recursive:true});
await cp('public','dist/client',{recursive:true});
await build({entryPoints:['club.mjs'],bundle:true,minify:true,format:'esm',target:'es2022',outfile:'dist/client/club.js'});
const types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.webmanifest':'application/manifest+json','.json':'application/json','.webp':'image/webp','.png':'image/png','.woff2':'font/woff2','.txt':'text/plain'};
const files={};
for(const name of (await readdir('dist/client',{recursive:true,withFileTypes:true})).filter(f=>f.isFile())) {
  const path=name.parentPath+'/'+name.name;
  const type=types[extname(name.name)];
  if(!type) throw new Error('Tipo de archivo no previsto '+path);
  files[path.replace(/^dist\/client/,'')]=[type,(await readFile(path)).toString('base64')];
}
const source=await readFile('server.mjs','utf8');
await writeFile('dist/server/index.js',source+'\nexport default handler('+JSON.stringify(files)+');\n');
if(existsSync('.openai/hosting.json')){
  await mkdir('dist/.openai',{recursive:true});
  await cp('.openai/hosting.json','dist/.openai/hosting.json');
}
