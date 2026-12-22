import {countsForStats} from './identity.mjs';
import {norm} from './domain.mjs';

// Un porcentaje acumulado compara aciertos e intentos de los mismos partidos FEB.
const shooting={ftPct:['free_throws','ftAttempts'],twoPct:['twos','twoAttempts'],threePct:['threes','threeAttempts']};
const measures=['seconds','offensive','defensive','rebounds','assists','steals','turnovers','blocks','against','received','rating','plusMinus'];

export function aggregate(lines) {
  const games=lines.filter(line=>line.played!==false && line.box);
  const row={count:games.length,shots:{}};
  for(const key of measures)row[key]=games.length&&games.every(l=>Number.isFinite(l.box[key]))
    ? games.reduce((sum,l)=>sum+l.box[key],0):null;
  row.points=games.length && games.every(l=>Number.isFinite(l.points))?games.reduce((sum,l)=>sum+l.points,0):null;
  row.avg=row.points==null?null:row.points/row.count;
  row.minutes=row.seconds==null?null:row.seconds/games.length;
  for(const [key,[hit,attempt]] of Object.entries(shooting)){
    if(games.some(l=>!Number.isFinite(l[hit])||!Number.isFinite(l.box[attempt]))) {row[key]=null;continue;}
    const made=games.reduce((sum,l)=>sum+l[hit],0);
    const total=games.reduce((sum,l)=>sum+l.box[attempt],0);
    row[key]=total?made/total*100:null;
    row.shots[key]=[made,total];
  }
  return row;
}

export function extended(roster,reports) {
  const byPlayer=new Map();
  for(const {players} of reports)for(const p of players){
    const id=norm(p.name);
    if(!byPlayer.has(id))byPlayer.set(id,[]);
    byPlayer.get(id).push(p);
  }
  return roster.map(p=>({...p,...aggregate(byPlayer.get(norm(p.name))||[])}));
}

export function displayStat(row,key){
  const n=row[key];
  if(n==null)return '–';
  if(key==='minutes'){
    const s=Math.round(n);
    return Math.floor(s/60)+':'+String(s%60).padStart(2,'0');
  }
  if(key==='avg')return n.toFixed(1).replace('.',',');
  if(key in shooting)return n.toFixed(1).replace('.',',')+' %';
  return key==='plusMinus'&&n>0?'+'+n:String(n);
}

// Proponer solo nombres de la plantilla seleccionada. No copiar minutos, faltas ni puntos.
export function suggestions(reports,gameId){
  const seen=new Set(),people=[];
  for(const row of reports){
    if(row.id===gameId||!countsForStats(row))continue;
    for(const {number,name} of row.players){
      const key=norm(name);
      if(!key||/^#\d+$/.test(name)||seen.has(key))continue;
      people.push({name,number});
      seen.add(key);
    }
  }
  return people.sort((x,y)=>Number(x.number)-Number(y.number));
}
