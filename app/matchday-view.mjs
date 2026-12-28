import {personalOutlook} from './competition-view.mjs';
import {ArrowRight,CalendarDays,CalendarPlus,Check,ChevronRight,Clock3,Download,MapPin,Navigation,Settings2,Share2,Star,Trophy} from 'lucide';
import {ours,title} from './domain.mjs';
import {levels,teamLevel} from './team-order.mjs';
import {homeEdition} from './home.mjs';
import {byArena,interrupted,matchday} from './matchday.mjs';

export const directions=g=>'https://www.google.com/maps/dir/?api=1&destination='+encodeURIComponent([g.venue,g.town,'España'].filter(Boolean).join(', '));

function notices(list,{t,esc,I,status,shortDay,placeName,cat,changes,data,tr}){
  const changed=list.filter(g=>changes[g.id]).sort((a,b)=>Number(!!changes[b.id].phase)-Number(!!changes[a.id].phase));
  if(!changed.length)return '';
  const description=g=>interrupted(g)?status(g):[shortDay(g.day),status(g),g.venue&&placeName(g)].filter(Boolean).join(' · ');
  const item=g=>{
    const {before,phase}=changes[g.id];
    return `<a href="#partido/${esc(g.id)}">
      <b>${esc(cat(ours(g)))} · ${esc(title(g.homeId?g.away:g.home))}</b>
      ${before?`<del>${esc(description(before))}</del>`:''}
      <strong>${phase?t('Nueva fase','Fase berria')+' · '+esc(tr(data.stages[phase]?.name||''))+' · ':!before?t('Nuevo','Berria')+' · ':''}${esc(description(g))}</strong></a>`;
  };
  return `<section class="oiChanges">
    <h3>${I(Clock3,18)} ${t('Cambios recientes','Azken aldaketak')} <span>${changed.length}</span></h3>
    ${changed.slice(0,2).map(item).join('')}
    ${changed.length>2?`<details><summary>${t('Ver todos','Ikusi guztiak')} (+${changed.length-2})</summary>${changed.slice(2).map(item).join('')}</details>`:''}
    <button class="textlink" data-a="dismiss" data-games="${esc(changed.map(g=>g.id).join(','))}">${I(Check,15)}${t('Marcar como visto','Markatu ikusita')}</button></section>`;
}

export function exceptions({pending,off},{t,esc,shortDay,status,cat,placeName,I}){
  const section=(items,label)=>!items.length?'':`<section class="oiExceptions">
    <h3>${I(Clock3,16)} ${label} · ${items.length}</h3>
    ${items.map(g=>`<a href="#partido/${esc(g.id)}">
      <span><b>${esc(title(g.home))} – ${esc(title(g.away))}</b>
      <small>${esc(cat(ours(g)))} · ${esc(shortDay(g.day))}${!interrupted(g)&&g.venue?' · '+esc(placeName(g)):''}</small></span>
      <strong>${esc(interrupted(g)||!g.hour||g.status==='pending'?status(g):g.hour+' · '+t('Sin pista','Kantxa zehazteke'))}</strong>
      ${I(ChevronRight,16)}</a>`).join('')}</section>`;
  return section(pending,t('Por confirmar','Zehazteke'))+section(off,off.every(g=>g.status==='postponed')?t('Partidos aplazados','Atzeratutako partidak'):t('Incidencias','Gorabeherak'));
}

export function dayView(list,arenas,ctx){
  const {t,esc,I,placeName,grouped}=ctx,parts=matchday(list);
  const groups=byArena(parts.games,g=>placeName(g)||t('Pista por confirmar','Kantxa zehazteke'));
  const venues=arenas?groups.map(({label,games})=>`<section class="oiVenue">
    <h2>${I(MapPin,21)}${esc(label)} <small>${games.length}</small></h2>
    ${grouped(games)}</section>`).join(''):'';
  return `<div class="oiTools">
    ${parts.games.length?`<div role="group" aria-label="${t('Agrupar partidos','Multzokatu partidak')}">
      <button data-a="order" data-id="time" aria-pressed="${!arenas}">${I(CalendarDays,15)} ${t('Por día','Egunka')}</button>
      <button data-a="order" data-id="venue" aria-pressed="${arenas}">${I(MapPin,15)} ${t('Por pabellón','Kiroldegika')}</button></div>`:''}
    <button data-a="digest" class="textlink">${I(Share2,15)} ${t('Compartir resumen','Partekatu laburpena')}</button>
    </div>${notices(list,ctx)}${exceptions(parts,ctx)}
    ${parts.games.length?arenas?venues:grouped(parts.games):''}`;
}

