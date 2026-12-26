import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import assert from 'node:assert/strict';
import test from 'node:test';
test('Panel privado en euskera, cambio entre los JMA, ficha y transcripción',async()=>{
const data=JSON.parse(await readFile('dist/client/temporada.json','utf8'));
const rows=data.games.filter(g=>g.score&&data.teams[g.homeId||g.awayId].pilot).map(g=>({id:g.id,revision:1,players:[{name:'Probako jokalaria',number:'9',played:true,points:g.score[g.homeId?0:1]}],verified:false,periods:[]}));
const fake=()=>({addEventListener(){},showModal(){this.open=true},close(){this.open=false},replaceChildren(){},querySelector:()=>null,querySelectorAll:()=>[]});
const nodes=new Map();
const querySelector=key=>{if(!nodes.has(key))nodes.set(key,fake());return nodes.get(key);};
const events={};
const doc={querySelector,documentElement:{},addEventListener:(name,fn)=>{events[name]=fn}};
const storage={getItem:k=>k==='oi-eu'?'true':null,setItem(){}};
const mockFetch=async url=>{
  if(url==='/api/perfil')return Response.json({editor:true});
  if(url.startsWith('/api/actas?team=')){
    const team=url.split('=')[1];
    const games=data.games.filter(g=>g.score&&[g.homeId,g.awayId].includes(team));
    const reports=data.teams[team].pilot?rows:games.slice(0,1).map(g=>({id:g.id,revision:1,players:[{name:'Beste jokalaria',number:'1',played:true,points:7}],verified:true,periods:[]}));
    if(team==='gisaski-29-618-747'){
      const second=games[1],goal=second.score[second.homeId===team?0:1];
      reports.push({id:second.id,team,revision:1,players:[{name:'#8',number:'8',played:true,started:null,points:goal,free_throws:goal,twos:0,threes:0,fouls:null}],verified:false,origin:'hand'});
    }
    if(team==='smartlog-lf2-2026'){
      reports[0].id=games.find(g=>g.stage==='2026-feb-lf2-b').id;
      reports[0].origin='feb';
      reports[0].source='https://baloncestoenvivo.feb.es/partido/'+reports[0].id.slice(4);
      Object.assign(reports[0].players[0],{free_throws:1,twos:3,threes:0,
        box:{seconds:752,ftAttempts:4,twoAttempts:4,threeAttempts:0,rebounds:2,assists:1,plusMinus:-2,rating:8}});
    }
    if(team==='gisaski-29-620-31'){
      const score=games[0].score[games[0].homeId===team?0:1];
      Object.assign(reports[0].players[0],{points:score,started:null,free_throws:null,twos:null,threes:null,fouls:null});
      Object.assign(reports[0],{origin:'fvb',verified:false,
        source:'https://basketbasko.com/es/match/?matchcalluuid=aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee'});
    }
    const stages=[{team,label:'JMA Ointxe',category:'Cadete',season:'2026/27',games:14,points:775,total:14,included:14,partial:0,high:80,day:'2026-10-12',opponent:'A'},
      {team:'equipo-anterior',label:'Ointxe',category:'Cadete',season:'2025/26',games:19,points:126,total:31,included:29,partial:8,
       cup:{games:3,points:10,total:5,included:4,partial:1}}];
    const careers=data.teams[team].pilot?[{names:['probako jokalaria'],name:'Probako jokalaria',stages}]:[];
    return Response.json({team,reports,careers,totals:rows.concat(reports).map(({id})=>({id})),checks:[{id:games.at(-1).id,status:'photo',source:'https://www.afedegi.com/baloncesto/uploads/actas/baloncesto/test.jpg'}]});
  }
  if(['/temporada.json','/api/agenda'].includes(url))return Response.json(data);
  throw Error('URL inesperada');
};
const browser={history:{replaceState(a,b,value){browser.location.hash=value}},document:doc,window:fake(),location:{hash:'#estadisticas/actas',protocol:'http:'},navigator:{},localStorage:storage,fetch:mockFetch,Response,TextEncoder,AbortController,setTimeout,clearTimeout,console};
const click=(a,id)=>events.click({target:{closest:s=>s==='[data-a]'?{dataset:{a,id}}:null}});
runInNewContext(await readFile('dist/client/club.js','utf8'),browser,{filename:'club.js'});
await new Promise(resolve=>setTimeout(resolve,80));
let html=querySelector('#main').innerHTML;
assert.ok(html.includes('14 / 14 partida')&&html.includes('Jokalarien puntuak')&&html.includes('Probako jokalaria'));
assert.equal((html.match(/class="reportRow"/g)||[]).length,14);
await click('player','probako jokalaria');
const detail=querySelector('#detail');
assert.ok(detail.open&&detail.innerHTML.includes('775 PTU'));
assert.match(detail.innerHTML,/6,6 PTU\/J/);
assert.match(detail.innerHTML,/Aktak 29\/31 · 8 partzial/);
assert.match(detail.innerHTML,/Liga eta kopa/);
assert.match(detail.innerHTML,/27,3 PTU\/J/);
assert.match(detail.innerHTML,/Bilakaera/);
assert.equal((detail.innerHTML.match(/class="statBar"/g)||[]).length,14);
await click('edit',rows[0].id);
assert.ok(detail.innerHTML.includes('Akta ·')&&detail.innerHTML.includes('Gorde'));
detail.close();
events.change({target:{id:'sheetTeam',value:'gisaski-29-618-747'}});
await new Promise(resolve=>setTimeout(resolve,80));
html=querySelector('#main').innerHTML;
assert.ok(html.includes('Beste jokalaria')&&!html.includes('Probako jokalaria'));
assert.ok(html.includes('Argazkia irakurri gabe'));
assert.ok(html.includes('Puntuak dortsalaren arabera')&&html.includes('Papera · Dortsalekin'));
assert.ok(!html.includes('data-a="player" data-id="8"'));
await click('sheetFilter','hand');
assert.equal((querySelector('#main').innerHTML.match(/class="reportRow"/g)||[]).length,1);
await click('sheetFilter','photo');
assert.equal((querySelector('#main').innerHTML.match(/class="reportRow"/g)||[]).length,1);
await click('player','beste jokalaria');
assert.ok(detail.innerHTML.includes('7 PTU')&&!detail.innerHTML.includes('775 PTU'));
await click('edit',data.games.filter(g=>g.score&&[g.homeId,g.awayId].includes('gisaski-29-618-747')).at(-1).id);
assert.ok(detail.innerHTML.includes('Tanteoa dortsalaren arabera')&&detail.innerHTML.includes('Taulara eraman'));
assert.ok(detail.innerHTML.includes('Aukeratu taldeko beste aktetatik')&&detail.innerHTML.includes('data-a="usePlayer"'));
detail.close();
events.change({target:{id:'sheetTeam',value:'smartlog-lf2-2026'}});
await new Promise(resolve=>setTimeout(resolve,80));
await click('box','feb');
html=querySelector('#main').innerHTML;
assert.ok(html.includes('FEB estatistikak')&&html.includes('12:32')&&html.includes('25,0 %'));
assert.ok(html.includes('1 / 12 partida'));
assert.ok(html.includes('Jaurtiketak')&&html.includes('Defentsako erreboteak'));
querySelector('.sheetRoster .scroll').scrollLeft=220;
await click('sort','plusMinus');
assert.equal(querySelector('.sheetRoster .scroll').scrollLeft,220);
await click('player','beste jokalaria');
assert.ok(detail.innerHTML.includes('FEB estatistikak')&&detail.innerHTML.includes('1 / 4'));
await click('edit',data.games.find(g=>g.score&&g.stage==='2026-feb-lf2-b').id);
assert.ok(detail.innerHTML.includes('FEB fitxa'));
detail.close();
events.change({target:{id:'sheetTeam',value:'gisaski-29-620-31'}});
await new Promise(resolve=>setTimeout(resolve,80));
html=querySelector('#main').innerHTML;
assert.ok(html.includes('Basketbasko · Barne')&&html.includes('Beste jokalaria')&&!html.includes('FEB estatistikak'));
await click('sheetFilter','fvb');
assert.equal((querySelector('#main').innerHTML.match(/class="reportRow"/g)||[]).length,1);
await click('edit',data.games.find(g=>g.score&&[g.homeId,g.awayId].includes('gisaski-29-620-31')).id);
assert.ok(detail.innerHTML.includes('Estatistiketan sartuta')&&detail.innerHTML.includes('Partida Basketbaskon'));
detail.close();
await click('lang');
assert.ok(querySelector('#main').innerHTML.includes('Basketbasko · Incluida'));
});
