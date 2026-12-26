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

// Solo tras comprobar la sesión de actas. Limitar el cruce a las personas de esta plantilla.
export async function careers(db,year,team){
  return db`WITH chosen AS (
    SELECT player_id,array_agg(name_key) AS names FROM sport.resolved_roster
    WHERE club_id=${club} AND season=${year} AND team_id=${team} AND NOT paused GROUP BY player_id
  )
  SELECT c.player_id AS id,c.names,p.display_name AS name,
    jsonb_agg(jsonb_build_object('season',p.season,'team',p.team_id,'label',t.name,
      'category',t.category,'games',p.appearances,'points',p.points,'average',p.points_per_game)
      ORDER BY p.season DESC,p.appearances DESC,p.team_id) AS stages
  FROM chosen c JOIN sport.player_seasons p ON c.player_id=p.player_id AND p.club_id=${club}
  JOIN sport.teams t USING(club_id,season,team_id)
  WHERE p.season IN ('2026/27','2025/26')
  GROUP BY c.player_id,c.names,p.display_name`;
}
