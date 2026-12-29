import {readFile} from 'node:fs/promises';
import {crestIndex} from '../crests.mjs';

const files=process.argv.slice(2);
if(!files.length)files.push(new URL('../public/temporada.json',import.meta.url));
for(const file of files){
  const calendar=JSON.parse(await readFile(file,'utf8'));
  const crest=crestIndex(calendar.stages),gaps=new Map();
  let total=0,withCrest=0;
  for(const g of calendar.games){
    if(g.homeId&&g.awayId)continue;
    const name=g.homeId?g.away:g.home;
    total++;
    if(crest(name,g.stage))withCrest++;
    else gaps.set(name,(gaps.get(name)||0)+1);
  }
  console.log(calendar.season,withCrest+'/'+total,'partidos con escudo de rival');
  for(const [name,count] of gaps)console.log('  ',count,name);
}