function chooseTeams({t,I,esc,stars,ids,tr,data,cat}){
  return `<section class="oiChooser">
    <div class="oiHeading"><h2>${t('Elige tus equipos','Aukeratu zure taldeak')}</h2>
      ${stars.size?`<a class="btn" href="#favoritos">${t('Ver mi jornada','Nire jardunaldia')} (${stars.size}) ${I(ArrowRight,16)}</a>`:''}</div>
    <p>${t('Marca una o varias estrellas. Tus equipos se guardan en este navegador.','Markatu izar bat edo gehiago. Zure taldeak nabigatzaile honetan gordeko dira.')}</p>
    ${levels.map(level=>{
      const pool=ids.filter(id=>teamLevel(data.teams[id].category)===level);
      return pool.length?`<h3>${esc(tr(level))}</h3><div class="oiChoices">${pool.map(id=>
        `<button data-a="star" data-id="${esc(id)}" aria-pressed="${stars.has(id)}">${I(Star,21)}
        <span><b>${esc(title(data.teams[id].name))}</b><small>${esc(cat(id))}</small></span></button>`).join('')}</div>`:'';
    }).join('')}
  </section>`;
}

function nextGames(first,{t,esc,I,full,matchRow,placeName}){
  let day='';
  return first.map(g=>{
    const heading=day!==g.day?`<h3>${esc(full(g.day))}</h3>`:'';
    day=g.day;
    return heading+`<article class="games oiNext">${matchRow(g)}
      <div><a href="${esc(directions(g))}" aria-label="${t('Cómo llegar','Nola iritsi')} · ${esc(placeName(g))}" target="_blank" rel="noopener noreferrer">${I(Navigation,15)} ${t('Cómo llegar','Nola iritsi')}</a>
      <button data-a="singleIcs" data-id="${esc(g.id)}">${I(CalendarPlus,16)} ${t('Añadir al calendario','Gehitu egutegira')}</button></div></article>`;
  }).join('');
}

function teamSummary({id,row,next,phase},ctx){
  const {t,esc,I,data,cat,shortDay,badge,tr}=ctx;
  const name=title(data.teams[id].name),stage=data.stages[phase];
  const rank=row?.position?`<b>${esc(row.position)}${t('.º','.')}</b> ${esc(tr(stage.name))}`:t('Clasificación y fases','Sailkapena eta faseak');
  return `<section class="oiTeam">
    <a href="#equipo/${esc(id)}">${badge(name,id,34)}<span><b>${esc(name)}</b><small>${esc(cat(id))}</small></span>${I(ChevronRight,16)}</a>
    <div>${next?`<a href="#partido/${esc(next.id)}">${I(CalendarDays,15)} ${esc(shortDay(next.day))} · ${esc(next.hour)}</a>`:
      `<span>${I(Clock3,15)} ${t('Sin próxima cita confirmada','Hurrengo partida zehazteke')}</span>`}
    <a href="#clasificaciones/${esc(id)}${phase?'/'+esc(phase):''}">${I(Trophy,15)} <span>${rank}</span></a></div>
    ${personalOutlook(id,ctx)}
  </section>`;
}

