// Solo el servidor elige el club y la temporada. Ninguna cabecera o argumento de la URL los modifica.
export const club='ointxe';
export const season='2026/27';
export async function readCalendar(db,year=season){
  const [row]=await db`SELECT data FROM sport.calendar_feed WHERE club_id=${club} AND season=${year}`;
  if(!row)throw Error('Temporada no disponible');
  return row.data;
}
export async function publishCalendar(db,data){
  if(data.season!==season)throw Error('Temporada no autorizada');
  const [{updated}]=await db`SELECT sport.put_calendar(${club},${db.json(data)}) AS updated`;
  return updated;
}

export async function putReport(db,year,key,report,expected){
  const [{revision}]=await db`SELECT sport.put_report(${club},${year},${key},${db.json(report)},${expected}) AS revision`;
  return revision;
}

export async function editReport(db,year,key,expected,changes,feb=false){
  let doc={...changes,periods:[]};
  if(expected>0){
    const [old]=await db`SELECT data FROM sport.report_feed WHERE club_id=${club}
      AND season=${year} AND report_key=${key} AND revision=${expected}`;
    if(!old)return null;
    if(feb)for(const p of changes.players){
      const line=old.data.players.find(q=>q.number===p.number&&q.name===p.name);
      if(line?.box&&Object.keys(p).every(k=>p[k]===line[k]))p.box=line.box;
    }
    doc={...old.data,...changes,automatic:false};
  }
  const revision=await putReport(db,year,key,doc,expected);
  return revision?{revision,...doc}:null;
}
