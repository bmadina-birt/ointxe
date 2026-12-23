export const leagueTeam='smartlog-lf2-2026';
export const leagueGame=g=>g.stage==='2026-feb-lf2-b'&&/^feb-\d+$/.test(g.id)&&
  (g.homeId===leagueTeam&&!g.awayId||g.awayId===leagueTeam&&!g.homeId)&&
  Array.isArray(g.score)&&g.score.length===2&&g.score.every(Number.isSafeInteger);

// Se valida también al cruzar el Worker público. Un campo nuevo o una ficha
// de cualquier otra competición queda fuera de esta respuesta.
const exact=(obj,keys)=>obj&&typeof obj==='object'&&!Array.isArray(obj)&&
  Object.keys(obj).length===keys.length&&keys.every(k=>Object.hasOwn(obj,k));
const stats=['points','free_throws','twos','threes','fouls'];
const fields=['number','name','played','started',...stats,'box'];
const box=['seconds','ftAttempts','twoAttempts','threeAttempts','offensive','defensive','rebounds',
  'assists','steals','turnovers','blocks','against','received','rating','plusMinus'];
const player=p=>exact(p,fields)&&typeof p.number==='string'&&/^\d{1,3}$/.test(p.number)&&
  typeof p.name==='string'&&p.name.length>0&&p.name.length<=100&&!/[<>@/]/.test(p.name)&&
  p.played===true&&[true,false,null].includes(p.started)&&
  stats.every(k=>Number.isSafeInteger(p[k])&&p[k]>=0&&p[k]<=200)&&
  p.points===p.free_throws+2*p.twos+3*p.threes&&exact(p.box,box)&&
  box.every(k=>Number.isSafeInteger(p.box[k])||k==='plusMinus'&&p.box[k]===null);
export function publicLeague(feed){
  return exact(feed,['team','season','games'])&&feed.team===leagueTeam&&feed.season==='2026/27'&&
    Array.isArray(feed.games)&&feed.games.every(g=>exact(g,['id','players'])&&
      typeof g.id==='string'&&/^feb-\d+$/.test(g.id)&&Array.isArray(g.players)&&
      g.players.length>0&&g.players.length<=18&&g.players.every(player))&&
    new Set(feed.games.map(g=>g.id)).size===feed.games.length;
}

export function leagueRows(calendar,feed){
  if(!publicLeague(feed)||feed.season!==calendar.season)throw Error('FEB');
  const byId=new Map(feed.games.map(g=>[g.id,g]));
  return calendar.games.filter(leagueGame).map(g=>{
    const report=byId.get(g.id);
    const total=report?.players.reduce((sum,p)=>sum+p.points,0);
    return {g,report:total===g.score[g.homeId===leagueTeam?0:1]?report:null};
  }).sort((a,b)=>b.g.day.localeCompare(a.g.day));
}
