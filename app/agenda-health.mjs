import {add,involves,norm,title} from './domain.mjs';
import {situation} from './competition.mjs';
import {interrupted,confirmed} from './matchday.mjs';
import {schoolMeeting} from './scoreboard.mjs';

// Contraste del 28/12. Se retira si el dato original cambia o pasa la fecha.
// Los controles periódicos de ambos calendarios quedan registrados en Actions.
const review=new Map([
  ['gisaski-3290613',['2027-02-14','18:00','2027-02-13','18:00','aisla armeti gdko ibaizabal']],
  ['gisaski-3290616',['2027-02-21','11:00','2027-02-20','19:00','baskonia']]
]);
export function checks(data,ids,now,t){
  const waiting=[],gaps=[],pending=[],duplicates=[],late=[],conflicts=[];
  const slots=new Set();
  for(const id of ids){
    const s=situation(data,id,now,t);
    if(!s||s.school)continue;
    if(s.waiting)waiting.push(id);
    else if(!s.next&&(!s.finished||!s.valid))gaps.push(id);
  }
  for(const g of data.games){
    if(interrupted(g)||schoolMeeting(g))continue;
    const slot=[g.day,g.homeId||norm(g.home),g.awayId||norm(g.away),g.hour||g.round].join('/');
    if(slots.has(slot))duplicates.push(g);
    slots.add(slot);
    if(g.score)continue;
    if(g.day<add(now,-1)&&!/^gis-29-618-24[56]-/.test(g.stage))late.push(g);
    if(g.day>=now&&g.day<=add(now,10)&&!confirmed(g))pending.push(g);
    const v=review.get(g.id);
    if(v&&g.stage==='gis-29-620-23-1'&&involves(g,'gisaski-29-620-29')&&
      g.day===v[0]&&g.hour===v[1]&&now<=v[2]&&norm(g.homeId?g.away:g.home)===v[4])conflicts.push(g);
  }
  return {waiting,gaps,pending,duplicates,late,conflicts};
}

export function agendaHealth({data,t,now,ids,label,esc,shortDay}){
  if(data.season!=='2026/27')return '';
  const c=checks(data,ids,now,t);
  const stale=!Number.isFinite(Date.parse(data.updated))||Date.now()-Date.parse(data.updated)>60*3600000;
  const team=id=>`<a href="#clasificaciones/${esc(id)}">${esc(label(id))}</a>`;
  const game=g=>`<a href="#partido/${esc(g.id)}">${esc(shortDay(g.day))} · ${esc(title(g.home))} – ${esc(title(g.away))}</a>`;
  const reviewLine=g=>{
    const [day,hour,alt,time]=review.get(g.id);
    return game(g)+`<p>Gisaski · ${esc(shortDay(day))} ${hour} &nbsp; / &nbsp; Basketbasko · ${esc(shortDay(alt))} ${time}</p>`;
  };
  const group=(name,rows,render)=>rows.length?`<section><b>${name} · ${rows.length}</b>${rows.map(render).join('')}</section>`:'';
  return `<details class="oiAudit panel" ${stale?'open':''}>
    <summary>${t('Seguimiento de la agenda','Agendaren jarraipena')} · ${c.waiting.length} ${t('a la espera de fase','fasearen zain')} · ${c.gaps.length+c.pending.length+c.late.length+c.duplicates.length+c.conflicts.length} ${t('por revisar','berrikusteko')}</summary>
    ${stale?`<strong>${t('Comprueba la última importación. La agenda lleva más de 60 horas sin actualizarse.','Egiaztatu azken inportazioa. 60 ordu baino gehiago igaro dira agenda eguneratu zenetik.')}</strong>`:''}
    ${group(t('Fechas a contrastar · revisión del 28/12/2026','Egiaztatzeko datak · 2026/12/28ko berrikuspena'),c.conflicts,reviewLine)}
    ${group(t('Posibles duplicados','Balizko bikoiztuak'),c.duplicates,game)}
    ${group(t('Falta hora o pista en los próximos diez días','Ordua edo kantxa falta da hurrengo hamar egunetan'),c.pending,game)}
    ${group(t('Sin resultado publicado','Emaitza argitaratu gabe'),c.late,game)}
    ${group(t('Sin próxima jornada','Hurrengo jardunaldirik gabe'),c.gaps,team)}
    ${group(t('Fase completada sin nuevo calendario','Fasea bukatuta, egutegi berriaren zain'),c.waiting,team)}
    <a target="_blank" rel="noopener noreferrer" href="https://github.com/bmadina-birt/ointxe/actions/workflows/agenda.yml">${t('Últimos controles de las federaciones','Federazioen azken egiaztapenak')} ↗</a></details>`;
}
