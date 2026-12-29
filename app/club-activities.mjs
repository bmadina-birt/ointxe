import {ArrowUpRight,CalendarDays,Clock,Mail,MapPin,Phone,Shirt,Users} from 'lucide';
import {title} from './domain.mjs';
import {media,photo,gallery} from './club-archive.mjs';
import {themes} from './club-profile.mjs';
import {seed} from './club-seed.mjs';
import {madridTime} from './news.mjs';

export const join=seed.school.registration,campusForm=seed.campus.registration;
const maps='https://www.google.com/maps/search/?api=1&query=';
export const mail=(email,subject,body='')=>'mailto:'+email+'?subject='+encodeURIComponent(subject)+(body?'&body='+encodeURIComponent(body):'');
const external='target="_blank" rel="noopener noreferrer"';
export const registrationOpen=({page,now})=>page.open&&(!page.until||page.until>=now+'T'+madridTime().slice(11));

export function campus(ctx){
  const {t,I,esc,local,page:p}=ctx;
  const facts=[
    [CalendarDays,t('Fechas','Egunak'),local(p.dates)],
    [Clock,t('Horario','Ordutegia'),esc(p.time)],
    [MapPin,t('Lugar','Lekua'),`<a class="textlink" ${external} href="${maps}${encodeURIComponent(t(...p.venue))}">${local(p.venue)} ${I(ArrowUpRight,16)}</a>`],
    [Users,t('Participantes','Parte-hartzaileak'),local(p.ages)],
    [Shirt,t('Equipación','Ekipazioa'),local(p.kit)]
  ];
  return `<dl class="clubFacts">${facts.map(([icon,k,v])=>`<div><dt>${I(icon,18)}${k}</dt><dd>${v}</dd></div>`).join('')}</dl>
    <dl class="clubRates"><div><dt>${t('Campus completo','Kanpus osoa')}</dt><dd>${esc(p.full)} €</dd></div><div><dt>${t('Días sueltos','Egun solteak')}</dt><dd>${esc(p.daily)} € <small>${t('por día','eguneko')}</small></dd></div></dl>
    <p>${local(p.terms)}</p>
    <div class="clubActions">
    ${registrationOpen(ctx)?`<a class="btn" href="${esc(p.registration)}" ${external}>${t('Formulario de inscripción','Izena emateko inprimakia')} ${I(ArrowUpRight,17)}</a>`:''}
    <a class="outline" href="tel:${p.phone.startsWith('+')?'':'+34'}${p.phone.replace(/[^+\d]/g,'')}">${I(Phone,17)} ${esc(p.phone)}</a>
    <a class="outline" href="${esc(mail(p.email,t(...p.title)))}">${I(Mail,17)}${esc(p.email)}</a></div>
    ${registrationOpen(ctx)?'':`<p>${t('Inscripción cerrada. Contacta con el club para otras convocatorias.','Izen-ematea itxita dago. Hurrengo deialdien berri izateko, jarri harremanetan klubarekin.')}</p>`}
    <h3>${t('Del ejercicio al partido','Ariketatik partidara')}</h3>
    <p>${local(p.program)}</p><p class="clubFormats">${esc(p.formats)}</p>
    ${themes(ctx,p.activities.map(a=>[local(a.title),local(a.body)]))}
    ${p.poster?`<div class="campusPoster" data-album>${photo(ctx,p.poster,t(...p.title))}
      <div><h4>${t('Cartel del campus','Kanpusaren kartela')}</h4>
      <p>${t('Amplía el cartel para ver el programa o compartirlo con tu equipo.','Handitu kartela, egitaraua ikusteko edo taldekideekin partekatzeko.')}</p>
      <a class="textlink" href="${media(p.poster)}" download>${t('Descargar cartel','Deskargatu kartela')}</a></div>
    </div>`:''}
    ${p.photos.length?`<h3>${local(p.album)}</h3>${gallery(ctx,p.photos.map(r=>[r.image,t(...r.title)]))}`:''}`;
}

