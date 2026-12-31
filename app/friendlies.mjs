import {add,involves,monday,norm} from './domain.mjs';

// Contrato cerrado también para copias de contingencia. El enlace se construye aquí.
const text=(v,max)=>typeof v==='string'&&v.length<=max&&!/[<>\u0000-\u001f]/.test(v);
const validScore=v=>Array.isArray(v)&&v.length===2&&v.every(n=>Number.isInteger(n)&&n>=0&&n<=999)&&v.some(n=>n>0);
export function publicFriendly(g){
  return !!g&&typeof g==='object'&&Object.keys(g).length===(Object.hasOwn(g,'score')?13:12)&&
    (!Object.hasOwn(g,'score')||!g.cancelled&&validScore(g.score))&&
    typeof g.key==='string'&&/^\d{1,14}$/.test(g.key)&&typeof g.category==='string'&&/^\d{1,8}$/.test(g.category)&&
    typeof g.team==='string'&&/^[a-z0-9-]{1,70}$/.test(g.team)&&
    typeof g.atHome==='boolean'&&typeof g.inferred==='boolean'&&typeof g.cancelled==='boolean'&&
    text(g.opponent,160)&&!!g.opponent.trim()&&text(g.label,160)&&!!g.label.trim()&&
    text(g.venue,180)&&text(g.town,120)&&typeof g.day==='string'&&/^\d{4}-\d\d-\d\d$/.test(g.day)&&
    Number.isFinite(Date.parse(g.day))&&typeof g.hour==='string'&&/^(?:([01]\d|2[0-3]):[0-5]\d)?$/.test(g.hour);
}

// Solo para agenda, fichas y calendarios. El modelo de competición queda intacto.
export function agendaGames(data){
  if(!data.friendlies?.length)return data.games;
  const games=[...data.games];
  for(const f of data.friendlies){
    if(!publicFriendly(f)||!Object.hasOwn(data.teams,f.team))continue;
    const id='friendly-'+f.key,opponent=norm(f.opponent),name=data.teams[f.team].name;
    if(games.some(g=>g.id===id||g.day===f.day&&involves(g,f.team)&&
      norm(g.homeId===f.team?g.away:g.home)===opponent))continue;
    const week=add(monday(f.day),6);
    const source='https://www.gisaski.eus/es/competicion/jornada-actual/?referencia=618&jornada='+week+'&categoria='+f.category;
    games.push({
      id,source,friendly:true,inferred:f.inferred,label:f.label,stage:'',round:'Amistoso',
      day:f.day,hour:f.hour,venue:f.venue,town:f.town,score:f.score??null,
      status:f.score?'final':f.cancelled?'cancelled':f.hour?'scheduled':'pending',
      home:f.atHome?name:f.opponent,away:f.atHome?f.opponent:name,
      homeId:f.atHome?f.team:'',awayId:f.atHome?'':f.team
    });
  }
  return games;
}

export function newerAgenda(next,current){
  const delta=Date.parse(next.updated)-Date.parse(current.updated);
  return delta>0||delta===0&&Array.isArray(next.friendlies)&&
    JSON.stringify(next.friendlies)!==JSON.stringify(current.friendlies);
}
