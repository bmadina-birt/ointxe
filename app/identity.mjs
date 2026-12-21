import {norm} from './domain.mjs';

// Una variante pertenece a una única plantilla. Los nombres originales viven en las actas.
export const countsForStats=r=>r.verified||!['fvb','hand'].includes(r.origin);
export function directory(reports) {
  const people=new Map();
  for(const sheet of reports) {
    if(!countsForStats(sheet))continue;
    for(const {name,number} of sheet.players){
      const key=norm(name);
      if(!key||/^#\d+$/.test(name))continue;
      if(!people.has(key))people.set(key,{key,name,games:new Set(),shirts:new Set()});
      const p=people.get(key);
      p.games.add(sheet.id);
      p.shirts.add(number);
    }
  }
  return people;
}
const conflict=(a,b)=>[...a.games].some(id=>b.games.has(id));

function group(ids,people) {
  const games=new Set(),shirts=new Set();
  for(const id of ids){
    const row=people.get(id);
    if(!row||conflict(row,{games}))return null;
    row.games.forEach(g=>games.add(g));
    row.shirts.forEach(n=>shirts.add(n));
  }
  return {...people.get(ids[0]),games,shirts};
}

// La revisión afecta a todas las apariciones de una grafía, incluso si se filtra la tabla.
// Si dos variantes aparecen juntas en una jornada posterior se suspende el grupo entero.
export function mapping(reports,links=[]){
  const people=directory(reports),aliases=new Map(),groups=new Map(),paused=new Set(),roots=new Map(people);
  for(const [from,to] of links){
    if(!groups.has(to))groups.set(to,[to]);
    groups.get(to).push(from);
  }
  for(const [key,ids] of groups){
    const combined=group(ids,people);
    if(!combined){
      ids.forEach(id=>{paused.add(id);roots.delete(id);});
      continue;
    }
    for(const id of ids.slice(1)){
      roots.delete(id);
      aliases.set(id,combined.name);
    }
    roots.set(key,combined);
  }
  return {people,aliases,roots,paused};
}
export function consolidate(reports,state){
  if(!state.aliases.size)return reports;
  return reports.map(r=>({...r,players:r.players.map(p=>{
    const name=state.aliases.get(norm(p.name));
    return name?{...p,name}:p;
  })}));
}

export function changeLinks(reports,links,from,to){
  if(typeof from!=='string'||!from||from===to||to!==null&&typeof to!=='string')throw Error('Revisa los nombres');
  if(to===null){
    const kept=links.filter(pair=>pair[0]!==from);
    if(kept.length===links.length)throw Error('Revisa los nombres');
    return kept;
  }
  const {roots}=mapping(reports,links);
  const a=roots.get(from),b=roots.get(to);
  if(!a||!b||links.length>=120)throw Error('Revisa los nombres');
  if(conflict(a,b))throw Error('Coinciden en un acta');
  return [...links.map(([k,v])=>[k,v===from?to:v]),[from,to]];
}

function distance(a,b){
  const line=Array.from({length:b.length+1},(_,i)=>i);
  for(let i=0;i<a.length;i++){
    let diagonal=i;
    line[0]=i+1;
    for(let j=0;j<b.length;j++){
      const before=line[j+1];
      line[j+1]=Math.min(line[j]+1,before+1,diagonal+Number(a[i]!==b[j]));
      diagonal=before;
    }
  }
  return line[b.length];
}
// Nunca proponer por coincidencia de dorsal. Ni las sugerencias ni el descarte alteran el acta.
function related(a,b){
  if(conflict(a,b)||[a,b].some(p=>p.name.includes(' · #')||p.key.length<6))return false;
  const [short,long]=a.key.length<b.key.length?[a.key,b.key]:[b.key,a.key];
  const tokens=short.split(' '),other=long.split(' ');
  if(tokens.length<2||other.length<2)return false;
  if(tokens.slice().sort().join(' ')===other.slice().sort().join(' '))return true;
  if(long.length-short.length<=2 && distance(short,long)<= (short.length>=14?2:1))return true;
  const shared=tokens.filter(w=>w.length>=3&&other.includes(w));
  return shared.length>=1&&tokens.every(w=>other.includes(w)||w.length===1&&other.some(z=>z.startsWith(w)))&&
    (shared.length>=2||tokens.some(w=>w.length===1));
}
export function proposals(state){
  const all=[...state.roots.values()].sort((a,b)=>b.games.size-a.games.size||a.name.localeCompare(b.name));
  return all.flatMap((target,i)=>all.slice(i+1).filter(p=>related(p,target)).map(p=>[p,target]));
}