export function members(ctx){
  const {data,t,now,shortDay,I,esc,status,local,page:p}=ctx;
  const text=t('Hola, me gustaría solicitar el abono de Ointxe para '+p.season+'.\n\nModalidad\nNombre y apellidos\nMóvil\n\n¿Podéis indicarme cómo facilitar el resto de datos del alta de forma segura?\nGracias.',
    'Kaixo, '+p.season+' denboraldirako Ointxeko abonua eskatu nahi dut.\n\nAbonu mota\nIzen-abizenak\nMugikorra\n\nNola eman ditzaket gainerako datuak modu seguruan?\nEskerrik asko.');
  const contact=p.registration||mail(p.email,t('Solicitud de abono','Abonu eskaera')+' · '+p.season,text);
  const games=data.games.filter(g=>g.id.startsWith('feb-')&&g.homeId&&!g.archived&&g.status!=='cancelled');
  const next=games.find(g=>!g.score&&g.day>=now&&g.status!=='postponed'&&g.status!=='suspended');
  return `<h3>${t('Abonos de temporada','Denboraldiko abonuak')} · ${esc(p.season)}</h3>
    <dl class="clubPrices">${p.rates.map(r=>`<div><dt>${local(r.title)}</dt><dd>${local(r.value)}</dd></div>`).join('')}</dl>
    <div class="clubActions">
      ${registrationOpen(ctx)?`<a class="btn" href="${esc(contact)}" ${p.registration?external:''}>${I(p.registration?ArrowUpRight:Mail,17)}${t('Solicitar abono','Eskatu abonua')}</a>`:t('Solicitudes cerradas','Eskaerak itxita')}
      <a class="outline" href="mailto:${esc(p.email)}">${esc(p.email)}</a>
    </div>
    <h3>${t('Cómo conseguir tu abono','Nola lortu abonua')}</h3>
    <ol class="clubSteps">${p.steps.map(r=>`<li>${local(r.body)}</li>`).join('')}</ol>
    ${p.video?`<div class="clubCampaign">
      <video playsinline controls preload="none" poster="${media('bazkide/portada.webp')}" aria-label="${t('Mensaje de las jugadoras de LF2','LF2ko jokalarien mezua')}" src="${media('bazkide/ibarra-2026.mp4')}"></video>
      <div><h4>${local(p.videoTitle)}</h4><p>${local(p.videoText)}</p>
      <a href="${media('bazkide/ibarra-2026.mp4')}" ${external} class="textlink">${t('Ver vídeo','Ikusi bideoa')} · 0:34 ${I(ArrowUpRight,15)}</a>
      <a class="campaignSponsor" href="${esc(p.sponsorLink)}" ${external}>${t('Patrocinador','Babeslea')} · ${esc(p.sponsor)}</a></div>
    </div>`:''}
    <h3>${t('Partidos en casa','Etxeko partidak')} · ${esc(data.season)}</h3>
    <p>${t('Los horarios pueden cambiar. Abre el partido para consultar la hora y la pista actualizadas.',
      'Ordutegiak alda daitezke. Ireki partida eguneratutako ordua eta kantxa ikusteko.')}</p>
    <div class="clubActions"><a class="outline" href="${maps}${encodeURIComponent(p.venue)}" ${external}>${I(MapPin,16)}${t('Cómo llegar a Ibarra','Nola iritsi Ibarrara')}</a>
      <a href="#equipo/${esc(games[0]?.homeId||'smartlog-lf2-2026')}" class="outline">${t('Todos los partidos de LF2','LF2ko partida guztiak')}</a></div>
    <div class="clubFixtures">${games.map(g=>`<a href="#partido/${esc(g.id)}" class="${g===next?'clubNext':g.score?'clubPast':''}">
      <time datetime="${g.day}">${esc(shortDay(g.day))}</time>
      <span>${g===next?`<small>${t('Próximo','Hurrengoa')}</small>`:''}${esc(title(g.away))}</span>
      <strong>${g.score?g.score.join('–'):esc(status(g))}</strong></a>`).join('')}</div>`;
}

export function shop(ctx){
  const {I,t,esc,local,page:p}=ctx;
  return `<div class="clubProducts" data-album>${p.products.filter(x=>x.availability!=='hidden').map(r=>{
    const name=t(...r.title);
    const draft=t('Hola, me gustaría pedir','Kaixo, hau eskatu nahi nuke')+'\n\n'+name+'\n'+
      (r.size?t('Talla','Neurria')+'\n':'')+t('Cantidad\n\n¿Me confirmáis disponibilidad y recogida? Gracias.','Kopurua\n\nBaduzue halakorik? Noiz eta non jaso dezaket? Eskerrik asko.');
    return `<section>${photo(ctx,r.image,name)}<div>
      <h3>${esc(name)}<span>${esc(r.price.replace('.',','))} €</span></h3><p>${local(r.details).replaceAll('\n','<br>')}</p>
      ${r.availability==='in'?`<a class="outline" href="${esc(mail(p.email,'Ointxe · '+name,draft))}">${I(Mail,16)}${t('Pedir por correo','Eskatu postaz')}</a>`:
        `<strong class="tag">${t('Agotado','Agortuta')}</strong>`}</div></section>`;
  }).join('')}</div>
  ${p.kits.length?`<h3>${t('Equipaciones de archivo','Artxiboko ekipazioak')}</h3>
  <p>${local(p.kitNote)}</p><div class="clubKits" data-album>
    ${p.kits.map(r=>photo(ctx,r.image,t(...r.title))).join('')}
  </div>`:''}`;
}
