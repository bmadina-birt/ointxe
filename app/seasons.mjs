// El año deportivo empieza al activar el curso, no el 1 de enero.
// Las próximas temporadas en preparación nunca forman parte de este catálogo.
const activeYear=2026,firstYear=2025;
export const seasonName=year=>year+'/'+String(year+1).slice(-2);
// Mantener el primer curso incluso cuando se incorporen temporadas posteriores.
export const seasonsThrough=year=>Array.from({length:year-firstYear+1},(_,i)=>seasonName(year-i));
export const seasonList=Object.freeze(seasonsThrough(activeYear));
export const currentSeason=seasonList[0];
export const archives=Object.freeze(seasonList.slice(1));
export const seasonSlug=value=>value.replace('/','-');
export const archiveFor=search=>archives.find(s=>search==='?temporada='+seasonSlug(s))||'';
export const archivePath=path=>archives.find(s=>path==='/agenda/'+seasonSlug(s))||'';
export const sportsUrl=(season,page)=>'/'+(archives.includes(season)?'?temporada='+seasonSlug(season):'')+'#'+page;
export function sportPage(page,tab){
  if(page==='equipo')return 'equipos';
  if(page==='partido')return 'resultados';
  if(page==='estadisticas'&&tab==='actas')return 'estadisticas/actas';
  return page;
}
