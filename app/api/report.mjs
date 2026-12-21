import {differentScore} from '../scoreboard.mjs';

export const sheetScore=g=>differentScore(g)||g.score;

// Una ficha pertenece a un solo equipo del club. Los derbis requieren dos fichas.
export function sheetTeam(game,calendar) {
  const ids=[game.homeId,game.awayId].filter(Boolean);
  if(ids.length!==1)return null;
  const team=calendar.teams[ids[0]];
  if(!team)return null;
  if(!game.stage && team.pilot)return ids[0];
  return /^gis-29-618-/.test(game.stage) && /^(s[eé]nior|j[uú]nior|cadete)\b/i.test(team.category)
    ? ids[0] : null;
}

export function sheetGames(calendar,team) {
  return calendar.games.filter(g=>g.score&&sheetTeam(g,calendar)===team);
}

export function reportData(body, calendar) {
  const match = calendar.games.find(item => item.id === body.id);
  if (!match?.score || !Number.isSafeInteger(body.revision) || body.revision < 0) throw Error('Partido o versión incorrectos');
  const team=sheetTeam(match,calendar);
  if(!team || (body.team ?? (calendar.teams[team].pilot?team:null))!==team)throw Error('Revisa el equipo del acta');
  const side=match.homeId===team?0:1;
  if (!Array.isArray(body.players) || body.players.length < 1 || body.players.length > 18) throw Error('Revisa el número de jugadores');
  const numbers = new Set(), names = new Set();
  const players = body.players.map(input => {
    const name = String(input.name ?? '').trim().replace(/\s+/g,' ');
    const number = String(input.number ?? '').trim();
    if (!name || name.length>100 || !/^\d{1,3}$/.test(number)) throw Error('Falta el nombre o el dorsal');
    const key = name.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase();
    if (names.has(key) || numbers.has(number)) throw Error('Hay nombres o dorsales repetidos');
    numbers.add(number);
    names.add(key);
    const p = { name, number };
    for (const k of ['played','started']) {
      if (![true,false,null].includes(input[k])) throw Error('Revisa la participación');
      p[k] = input[k];
    }
    for (const k of ['points','fouls','free_throws','twos','threes']) {
      const n = input[k];
      if (n === null && k!=='points') {p[k]=null;continue;}
      if (!Number.isInteger(n) || n<0 || n>(k==='fouls'?5:200)) throw Error('Revisa los puntos o las faltas');
      p[k] = n;
    }
    if (p.played===false && (p.started || p.points || p.fouls)) throw Error('El dorsal '+number+' figura sin participar');
    if ([p.free_throws,p.twos,p.threes].every(n=>n!==null) && p.points!==p.free_throws+2*p.twos+3*p.threes) throw Error('Los tiros del dorsal '+number+' no cuadran');
    return p;
  });
  const verified = body.verified === true;
  const score=sheetScore(match);
  if (players.reduce((sum,p)=>sum+p.points,0)!==score[side]) throw Error('La suma debe ser '+score[side]+' puntos');
  const starters=players.filter(p=>p.started).length;
  if (starters>5 || (verified && starters!==5 && players.some(p=>p.started!==null))) throw Error('Revisa el quinteto inicial');
  return {players,verified};
}
