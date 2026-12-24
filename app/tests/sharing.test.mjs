import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {clubOrigin} from '../bridge.mjs';

const publicSite='https://ointxe-demo.bmadina.chatgpt.site/';
const script=await readFile('dist/client/club.js','utf8');
const data=JSON.parse(await readFile('dist/client/temporada.json','utf8'));

async function open(hash,eu=false){
  const events={},nodes=new Map(),copied=[],shared=[],fallback=[],downloads=[];
  const fake=()=>({addEventListener(){},showModal(){this.open=true;},close(){this.open=false;},
    classList:{add(){},remove(){}},querySelector:()=>null,querySelectorAll:()=>[]});
  const node=key=>{if(!nodes.has(key))nodes.set(key,fake());return nodes.get(key);};
  const ctx={
    document:{querySelector:node,documentElement:{},createElement:()=>({click(){}}),addEventListener(k,fn){events[k]=fn;}},
    window:{...fake(),prompt:(message,url)=>fallback.push(url)},
    location:{hash,href:clubOrigin+'/?private=1'+hash,origin:clubOrigin,protocol:'https:'},
    navigator:{share:async v=>shared.push(v.url),clipboard:{writeText:async url=>copied.push(url)}},
    localStorage:{getItem:k=>k==='oi-eu'?String(eu):null,setItem(){}},
    fetch:async path=>Response.json(path==='/api/perfil'?{editor:false,publisher:false}:data),
    URL:{createObjectURL:blob=>{downloads.push(blob);return 'blob:test';},revokeObjectURL(){}},
    Response,Blob,TextEncoder,AbortController,setTimeout:(...args)=>setTimeout(...args).unref(),clearTimeout,console
  };
  runInNewContext(script,ctx,{filename:'privada.js'});
  await new Promise(resolve=>setImmediate(resolve));
  const click=a=>events.click({target:{closest:s=>s==='[data-a]'?{dataset:{a}}:null}});
  return {node,click,copied,shared,downloads,fallback,navigator:ctx.navigator};
}

test('El pie del sitio privado abre y copia solo la portada pública, también sin permiso de portapapeles',async()=>{
  for(const eu of [false,true]){
    const v=await open('#estadisticas/actas/jma-ointxe-oro-2026',eu);
    const head=v.node('#foot').innerHTML;
    assert.doesNotMatch(v.node('#head').innerHTML,/demoLink|privateBar|copyPublic/);
    assert.ok(head.includes(eu?'Kopiatu esteka publikoa':'Copiar enlace público'));
    assert.ok(head.includes('href="'+publicSite+'"'));
    await v.click('copyPublic');
    assert.deepEqual(v.copied,[publicSite]);
    assert.deepEqual(v.shared,[]);
    v.navigator.clipboard=null;
    await v.click('copyPublic');
    assert.deepEqual(v.fallback,[publicSite]);
  }
});

test('Los filtros de la semana sobreviven al compartir desde el sitio privado',async()=>{
  const hash='#agenda/2027-01-04/smartlog-lf2-2026/home/2027-01-09';
  const v=await open(hash);
  await v.click('share');
  assert.deepEqual(v.shared,[publicSite+hash]);
});

test('Compartir y exportar un partido descartan el origen privado y sus parámetros',async()=>{
  const game=data.games.find(g=>g.hour&&g.status==='scheduled')||data.games.find(g=>g.hour&&g.score);
  const hash='#partido/'+game.id;
  const v=await open(hash);
  assert.ok(v.node('#detail').open);
  await v.click('share');
  assert.deepEqual(v.shared,[publicSite+hash]);
  v.navigator.share=null;
  await v.click('share');
  assert.deepEqual(v.copied,[publicSite+hash]);
  await v.click('matchIcs');
  const ics=(await v.downloads[0].text()).replaceAll('\r\n ','');
  assert.ok(ics.includes('URL:'+publicSite+hash+'\r\n'));
  assert.ok(!ics.includes(clubOrigin)&&!ics.includes('private=1'));
});
