// Solo tanteos colectivos cotejados con el acta. Orden local/visitante.
// No deducir una incidencia del marcador ni conservar la observación arbitral.
const reviewed = new Map([
  ['gisaski-3281924', {day:'2025-11-22',stage:'gis-28-589-9-2',homeId:'',awayId:'gisaski-28-589-440',score:[75,24]}],
  ['gisaski-3284381', {day:'2026-01-31',stage:'gis-28-589-12-6',homeId:'',awayId:'gisaski-28-589-439',score:[12,42]}],
  ['gisaski-3280938', {day:'2026-01-11',stage:'gis-28-589-237-1',homeId:'',awayId:'gisaski-28-589-256',score:[49,18]}],
  ['gisaski-2007407', {day:'2026-11-28',stage:'gis-29-618-4-4',homeId:'',awayId:'gisaski-29-618-88',score:[84,90]}],
  ['gisaski-3294515', {day:'2026-12-13',stage:'gis-29-618-12-1',homeId:'',awayId:'gisaski-29-618-812',score:[34,41]}]
]);

export function differentScore(g) {
  const review=reviewed.get(g.id);
  if(!review||!g.score||!['day','stage','homeId','awayId'].every(k=>g[k]===review[k]))return null;
  return review.score.some((v,i)=>g.score[i]!==v)?review.score:null;
}

export const schoolMeeting=g=>/^gis-(29-619|28-590|27-567)-/.test(g.stage);
export const unresolved=(g,today)=>!g.friendly && !g.archived && !g.score && g.day<today && (!schoolMeeting(g)||['suspended','postponed','cancelled'].includes(g.status));

export function shouldCheck(lastCheck,version,now=Date.now()) {
  const age=now-lastCheck?.at;
  return lastCheck?.version!==version||!Number.isFinite(age)||age<0||age>=30*60*1000;
}
