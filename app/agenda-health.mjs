import {add,date,norm,title} from './domain.mjs';
import {situation} from './competition.mjs';
import {interrupted,confirmed} from './matchday.mjs';
import {schoolMeeting} from './scoreboard.mjs';
import {madridTime} from './news.mjs';
import {watchView} from './direction-watch.mjs';

// Mismo horario civil que agenda.yml. El cambio de hora de Madrid no mueve la jornada.
export function nextReview(stamp){
  const local=madridTime(new Date(stamp));
  for(let n=0;n<4;n++){
    const day=add(local.slice(0,10),n),weekday=date(day).getUTCDay();
    const hour=[1,3,5].includes(weekday)?'18:17':[0,6].includes(weekday)?'21:37':'';
    if(hour&&day+'T'+hour>local)return {day,hour};
  }
}

export function checks(data,ids,now,t,review){
  const waiting=[],gaps=[],pending=[],duplicates=[],late=[],conflicts=[],watch=[],soon=[];
  const slots=new Set(),horizon=add(now,3),yesterday=add(now,-1),limit=add(now,10);
  const items=review?.season===data.season?review.conflicts||[]:[];
  const crossed=new Map(items.map(row=>[row.id,row]));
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
    const v=crossed.get(g.id);
    // El navegador puede tener una copia anterior. No mezclar dos versiones del partido.
    if(v&&g.stage===v.stage&&g.day===v.day&&g.hour===v.hour&&g.home===v.home&&g.away===v.away&&
      (g.score||[]).join('-')===v.result&&(v.score||g.day>=now||v.altDay>=now)){
      const urgent=v.score||g.day<=horizon||v.altDay<=horizon;
      (urgent?conflicts:watch).push({game:g,review:v});
      continue;
    }
    if(g.score)continue;
    if(g.day<yesterday&&!/^gis-29-618-24[56]-/.test(g.stage))late.push(g);
    if(g.day>=now&&g.day<=limit&&!confirmed(g))(g.day<=horizon?pending:soon).push(g);
  }
  return {waiting,gaps,pending,duplicates,late,conflicts,watch,soon};
}

export function health(data,ids,now,t,ops,stamp=Date.now()){
  const {status,last,backup,review}=ops||{};
  const c=checks(data,ids,now,t,review);
  const stale=value=>!Number.isFinite(Date.parse(value))||stamp-Date.parse(value)>60*3600000;
  const action=[],tracked=[];
  const calendar=status?.calendar||data.updated;
  if(stale(calendar))action.push(t('La agenda lleva más de 60 horas sin actualizarse. Comprueba si la tarea sigue activa.',
    '60 ordu baino gehiago igaro dira agenda eguneratu zenetik. Egiaztatu zeregina aktibo dagoen.'));
  if(!ops)action.push(t('No se pudo consultar el servicio de mantenimiento. Vuelve a abrir el panel.','Ezin izan da mantentze zerbitzua kontsultatu. Ireki panela berriro.'));
  else{
    const watch=ops.control?.watch;
    if(Object.hasOwn(ops,'control')&&(!watch?.checked||stamp-Date.parse(watch.checked)>3*3600000)){
      action.push(t('El control independiente no ha respondido en las últimas tres horas. Comprueba Cloudflare.','Kontrol independenteak ez du erantzun azken hiru orduetan. Egiaztatu Cloudflare.'));
    }
    if(watch?.problems?.includes('schedule'))action.push(t('GitHub ha detenido las actualizaciones. Abre las ejecuciones y comprueba la programación.','GitHubek eguneratzeak gelditu ditu. Ireki exekuzioak eta egiaztatu programazioa.'));
    if(watch?.problems?.includes('run'))action.push(t('Ha fallado la última actualización. Comprueba los trabajos fallidos.','Azken eguneratzeak huts egin du. Egiaztatu huts egin duten lanak.'));
    if(watch?.problems?.includes('delay'))action.push(t('La actualización lleva más de nueve horas de retraso. Comprueba la última ejecución.','Eguneratzeak bederatzi ordu baino gehiagoko atzerapena du. Egiaztatu azken exekuzioa.'));
    if(watch?.problems?.includes('catalog'))action.push(t('Revisa la nueva temporada en Gisaski. El catálogo lleva tres días sin confirmarse.','Egiaztatu denboraldi berria Gisaskin. Hiru egun daramatza katalogoak baieztatu gabe.'));
    if(ops.control?.season?.candidate?.complete)action.push(t('Ya se pueden revisar las competiciones de la próxima temporada.','Hurrengo denboraldiko lehiaketak berrikus daitezke.'));
    if(watch?.failed)action.push(t('Hay avisos pendientes de entrega. Se reintentarán en el siguiente control.','Abisu batzuk bidaltzeke daude. Hurrengo kontrolean saiatuko gara berriro.'));
    if(stale(backup))action.push(t('Falta una copia reciente. Comprueba el respaldo de R2.','Azken segurtasun kopia falta da. Egiaztatu R2ko kopia.'));
    if(stale(review?.updated)||review?.season!==data.season)action.push(t('No hay un control reciente del calendario de reserva. Comprueba la publicación.','Ez dago ordezko egutegiaren azken kontrolik. Egiaztatu argitalpena.'));
    else if(review?.incompleteSince){
      (stale(review.incompleteSince)?action:tracked).push(t('Faltan partidos por contrastar con Basketbasko. Se conservan las diferencias anteriores.','Partida batzuk Basketbaskorekin alderatu gabe daude. Aurreko desberdintasunak mantendu dira.'));
    }
    if(stale(last?.finished||last?.started))action.push(t('La revisión de actas está atrasada. Comprueba la última ejecución.','Akten berrikuspena atzeratu da. Egiaztatu azken exekuzioa.'));
    else if(last.phase==='start'&&stamp-Date.parse(last.started)<20*60000)tracked.push(t('Actualizando actas.','Aktak eguneratzen.'));
    else if(last.phase!=='done')action.push(t('La revisión de actas se ha interrumpido. Comprueba la última ejecución.','Akten berrikuspena eten egin da. Egiaztatu azken exekuzioa.'));
    else if(Object.values(last.sources||{}).some(s=>s.unavailable)){
      tracked.push(t('Se volverán a comprobar las actas pendientes en la próxima revisión.','Hurrengo berrikuspenean berriro egiaztatuko dira falta diren aktak.'));
    }
  }
  const count=action.length+c.pending.length+c.duplicates.length+c.conflicts.length;
  return {c,calendar,action,tracked,count,next:nextReview(stamp)};
}

