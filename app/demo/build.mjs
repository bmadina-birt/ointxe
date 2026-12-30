import {currentSeason} from '../seasons.mjs';
import {build} from 'esbuild';
import {createHash} from 'node:crypto';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {extname} from 'node:path';
import {publicCalendar} from './worker.mjs';

// Las mismas imágenes del club en las dos versiones. No se incluyen las subidas del editor.
const images=[
  'ointxe-app-192.png','ointxe-app-512.png','ointxe-maskable-192.png','ointxe-maskable-512.png','ointxe-touch.png',
  'escudo.png','ointxe.png','icon-192.png','icon-512.png','lucentum.webp','agenda-smartlog-2627.webp',
  'taldea.webp','teknika.webp','headers/resultados.webp','headers/estadisticas.webp',
  'headers/equipos.webp','headers/clasificaciones.webp','home/campus.webp','home/eskola.webp','home/harrobia.webp',
  'home/smartlog.webp','home/ondoan.webp','home/lf2.webp','home/almeda.webp','home/ointxapeldunak.webp',
  ...['mu','smartlog','ausolan','arrasate','lana','laboral'].map(key=>'partners/'+key+'.png')
];
const fonts=['inter.woff2','barlow.woff2','Inter-OFL.txt','Barlow-OFL.txt','Lucide.txt','fflate.txt'];
const types={
  '.js':'text/javascript; charset=utf-8','.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8',
  '.json':'application/json','.webmanifest':'application/manifest+json','.txt':'text/plain; charset=utf-8',
  '.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.woff2':'font/woff2'
};
async function bundle(entry,define){
  const result=await build({entryPoints:[entry],define,minify:true,bundle:true,target:'es2022',format:'esm',write:false});
  return result.outputFiles[0].text;
}

export async function publicFiles(portal=false){
  const files={};
  function add(name,body){
    const type=types[extname(name)];
    if(!type)throw Error('Tipo de archivo no previsto');
    files['/'+name]=[type,Buffer.from(body).toString('base64')];
  }
  for(const name of ['home.css',...images.map(x=>'img/'+x),...fonts.map(x=>'fonts/'+x)]){
    add(name,await readFile('public/'+name));
  }
  const calendar=JSON.parse(await readFile('public/temporada.json','utf8'));
  if(!publicCalendar(calendar)||calendar.season!==currentSeason)throw Error('Revisar el contrato público de la agenda');
  add('temporada.json',JSON.stringify(calendar));
  const html=await readFile('public/index.html','utf8');
  if(portal)add('desk.css',await readFile('public/desk.css'));
  add('index.html',portal?html:html.replace('<link rel="stylesheet" href="/desk.css">','')
    .replace('<title>','<title>Demo · '));
  const manifest=JSON.parse(await readFile('public/manifest.webmanifest','utf8'));
  add('manifest.webmanifest',JSON.stringify(portal?manifest:{...manifest,name:manifest.name+' · Demo',short_name:'Ointxe Demo'}));
  add('robots.txt',await readFile('public/robots.txt'));
  const css=await readFile('public/club.css','utf8');
  add('club.css',portal?css:css+'\n'+await readFile('demo/demo.css','utf8'));
  add('club.js',await bundle('club.mjs',{__OINTXE_DEMO__:String(!portal),__OINTXE_PORTAL__:String(portal)}));
  const shell=Object.keys(files).filter(p=>!p.endsWith('.txt')).map(p=>p==='/index.html'?'/':p);
  const version=(portal?'ointxe-club-':'ointxe-demo-')+createHash('sha256').update(JSON.stringify(files)).digest('hex').slice(0,12);
  add('sw.js',await bundle('public/sw.js',{__OINTXE_CACHE__:JSON.stringify(version),__OINTXE_ASSETS__:JSON.stringify(shell)}));
  return files;
}

export async function buildWorker(files){
  // Un solo módulo ESM, sin secretos, bindings ni dependencias de ejecución.
  const worker=await build({
    stdin:{contents:"import {demoWorker} from './demo/worker.mjs';export default demoWorker("+JSON.stringify(files)+");",resolveDir:process.cwd()},
    bundle:true,minify:true,target:'es2022',format:'esm',write:false
  });
  return worker.outputFiles[0].contents;
}
export async function buildDemo(){
  return buildWorker(await publicFiles());
}
if(import.meta.main){
  const content=await buildDemo();
  await mkdir('demo/dist/server',{recursive:true});
  await writeFile('demo/dist/server/index.js',content);
  console.log('Demo · '+content.byteLength+' bytes');
}
