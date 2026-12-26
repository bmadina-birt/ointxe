// Todos los cálculos usan participaciones registradas. El calendario mide
// la cobertura del equipo y nunca añade ausencias a la media personal.
export const mean=({games,points})=>games?(Math.round(points*10/games)/10).toFixed(1).replace('.',','):'–';
export function summarize(stages){
  const years=new Map(),add=(acc,r)=>{
    for(const k of ['points','games'])acc[k]+=r[k];
    acc.incomplete ||= r.included!==r.total || r.partial>0;
    return acc;
  };
  let best=null;
  for(const r of stages){
    const y=years.get(r.season)||{season:r.season,games:0,points:0,incomplete:false};
    years.set(y.season,add(y,r));
    if(r.high!=null&&(!best||r.high>best.high||r.high===best.high&&r.day<best.day))best=r;
  }
  return {total:stages.reduce(add,{games:0,points:0,incomplete:false}),best,
    years:[...years.values()].sort((a,b)=>a.season.localeCompare(b.season))};
}

export function splitStage(r){
  if(!r.cup?.total||r.total===r.cup.total)return [];
  const league={};
  for(const k of ['games','points','total','included','partial'])league[k]=r[k]-r.cup[k];
  return [league,r.cup];
}

export function breakdown(rows){
  const reports=rows.filter(r=>r.status==='included'||r.status==='verified');
  const partial=reports.filter(({included:r})=>r?.origin==='hand'||r?.players.some(p=>p.played==null||/^#\s*\d+$/.test(p.name))).length;
  return {total:rows.length,included:reports.length,partial};
}

// Un récord puede estar empatado. Se conserva cada partido, incluso si se
// repiten una persona o una fecha. No se asigna un dorsal sin identificar.
export function topGames(sheets){
  let high=0,leaders=[];
  for(const r of sheets)for(const p of r.players){
    if(p.played===false||p.points<=0||/^#\s*\d+$/.test(p.name)||p.points<high)continue;
    if(p.points>high){leaders=[];high=p.points;}
    leaders.push({id:r.id,name:p.name,points:p.points});
  }
  return leaders;
}
