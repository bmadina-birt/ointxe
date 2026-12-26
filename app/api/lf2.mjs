import {inspect} from './ingest.mjs';
import {club} from './sport.mjs';
import {leagueTeam,leagueGame} from '../lf2.mjs';

// Este recurso nunca acepta un equipo, un partido o un filtro del navegador.
// La ficha pública de FEB se vuelve a comprobar contra el calendario vigente.
export function publishedGames(calendar,rows){
  const fixtures=new Map(calendar.games.filter(leagueGame).map(g=>[g.id,g]));
  const games=[];
  for(const {id,data,meta,revision} of rows){
    const g=fixtures.get(id);
    if(!g||data.team!==leagueTeam||data.origin!=='feb'||data.automatic!==true||
      meta.status!=='feb'||Number(meta.conflict)===revision||!data.hash||data.hash!==meta.hash||
      data.source!==meta.source||data.source!==g.source)continue;
    try {
      // inspect reconstruye las filas y el desglose de tiro campo a campo.
      // Nunca devolver el JSON almacenado, los enlaces, las revisiones ni las actas.
      const {report}=inspect({id,team:leagueTeam,status:'feb',source:g.source,hash:data.hash,
        stamp:meta.stamp,version:meta.version,players:data.players,periods:data.periods},calendar);
      if(report?.origin==='feb')games.push({id,players:report.players.filter(p=>p.played)});
    }catch{ /* Si cambia el calendario, esperar la siguiente lectura automática. */ }
  }
  return {season:calendar.season,team:leagueTeam,games};
}

export async function publishedLF2(sql,calendar){
  const ids=calendar.games.filter(leagueGame).map(g=>g.id);
  const rows=ids.length?await sql`SELECT game_id AS id,revision,data,meta
    FROM sport.report_feed JOIN sport.check_feed USING (club_id,season,game_id,team_id)
    WHERE club_id=${club} AND season=${calendar.season} AND team_id=${leagueTeam} AND game_id IN ${sql(ids)}
      AND data->>'origin'='feb' AND data->>'automatic'='true' ORDER BY game_id`:[];
  return publishedGames(calendar,rows);
}
