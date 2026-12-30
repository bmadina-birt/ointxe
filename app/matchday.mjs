import {activeEntry} from './competition.mjs';
import {add,involves,monday,norm,ours,title} from './domain.mjs';

export const interrupted=g=>!!g.archived||['postponed','suspended','cancelled'].includes(g.status);
export const confirmed=g=>!interrupted(g)&&g.status!=='pending'&&!!g.hour&&!!g.venue?.trim();
export const coming=(g,today)=>!g.score&&!interrupted(g)&&g.day>=today;

// Los encuentros escolares sin tanteo siguen formando parte de la jornada.
export function matchday(list){
  const games=[],pending=[],off=[];
  for(const g of list){
    if(interrupted(g))off.push(g);
    else if(g.score||confirmed(g))games.push(g);
    else pending.push(g);
  }
  const home=games.filter(g=>g.homeId).length;
  return {games,home,away:games.length-home,pending,off};
}

// Se agrupa el edificio. Cada tarjeta conserva la pista concreta de la fuente.
export function arena(g){
  const text=norm(g.venue+' '+g.town);
  if(/\bibarra\b/.test(text)&&/\baretxabaleta\b/.test(text))return 'Ibarra · Aretxabaleta';
  if(/\bmusakola\b/.test(text)&&/\barrasate\b/.test(text))return 'Musakola · Arrasate';
  return '';
}
export function byArena(list,name){
  const groups=new Map();
  for(const game of list){
    const label=arena(game)||name(game),key=norm(label);
    if(!groups.has(key))groups.set(key,{label,games:[]});
    groups.get(key).games.push(game);
  }
  return [...groups.values()].sort((a,b)=>a.label.localeCompare(b.label,'eu'));
}

// Se recibe la lista ya ordenada por hora y, en los empates, por categoría.
export function personalSchedule(data,ids,today){
  const followed=new Set(ids);
  const scope=data.games.filter(g=>followed.has(g.homeId)||followed.has(g.awayId));
  const future=scope.filter(g=>!g.score&&g.day>=today);
  const {games,pending,off}=matchday(future);
  const week=games.length?monday(games[0].day):'';
  const end=week&&add(week,6);
  const teams=ids.map(id=>{
    const mine=scope.filter(g=>involves(g,id));
    const last=mine.findLast(g=>g.score&&g.day<=today&&!interrupted(g));
    const next=games.find(g=>involves(g,id));
    const phase=activeEntry(data,id,today)?.stage||next?.stage||last?.stage;
    const table=data.stages[phase]?.table||[];
    const row=table.find(r=>r.club===id);
    return {id,last,next,phase,row:row?.played>0?row:null};
  });
  const results=[...new Set(teams.map(t=>t.last).filter(Boolean))].sort((a,b)=>b.day.localeCompare(a.day));
  return {teams,week,first:games.filter(g=>g.day<=end),later:games.filter(g=>g.day>end),games,pending,off,results,future};
}

// Una única copia por navegador. El estado guarda solo campos de la agenda colectiva.
const slot=({day,hour,venue,town,status})=>({day,hour,venue,town,status});
function same(a,b){
  return a.day===b.day&&a.hour===b.hour&&norm(a.venue)===norm(b.venue)&&norm(a.town)===norm(b.town)&&a.status===b.status;
}
export function trackSchedule(previous,data,today){
  const prior=previous?.season===data.season&&previous.slots?previous:null;
  if(prior&&Date.parse(prior.updated)>Date.parse(data.updated))return prior;
  const slots=Object.create(null),changes=Object.create(null);
  const stages=Object.create(null),announced=new Set();
  for(const g of data.games){
    if(!g.stage||interrupted(g))continue;
    for(const id of [g.homeId,g.awayId].filter(Boolean)){
      const keys=stages[id]??=[];
      if(!keys.includes(g.stage))keys.push(g.stage);
    }
  }
  for(const game of [...data.games].sort((a,b)=>a.day.localeCompare(b.day))){
    if(game.score||game.day<today)continue;
    const id=game.id,current=slots[id]=slot(game);
    if(!prior)continue;
    const old=prior.slots[id],change=prior.changes?.[id];
    if(!old&&interrupted(game))continue;
    const added=[game.homeId,game.awayId].filter(id=>id&&prior.stages?.[id]?.length&&!prior.stages[id].includes(game.stage));
    if(added.length&&!interrupted(game)&&game.stage&&!/amistoso|lagunarteko/i.test(data.stages?.[game.stage]?.name||'')){
      const first=added.some(id=>!announced.has(id+'/'+game.stage));
      added.forEach(id=>announced.add(id+'/'+game.stage));
      if(first)changes[id]={before:null,at:today,phase:game.stage};
      if(first||!old)continue;
    }
    if(!old||!same(old,current)){
      changes[id]={before:old||null,at:today};
    }else if(change){
      changes[id]=change;
    }
  }
  return {season:data.season,updated:data.updated,slots,stages,changes};
}

export function summaryText(list,{t,full,placeName,status,cat,range}){
  let day='',lines=['Ointxe · '+range];
  for(const g of list){
    if(g.day!==day){
      day=g.day;
      lines.push('',full(day));
    }
    const detail=g.score?g.score.join(' – '):!interrupted(g)&&!confirmed(g)?
      t('Por confirmar','Zehazteke')+(g.hour&&g.status!=='pending'?' · '+g.hour:''):status(g);
    lines.push(detail+' · '+(g.friendly?t('Amistoso','Lagunartekoa')+' · ':'')+cat(ours(g)),title(g.home)+' – '+title(g.away));
    if(!interrupted(g)&&g.venue)lines.push(placeName(g));
  }
  return lines.join('\n');
}
