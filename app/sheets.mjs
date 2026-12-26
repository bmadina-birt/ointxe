import {shirtOnly} from './domain.mjs';
import {scoreRows} from './pencil.mjs';
import {reportData,sheetScore,sheetTeams,sheetKey} from './api/report.mjs';

// La vista solo mantiene en memoria la plantilla elegida. Los recuentos del resto
// se calculan con ids de partido y marcas de revisión, sin nombres ni dorsales.
export function coverage(calendar,totals=[]) {
  const saved=new Map(totals.filter(r=>!r.disputed).map(r=>[r.id,r]));
  const result=new Map();
  for(const g of calendar.games) {
    if(!g.score)continue;
    for(const id of sheetTeams(g,calendar)){
      const row=result.get(id)||{games:0,saved:0,partial:0};
      row.games++;
      const report=saved.get(sheetKey(g,id));
      if(report)row.saved++;
      if(report?.partial)row.partial++;
      result.set(id,row);
    }
  }
  return result;
}

export function rowsFor(calendar,board) {
  const entries=new Map(board.reports.map(r=>[r.id,r]));
  const checks=new Map(board.checks.map(r=>[r.id,r]));
  return calendar.games.filter(g=>g.score&&sheetTeams(g,calendar).includes(board.team)).map(g=>{
    const report=entries.get(g.id),check=checks.get(g.id);
    const plays=check?.pencil||check?.guide?.marks;
    const goal=sheetScore(g)[g.homeId===board.team?0:1];
    const prepared=!report&&scoreRows(plays,goal);
    // Una secuencia válida puede llegar antes de guardarse su ficha. La edición prevalece siempre.
    const included=report||(prepared?{id:g.id,team:board.team,origin:'hand',players:prepared,verified:false}:null);
    let changed=!!report&&Number(check?.conflict)===report.revision;
    if(report&&['fvb','hand'].includes(report.origin)){
      try {
        if(report.team&&report.team!==board.team)throw Error('Equipo');
        reportData({id:g.id,team:board.team,revision:report.revision,players:report.players,verified:false},calendar);
      } catch {changed=true;}
    }
    const status=changed?'changed':included?included.verified?'verified':'included':
      ['photo','scan'].includes(check?.status)?'photo':'pending';
    return {g,report,check,status,prepared,included,byNumber:!!included?.players.some(shirtOnly)};
  }).sort((a,b)=>b.g.day.localeCompare(a.g.day));
}

export function selectedReports(rows,verified) {
  return rows.filter(r=>r.status==='verified'||(!verified&&r.status==='included')).map(r=>r.included||r.report);
}
