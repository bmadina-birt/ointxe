import {sheetTeam} from './api/report.mjs';

// La vista solo mantiene en memoria la plantilla elegida. Los recuentos del resto
// se calculan con ids de partido y marcas de revisión, sin nombres ni dorsales.
export function coverage(calendar,totals=[]) {
  const saved=new Set(totals.map(r=>r.id));
  const result=new Map();
  for(const g of calendar.games) {
    if(!g.score)continue;
    const id=sheetTeam(g,calendar);
    if(!id)continue;
    const row=result.get(id)||{games:0,saved:0};
    row.games++;
    if(saved.has(g.id))row.saved++;
    result.set(id,row);
  }
  return result;
}

export function rowsFor(calendar,board) {
  const entries=new Map(board.reports.map(r=>[r.id,r]));
  const checks=new Map(board.checks.map(r=>[r.id,r]));
  return calendar.games.filter(g=>g.score&&sheetTeam(g,calendar)===board.team).map(g=>{
    const report=entries.get(g.id),check=checks.get(g.id);
    const changed=!!report && Number(check?.conflict)===report.revision;
    const status=changed?'changed':report?report.verified?'verified':'draft':
      ['photo','scan'].includes(check?.status)?'photo':'pending';
    return {g,report,check,status};
  }).sort((a,b)=>b.g.day.localeCompare(a.g.day));
}

export function selectedReports(rows,verified) {
  return rows.filter(r=>r.status==='verified'||(!verified&&r.status==='draft')).map(r=>r.report);
}
