// En las jornadas de escuelas Gisaski rehace el cuadro y puede reasignar
// horarios, rivales e IDs. Cada partido sustituido exige UN alta equivalente.
function schoolSlot(data,g) {
  const team=g.homeId||g.awayId;
  if(!/^gisaski-\d+$/.test(g.id)||!g.day||!g.round||!g.venue||!g.town||!team||
      (g.homeId&&g.awayId)||!data.teams[team]||data.teams[team].pilot||
      !/^Jornada de escuelas\b/i.test(data.stages[g.stage]?.name||''))return null;
  return JSON.stringify([team,g.stage,g.day,g.round,g.venue,g.town]);
}

export function acceptsCalendar(old,data,now=Date.now()) {
  if(!data||data.version!==1||data.season!==old.season||!Array.isArray(data.games)||
      !data.stages||!data.teams||!Number.isFinite(Date.parse(data.updated))||
      Date.parse(data.updated)>now+60000||
      /"(players|reports|periods|acta_url|fingerprint|licence|scoresheet)"\s*:/i.test(JSON.stringify(data)))return false;
  const previous=new Set(old.games.map(g=>g.id));
  const byId=new Map(),additions=new Map();
  for(const g of data.games) {
    if(!g?.id||byId.has(g.id)||!Object.hasOwn(data.stages,g.stage)||!Object.hasOwn(data.teams,g.homeId||g.awayId))return false;
    if(g.score!=null&&(!Array.isArray(g.score)||g.score.length!==2||!g.score.every(n=>Number.isSafeInteger(n)&&n>=0)))return false;
    byId.set(g.id,g);
    if(previous.has(g.id))continue;
    const slot=schoolSlot(data,g);
    if(slot)additions.set(slot,(additions.get(slot)||0)+1);
  }
  for(const g of old.games) {
    const next=byId.get(g.id);
    if(next) {
      if(g.score&&!next.score)return false;
      continue;
    }
    if(g.score||g.status!=='scheduled')return false;
    const slot=schoolSlot(old,g);
    if(!slot||!additions.get(slot))return false;
    additions.set(slot,additions.get(slot)-1);
  }
  return true;
}

// La federación puede retirar por completo una concentración escolar suspendida.
// Recuperar solo el histórico sin tanteo. La validación posterior sigue exigiendo
// todos los demás partidos y sus resultados publicados.
export function retainSuspensions(old,data) {
  if(!Array.isArray(data?.games)||!data.teams||!data.stages||!data.competitions||!data.updated)return data;
  const ids=new Set(data.games.map(g=>g?.id));
  for(const g of old.games){
    if(ids.has(g.id)||g.status!=='suspended'||g.score||!g.stage.startsWith('gis-29-619-')||
        g.day>=String(data.updated).slice(0,10)||!schoolSlot(old,g))continue;
    const id=g.homeId||g.awayId,stage=old.stages[g.stage],team=old.teams[id];
    data.stages[g.stage]??=stage;
    data.competitions[stage.competition]??=old.competitions[stage.competition];
    data.teams[id]??={...team,entries:[]};
    const entries=data.teams[id].entries;
    const entry=team.entries.find(e=>e.stage===g.stage);
    if(entry&&!entries.some(e=>e.stage===g.stage))entries.push(entry);
    data.games.push({...g,archived:true});
  }
  data.games.sort((a,b)=>String(a?.day).localeCompare(String(b?.day)));
  return data;
}