export function personalView(model,editing,ctx){
  const {t,eu,esc,I,hero,data,stars,now,matchRow,grouped,range}=ctx;
  const count=stars.size,choose=editing||!count;
  const saved=eu?count+' talde':count===1?'1 equipo':count+' equipos';
  const name=t('Mi Ointxe','Nire Ointxe');
  const cta=choose?'':`<em>·</em> <a href="#favoritos/elegir">${t('Editar equipos','Aldatu taldeak')}</a>`;
  const cover=hero(name,`${I(Star,17)} ${count?saved:t('Tu jornada en un vistazo','Zure jardunaldia begi kolpe batean')}${cta}`,'oiCover');
  if(choose)return cover+chooseTeams(ctx);
  const {week,teams,first,later,results}=model;
  const stories=homeEdition(data,now,eu).stories.filter(s=>stars.has(s.team)).slice(0,3);
  return cover+`<div class="columns oiMine">
    <section class="primary">
      <div class="oiHeading"><h2>${t('Mi jornada','Nire jardunaldia')}</h2>
        <button data-a="calendarOptions" class="outline">${I(CalendarPlus,17)} ${t('Calendario','Egutegia')}</button></div>
      ${notices(model.future,ctx)}
      ${week?`<a class="oiWeek" href="#agenda/${week}">${esc(range(week))} · ${t('Ver toda la agenda','Ikusi agenda osoa')} ${I(ArrowRight,15)}</a>`:''}
      ${first.length?nextGames(first,ctx):`<p class="oiWaiting">${t('Todavía no hay partidos con hora y pista para tus equipos. Aquí aparecerán cuando se publiquen.','Zure taldeek ez dute oraindik ordutegia eta kantxa zehaztuta dituen partidarik. Argitaratu ahala agertuko dira hemen.')}</p>`}
      ${exceptions(model,ctx)}
      ${later.length?`<details class="oiLater"><summary>${t('Próximas jornadas','Hurrengo jardunaldiak')} <b>${later.length}</b></summary>${grouped(later)}</details>`:''}
      ${results.length?`<h2>${t('Últimos resultados','Azken emaitzak')}</h2>
        <div class="games">${results.map(matchRow).join('')}</div>`:''}
    </section>
    <aside><div class="panel oiTeams"><div class="oiHeading"><h2>${t('Mis equipos','Nire taldeak')}</h2>
      <a class="textlink" href="#favoritos/elegir">${I(Settings2,15)} ${t('Editar','Aldatu')}</a></div>
      ${teams.map(team=>teamSummary(team,ctx)).join('')}</div>
      ${stories.length?`<section class="panel oiStories"><h2>${t('Noticias de mis equipos','Nire taldeen albisteak')}</h2>
        ${stories.map(s=>`<a href="#noticia/${esc(s.key)}"><small>${esc(ctx.shortDay(s.day))} · ${esc(s.label)}</small><b>${esc(s.headline)}</b></a>`).join('')}</section>`:''}
    </aside>
  </div>`;
}

export function calendarOptions(url,{t,I,esc}){
  return `<div class="bar"><h2>${t('Calendario de mis equipos','Nire taldeen egutegia')}</h2></div>
    ${url?`<p>${t('Suscríbete para recibir los cambios de la temporada cuando tu calendario actualice los partidos. Si cambias de equipos, sustituye la suscripción.','Harpidetu denboraldiko aldaketak jasotzeko, zure egutegia eguneratzen denean. Taldeak aldatuz gero, ordeztu harpidetza.')}</p>
      <div class="actions"><a class="btn" href="${esc(url.replace(/^https?:/,'webcal:'))}">${I(CalendarPlus,16)} ${t('Suscribirme','Harpidetu')}</a>
      <button class="outline" data-a="copyCalendar">${t('Copiar enlace','Kopiatu esteka')}</button></div>
      <p>${t('En Google Calendar, añade el enlace desde «Otros calendarios» → «Desde URL». El enlace contiene los equipos elegidos.','Google Calendar-en, gehitu esteka «Beste egutegi batzuk» atalean, URL bidez. Estekak aukeratutako taldeak biltzen ditu.')}</p>`:''}
    <button class="oiDownload textlink" data-a="ics">${I(Download,16)} ${t('Descargar los próximos partidos una vez (.ics)','Deskargatu hurrengo partidak behin (.ics)')}</button>`;
}
