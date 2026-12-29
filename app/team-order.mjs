import {norm,ours} from './domain.mjs';

export const youthLevels=['Júnior','Cadete','Infantil','Mini','Benjamín'];
export const levels=['Sénior',...youthLevels];

export function teamLevel(category){
  const name=norm(category);
  return youthLevels.find(v=>name.includes(norm(v)))||'Sénior';
}

function seniorTier(category){
  if(/\bveteran/.test(category))return 99;
  if(/\b(liga femenina 2|lf2)\b/.test(category))return 0;
  if(/\btercera feb\b/.test(category))return 0.5;
  const division=/\b(primera|1)\b/.test(category)?1:/\b(segunda|2)\b/.test(category)?2:
    /\b(tercera|3)\b/.test(category)?3:4;
  return (/\b(vasc[ao]|euskal)\b/.test(category)?0:10)+division;
}

function youthTier(category){
  if(/\b(liga vasca|euskal liga)\b/.test(category))return 0;
  if(/\boro\b/.test(category))return 1;
  if(/\bplata\b/.test(category))return 2;
  if(/\brendimiento\b/.test(category))return 3;
  if(/\bliga\b/.test(category))return 4;
  return 5;
}

// Usar la categoría federativa sin traducir. Nombre y grupo solo desempatan
// cuando coinciden la edad, el nivel deportivo y el género.
export function orderedTeams(teams){
  const names=new Intl.Collator('es',{numeric:true,sensitivity:'base'});
  const rows=Object.entries(teams).map(([id,team])=>{
    const category=norm(team.category);
    const age=levels.indexOf(teamLevel(category));
    const tier=age===0?seniorTier(category):youthTier(category);
    const txiki=/\btxiki\b/.test(category)?1:0;
    const gender=/\bfem/.test(category)?0:/\bmas/.test(category)?1:2;
    const group=Number(category.match(/\bg(\d+)\b/)?.[1]||0);
    return {id,age,txiki,tier,gender,group,name:team.name};
  });
  rows.sort((a,b)=>a.age-b.age||a.txiki-b.txiki||a.tier-b.tier||a.gender-b.gender||
    a.group-b.group||names.compare(a.name,b.name)||names.compare(a.id,b.id));
  return rows.map(t=>t.id);
}

// Las horas sin confirmar quedan al final del día.
const timestamp=g=>g.day+(g.hour||'99');
export const byTime=(a,b)=>timestamp(a).localeCompare(timestamp(b));

// En un calendario solo se usa el orden de los equipos a igualdad de fecha y hora.
export function orderedGames(games,ids){
  const rank=new Map(ids.map((id,i)=>[id,i]));
  const pos=g=>rank.get(ours(g))??ids.length;
  return [...games].sort((a,b)=>byTime(a,b)||pos(a)-pos(b));
}
