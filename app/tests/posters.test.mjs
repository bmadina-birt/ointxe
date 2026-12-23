import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {unzipSync,strFromU8} from 'fflate';
import {posterGames,posterWeeks,defaultWeek,paginate,posterPlan,partners} from '../posters.mjs';
import {startPosters,posterArchive} from '../poster-studio.mjs';
import {drawPoster} from '../poster-art.mjs';
import data from '../public/temporada.json' with {type:'json'};

const now='2026-12-22',ids=Object.keys(data.teams);
const start=(...args)=>startPosters({route:['carteles',...args],data,ids,now});
test('En vacaciones abre la siguiente agenda o la última jornada con resultados',()=>{
  const weeks=['2026-12-14','2027-01-04','2027-01-11'];
  assert.equal(defaultWeek(weeks,false,now),'2027-01-04');
  assert.equal(defaultWeek(weeks,true,now),'2026-12-14');
  assert.equal(defaultWeek([],true,now),undefined);
  assert.equal(start('agenda','2026-12-21').options.week,'2027-01-04');
  assert.equal(start('resultados').options.week,'2026-12-14');
  const g=start('partido','feb-2524964');
  const plan=posterPlan(data,g.options);
  assert.equal(plan.rows.length,1);
  assert.equal(plan.photo,'shot');
  assert.match(plan.caption,/LARUNBATA, URTARRILAK 9\n18:00 · SMARTLOG OINTXE – BASKET ALMEDA/);
  assert.match(plan.rows[0].round,/13\. jardunaldia/);
  assert.doesNotMatch(plan.caption,/enero|Jornada|Guipúzcoa|http/);
  assert.equal(start('partido','eliminado').missing,true);
});

test('El marcador oficial prevalece sobre el acta. Los pendientes no son ceros',()=>{
  const game=data.games.find(g=>g.id==='gisaski-3294515');
  const games=[{...game,score:[20,0],acta:[34,41],players:['PRIVADO']},
    {...game,id:'otro',score:null,status:'postponed',hour:'11:00'},
    {...game,id:'faltan',score:[null,null],status:'suspended'}];
  const season={...data,games};
  const p=posterPlan(season,{results:true,eu:false});
  assert.equal(p.rows.length,1);
  assert.match(p.caption,/BERGARA .*20–0 .*ARITU OINTXE/);
  assert.doesNotMatch(JSON.stringify(p),/PRIVADO|34–41|acta_url/);
  assert.equal(p.rows[0].when,'Domingo, 13 de diciembre');
  const postponed=posterPlan(season,{match:'otro'});
  assert.match(postponed.caption,/Atzeratuta/);
  assert.doesNotMatch(postponed.caption,/11:00/);
  assert.equal(posterPlan(season,{match:'faltan',results:true}),null);
  assert.equal(posterPlan(season,{match:'faltan',eu:false}).rows[0].time,'Suspendido');
});

test('El filtro de localía usa el equipo elegido y los derbis solo aparecen una vez',()=>{
  const g=data.games.find(g=>g.homeId&&g.awayId);
  assert.equal(posterGames([g],{}).length,1);
  assert.equal(posterGames([g],{team:g.awayId,place:'home'}).length,0);
  assert.equal(posterGames([g],{team:g.awayId,place:'away'}).length,1);
  assert.equal(posterGames([g],{team:g.homeId,place:'home'}).length,1);
  assert.equal(posterPlan(data,{week:'2027-01-04',place:'home',eu:false}).scope,'En casa');
});

