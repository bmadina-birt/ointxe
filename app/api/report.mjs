import {shirtOnly} from '../domain.mjs';
import {differentScore} from '../scoreboard.mjs';

export const sheetScore=g=>differentScore(g)||g.score;

// Los identificadores existentes se conservan. Un derbi admite dos registros independientes.
export const sheetKey=(g,team)=>g.homeId && g.awayId ? g.id+'@'+team : g.id;
export function sheetTeams(g,calendar) {
  if(g.friendly)return [];
  const ids=[g.homeId,g.awayId].filter(Boolean);
  if(new Set(ids).size!==ids.length||ids.some(id=>!Object.hasOwn(calendar.teams,id)))return [];
  return ids.filter(id=>{
    const t=calendar.teams[id];
    if(!g.stage)return !!t.pilot;
    if(calendar.season==='2024/25'){
      if(g.stage==='2024-feb-lf2-b'||g.stage==='2024-feb-tercera-aa')
        return id===(g.stage==='2024-feb-lf2-b'?'gisaski-27-562-201':'gisaski-27-562-202')&&/^feb-\d+$/.test(g.id);
      return /^gis-27-(560|561|584)-\d+-\d+$/.test(g.stage)&&id.startsWith('gisaski-27-')&&!/3x3/i.test(t.category);
    }
    if(calendar.season==='2025/26'){
      if(g.stage==='2025-feb-lf2-b')return id==='smartlog-lf2-2025'&&/^feb-\d+$/.test(g.id);
      if(/^basketbasko-2025-\d+$/.test(g.stage))return id==='smartlog-lf2-2025'||id.startsWith('gisaski-28-592-');
      return /^gis-28-(589|591|592)-\d+-\d+$/.test(g.stage)&&id.startsWith('gisaski-28-')&&!/3x3/i.test(t.category);
    }
    if(g.stage==='2026-feb-lf2-b')return id==='smartlog-lf2-2026'&&/^feb-\d+$/.test(g.id);
    if(/^gis-29-620-/.test(g.stage))return /^gisaski-29-620-/.test(id)||id==='smartlog-lf2-2026';
    return /^gis-29-618-/.test(g.stage)&&/^(s[eé]nior|j[uú]nior|cadete|infantil|mini)\b/i.test(t.category);
  });
}
export function sheetTeam(g,calendar,choice) {
  const teams=sheetTeams(g,calendar);
  return choice ? (teams.includes(choice)?choice:null) : teams.length===1?teams[0]:null;
}
export function sheetGames(calendar,team) {
  return calendar.games.filter(g=>g.score&&sheetTeams(g,calendar).includes(team));
}

export function reportData(body, calendar) {
  const match = calendar.games.find(item => item.id === body.id);
  if (!match?.score || !Number.isSafeInteger(body.revision) || body.revision < 0) throw Error('Partido o versión incorrectos');
  const team=sheetTeam(match,calendar,body.team);
  if(!team || (body.team ?? (calendar.teams[team].pilot?team:null))!==team)throw Error('Revisa el equipo del acta');
  const side=match.homeId===team?0:1;
  if (!Array.isArray(body.players) || body.players.length < 1 || body.players.length > 18) throw Error('Revisa el número de jugadores');
  const numbers = new Set(), names = new Set();
  const players = body.players.map(input => {
    const name = String(input.name ?? '').trim().replace(/\s+/g,' ');
    const number = String(input.number ?? '').trim();
    if (body.verified===true && shirtOnly({name}) && !body.machine) throw Error('Comprueba los nombres leídos');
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