export function agendaHealth({data,t,now,ids,label,esc,shortDay},ops,stamp=Date.now()){
  if(!data?.games||!ids||!now||data.season!=='2026/27')return '';
  const {c,calendar,action,tracked,count,next}=health(data,ids,now,t,ops,stamp);
  const {review,backup,last}=ops||{};
  const team=id=>`<a href="#clasificaciones/${esc(id)}">${esc(label(id))}</a>`;
  const game=g=>`<a href="#partido/${esc(g.id)}">${esc(shortDay(g.day))} · ${esc(title(g.home))} – ${esc(title(g.away))}</a>`;
  const time=iso=>{
    if(!Number.isFinite(Date.parse(iso)))return t('Sin datos','Daturik gabe');
    const local=madridTime(new Date(iso));
    return esc(shortDay(local.slice(0,10))+' · '+local.slice(11));
  };
  const reviewLine=({game:g,review:v})=>game(g)+`<p>${v.score?t('Los marcadores publicados no coinciden.','Argitaratutako emaitzak ez datoz bat.'):
    `Gisaski · ${esc(shortDay(v.day))} ${esc(v.hour)} &nbsp; / &nbsp; Basketbasko · ${esc(shortDay(v.altDay))} ${esc(v.altHour)}`}
    ${v.checkedAt!==review?.updated?' · '+t('Última comprobación','Azken egiaztapena')+' '+time(v.checkedAt):''}</p>`;
  const group=(name,rows,render)=>rows.length?`<section><b>${name} · ${rows.length}</b>${rows.map(render).join('')}</section>`:'';
  const actions=t('Ver ejecuciones','Ikusi exekuzioak');
  const current=!!ops&&!action.length;
  const heading=count?t('Revisar','Berrikusteko')+' · '+count:t('Sin tareas para el club','Klubak ez du ezer egin behar');
  return `<section class="oiAudit panel ${count?'oiReview':''}">
    <div class="oiAuditTitle"><div><small>${t('Mantenimiento automático','Mantentze automatikoa')}</small><h2>${heading}</h2></div>
      <span>${t('Próxima revisión prevista','Hurrengo berrikuspena')}<b>${esc(shortDay(next.day))} · ${next.hour}</b></span></div>
    ${action.map(msg=>`<strong>${esc(msg)}</strong>`).join('')}
    ${group(t('Contrastar con la federación','Federazioarekin egiaztatu'),c.conflicts,reviewLine)}
    ${group(t('Posibles duplicados','Balizko bikoiztuak'),c.duplicates,game)}
    ${group(t('Confirmar hora o pista en los próximos tres días','Hurrengo hiru egunetako ordua edo kantxa baieztatu'),c.pending,game)}
    <div class="oiChecks">${[[t('Agenda','Agenda'),calendar],[t('Revisión de actas','Akten berrikuspena'),last?.finished||last?.started],
      [t('Copia de seguridad','Segurtasun kopia'),backup]].map(([name,value])=>`<span>${name}<b>${time(value)}</b></span>`).join('')}</div>
    <details><summary>${t('Qué sigue comprobando la web','Zer jarraitzen du egiaztatzen webguneak')}</summary>
      ${tracked.map(msg=>`<p>${esc(msg)}</p>`).join('')}
      ${review?`<p>Basketbasko · ${review.checked} / ${review.total} ${t('horarios contrastados','ordutegi egiaztatuta')} · ${time(review.updated)}</p>`:''}
      ${group(t('Fechas distintas a más de tres días','Data desberdinak, hiru egun baino gehiagora'),c.watch,reviewLine)}
      ${group(t('Horarios por publicar','Ordutegiak argitaratzeke'),c.soon,game)}
      ${group(t('Resultados por publicar','Emaitzak argitaratzeke'),c.late,game)}
      ${group(t('Sin próxima jornada','Hurrengo jardunaldirik gabe'),c.gaps,team)}
      ${group(t('Fase completada sin nuevo calendario','Fasea bukatuta, egutegi berriaren zain'),c.waiting,team)}
      <p>${t('La web vuelve a consultar estas fechas y resultados. Si una diferencia sigue pendiente a tres días del partido, aparecerá arriba.','Webguneak datak eta emaitzak berriro egiaztatuko ditu. Partidarako hiru egun falta direnean aldea badago, goian agertuko da.')}</p>
    </details>
    ${current?'':`<a target="_blank" rel="noopener noreferrer" href="https://github.com/bmadina-birt/ointxe/actions/workflows/agenda.yml">${actions} ↗</a>`}
    ${watchView(ops?.control,t,esc,time)}
    </section>`;
}