test('Todas las semanas caben sin pérdidas ni repeticiones en imágenes de hasta seis partidos',()=>{
  for(let n=0;n<75;n++){
    const rows=data.games.slice(0,n);
    const pages=paginate(rows);
    assert.deepEqual(pages.flat(),rows);
    assert.equal(pages.length,Math.ceil(n/6));
    if(n>6)assert.ok(pages.every(page=>page.length>=3&&page.length<=6));
  }
  for(const results of [false,true])for(const eu of [false,true]) {
    const ids=[];
    for(const week of posterWeeks(data.games,{results})) {
      const p=posterPlan(data,{week,results,eu});
      assert.ok(p.pages.every((page,i)=>page.length<=6&&p.texts[i].length>0));
      ids.push(...p.pages.flat().map(r=>r.id));
      for(const row of p.rows)assert.ok(p.caption.includes(row.line));
      if(results)assert.ok(p.rows.every(r=>r.score));
    }
    assert.deepEqual(ids.sort(),data.games.filter(g=>!results||g.score).map(g=>g.id).sort());
  }
});

test('Los archivos de los carteles son locales, están en la caché y el patrocinio es opcional',async()=>{
  const sw=await readFile('public/sw.js','utf8');
  for(const photo of ['team','timeout','shot','none']){
    const p=posterPlan(data,{week:'2027-01-04',photo,format:'story'});
    assert.deepEqual([p.width,p.height],[1080,1920]);
    for(const [key,path] of Object.entries(p.assets)){
      assert.match(path,/^\/img\//);
      assert.ok((await readFile('public'+path)).byteLength>0);
      assert.ok(sw.includes(partners.includes(key)?"'"+key+"'":path));
    }
  }
  const p=posterPlan(data,{week:'2027-01-04',photo:'none',sponsors:false});
  assert.deepEqual([p.width,p.height],[1080,1350]);
  assert.deepEqual(Object.keys(p.assets),['logo']);
});

function posterContext(){
  return new Proxy({measureText:()=>({actualBoundingBoxAscent:10}),createLinearGradient:()=>({addColorStop(){}})},
    {get:(obj,key)=>obj[key]||(()=>{})});
}

test('Los carteles de partido, agenda y resultados utilizan el turquesa de la web',async()=>{
  const css=await readFile('public/club.css','utf8');
  const accent=css.match(/--turquoise:\s*(#[\da-f]{6})/i)?.[1];
  assert.equal(accent,'#8dc3d9');
  for(const format of ['post','story'])for(const eu of [true,false])for(const results of [true,false]){
    const match=results?'feb-2524961':'feb-2524964';
    const week=results?'2026-12-14':'2027-01-04';
    for(const choice of [{match},{week}]){
      const plan=posterPlan(data,{...choice,format,eu,results,photo:'none',sponsors:false});
      const ctx=posterContext(),highlights=[];
      ctx.fillText=value=>{if(ctx.fillStyle===accent)highlights.push(value);};
      drawPoster(ctx,plan,{logo:{width:200,height:169}});
      if(choice.match){
        const row=plan.rows[0];
        assert.ok(highlights.some(s=>s.includes(row.category.toUpperCase())));
        if(results)assert.ok(highlights.includes(String(row.score[row.isHome?0:1])));
      }else{
        const day=plan.pages[0][0].when.toUpperCase();
        assert.ok(highlights.includes(day)||highlights.includes(plan.span.toUpperCase()));
      }
    }
  }
});

test('El ZIP contiene el carrusel numerado completo y un solo texto UTF-8',async()=>{
  const p=posterPlan(data,{week:'2027-01-04',photo:'none',sponsors:false});
  const ctx=posterContext();
  let i=0;
  const canvas={getContext:()=>ctx,toBlob:cb=>cb(new Blob(['imagen '+(++i)]))};
  const archive=await posterArchive(p,{logo:{width:200,height:169}},canvas);
  const files=unzipSync(new Uint8Array(await archive.arrayBuffer()));
  assert.equal(i,p.pages.length);
  assert.equal(Object.keys(files).length,i+1);
  assert.equal(strFromU8(files[p.png(0)]),'imagen 1');
  assert.equal(strFromU8(files[p.png(i-1)]),'imagen '+i);
  assert.equal(strFromU8(files[p.file+'.txt']),p.caption);
});
