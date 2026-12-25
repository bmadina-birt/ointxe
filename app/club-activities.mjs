import {ArrowUpRight,CalendarDays,Clock,Mail,MapPin,Phone,Shirt,Users} from 'lucide';
import {title} from './domain.mjs';
import {media,photo,gallery} from './club-archive.mjs';
import {themes} from './club-profile.mjs';

export const join='https://ointxe.playoffinformatica.com/preinscripcion/6/JOKALARIAK/';
export const campusForm='https://docs.google.com/forms/d/e/1FAIpQLSeXFAMMj0xWwxweIYqFyrsnQ52-geE9i6B1_bxnswbkcbHqfw/viewform';
const maps='https://www.google.com/maps/search/?api=1&query=';
export const admin='administrazioa@ointxe.eus';
export const store='denda@ointxe.eus';
export const mail=(email,subject,body='')=>'mailto:'+email+'?subject='+encodeURIComponent(subject)+(body?'&body='+encodeURIComponent(body):'');
const external='target="_blank" rel="noopener noreferrer"';

export function campus(ctx){
  const {t,I,now}=ctx;
  const ended=now>'2026-12-30';
  const facts=[
    [CalendarDays,t('Fechas','Egunak'),t('21, 23, 24, 28, 29 y 30 de diciembre de 2026','2026ko abenduaren 21, 23, 24, 28, 29 eta 30ean')],
    [Clock,t('Horario','Ordutegia'),'09:30–13:00'],
    [MapPin,t('Lugar','Lekua'),`<a class="textlink" ${external} href="${maps}Musakola+kiroldegia+Arrasate">${t('Polideportivo Musakola','Musakola kiroldegia')} · Arrasate ${I(ArrowUpRight,16)}</a>`],
    [Users,t('Participantes','Parte-hartzaileak'),t('Nacidos entre 2009 y 2018, ambos incluidos','2009tik 2018ra bitartean jaiotakoak, biak barne')],
    [Shirt,t('Equipación','Ekipazioa'),t('Camiseta técnica incluida','Kamiseta teknikoa barne')]
  ];
  return `<dl class="clubFacts">${facts.map(([icon,k,v])=>`<div><dt>${I(icon,18)}${k}</dt><dd>${v}</dd></div>`).join('')}</dl>
    <dl class="clubRates"><div><dt>${t('Campus completo','Kanpus osoa')}</dt><dd>75 €</dd></div><div><dt>${t('Días sueltos','Egun solteak')}</dt><dd>20 € <small>${t('por día','eguneko')}</small></dd></div></dl>
    <p>${t('Las plazas son limitadas. La talla de la camiseta se garantiza para las inscripciones anteriores al 2 de diciembre. A partir de esa fecha depende de las existencias.',
      'Plaza kopurua mugatua da. Abenduaren 2a baino lehen izena eman dutenei bermatzen zaie kamisetaren neurria. Hortik aurrera, geratzen diren neurrien artean aukeratu beharko da.')}</p>
    <div class="clubActions">
    ${ended?'':`<a class="btn" href="${campusForm}" ${external}>${t('Formulario de inscripción','Izena emateko inprimakia')} ${I(ArrowUpRight,17)}</a>`}
    <a class="outline" href="tel:+34653014860">${I(Phone,17)} 653 014 860</a>
    <a class="outline" href="${mail(admin,'Ointxe · Campus 2026')}">${I(Mail,17)}${admin}</a></div>
    ${ended?`<p>${t('La edición de 2026 ha terminado. Contacta con el club para otras convocatorias.','2026ko kanpusa amaitu da. Hurrengo deialdien berri izateko, jarri harremanetan klubarekin.')}</p>`:''}
    <h3>${t('Del ejercicio al partido','Ariketatik partidara')}</h3>
    <p>${t('En grupos reducidos por edad y nivel de desarrollo, ajustamos la carga de trabajo y llevamos cada gesto técnico a situaciones reales de juego.',
      'Adinaren eta garapen mailaren arabera osatutako talde txikietan, lan karga egokitu eta landutako keinu teknikoak benetako joko egoeretan erabiltzen ditugu.')}</p>
    <p class="clubFormats">1×0 · 1×1 · 2×2 · 3×3 · 4×4</p>
    ${themes(ctx,[
      [t('Control de balón','Baloiaren kontrola'),t('Cambios de mano y de ritmo para superar a la defensa.','Esku eta erritmo aldaketak, defentsa gainditzeko.')],
      [t('Finalizaciones','Saskirako sarrerak'),t('Recursos cerca del aro para aprovechar una ventaja.','Saski azpian abantaila baliatzeko aukerak.')],
      [t('Tiro','Jaurtiketa'),t('Mecánica, rapidez de ejecución y acierto en movimiento.','Mekanika, exekuzio azkarra eta mugimenduan asmatzea.')],
      [t('Uno contra uno','Bat baten aurka'),t('Lectura del juego, ocupación de espacios y toma de decisiones.','Jokoa irakurtzea, espazioak betetzea eta erabakiak hartzea.')]
    ])}
    <div class="campusPoster" data-album>${photo(ctx,'kanpusa/2026-kartela',t('Cartel del campus 2026','2026ko kanpusaren kartela'))}
      <div><h4>${t('Cartel del campus de Navidad','Gabonetako kanpusaren kartela')}</h4>
      <p>${t('Amplía el cartel para ver el programa o compartirlo con tu equipo.','Handitu kartela, egitaraua ikusteko edo taldekideekin partekatzeko.')}</p>
      <a class="textlink" href="${media('kanpusa/2026-kartela.webp')}" download>${t('Descargar cartel','Deskargatu kartela')}</a></div>
    </div>
    <h3>${t('Así fue el campus de 2025','Horrela bizi izan genuen 2025eko kanpusa')}</h3>
    ${gallery(ctx,[t('Entrenamiento de tiro','Jaurtiketa entrenamendua'),t('El equipo','Taldea'),t('Los más pequeños','Txikienak'),t('En la grada','Harmailetan'),t('Entrega de premios','Sari banaketa'),t('Jugadores del campus','Kanpuseko jokalariak')].map((s,i)=>['kanpusa/2025-'+(i+1),s]))}`;
}

export function members(ctx){
  const {data,t,now,shortDay,I,esc,status}=ctx;
  const rates=[[t('General','Orokorra'),'50 €'],[t('Familias de jugadores y jugadoras de Ointxe','Ointxeko jokalarien familiak'),t('Un abono gratuito','Abonu bat doan')],[t('Familias de Saskieskola','Saskieskolako familiak'),'40 €']];
  // El correo abre una solicitud. Ningún dato bancario se introduce ni se almacena en la web.
  const text=t('Hola, me gustaría solicitar el abono de Ointxe para 2026/27.\n\nModalidad (general, familia de Ointxe o Saskieskola)\nNombre y apellidos\nMóvil\n\n¿Podéis indicarme cómo facilitar el resto de datos del alta de forma segura?\nGracias.',
    'Kaixo, 2026/27 denboraldirako Ointxeko abonua eskatu nahi dut.\n\nAbonu mota (orokorra, Ointxeko familia edo Saskieskola)\nIzen-abizenak\nMugikorra\n\nNola eman ditzaket gainerako datuak modu seguruan?\nEskerrik asko.');
  const contact=mail(admin,t('Solicitud de abono','Abonu eskaera')+' · 2026/27',text);
  const games=data.games.filter(g=>g.id.startsWith('feb-')&&g.homeId&&!g.archived&&g.status!=='cancelled');
  const next=games.find(g=>!g.score&&g.day>=now&&g.status!=='postponed'&&g.status!=='suspended');
  return `<h3>${t('Abonos de temporada','Denboraldiko abonuak')} · 2026/27</h3>
    <dl class="clubPrices">${rates.map(([k,v])=>`<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>
    <div class="clubActions">
      ${data.season==='2026/27'?`<a class="btn" href="${esc(contact)}">${I(Mail,17)}${t('Solicitar abono','Eskatu abonua')}</a>`:''}
      <a class="outline" href="mailto:${admin}">${admin}</a>
    </div>
    <h3>${t('Cómo conseguir tu abono','Nola lortu abonua')}</h3>
    <ol class="clubSteps">
      <li>${t('Abre la solicitud de correo, elige la modalidad e indica tu nombre y un teléfono de contacto.',
      'Ireki eskaera posta elektronikoan, aukeratu abonu mota eta adierazi izen-abizenak eta telefonoa.')}</li>
      <li>${t('Para completar el alta se solicitan nombre y apellidos, fecha de nacimiento, DNI, IBAN y móvil. Acuerda con administración cómo facilitar los datos de forma segura. Solo se usarán para gestionar el alta.',
      'Alta egiteko, izen-abizenak, jaiotze-data, NANa, IBANa eta mugikorraren zenbakia eskatzen dira. Adostu administrazioarekin datuak modu seguruan emateko bidea. Bazkidetza kudeatzeko bakarrik erabiliko dira.')}</li>
      <li>${t('Recibe tu abono y ven a animar a Smartlog Ointxe a Ibarra.','Jaso abonua eta etorri Ibarrara Smartlog Ointxe animatzera.')}</li>
    </ol>
    <div class="clubCampaign">
      <video playsinline controls preload="none" poster="${media('bazkide/portada.webp')}" aria-label="${t('Mensaje de las jugadoras de LF2','LF2ko jokalarien mezua')}" src="${media('bazkide/ibarra-2026.mp4')}"></video>
      <div><h4>${t('Las jugadoras te esperan en Ibarra','Jokalariak zure zain daude Ibarran')}</h4>
      <p>${t('El equipo de Liga Femenina 2 invita a toda la afición a llenar la grada de Aretxabaleta en cada partido. ¡Aupa marea morada!',
      'Emakumezkoen 2. Ligako jokalariek Aretxabaletako harmailak partida guztietan betetzera gonbidatu dituzte zaleak. Aupa marea morea!')}</p>
      <a href="${media('bazkide/ibarra-2026.mp4')}" ${external} class="textlink">${t('Ver vídeo','Ikusi bideoa')} · 0:34 ${I(ArrowUpRight,15)}</a>
      <a class="campaignSponsor" href="https://smartlog-group.com/" ${external}>${t('Patrocinador','Babeslea')} · Smartlog</a></div>
    </div>
    <h3>${t('Partidos en casa','Etxeko partidak')} · ${esc(data.season)}</h3>
    <p>${t('Los horarios pueden cambiar. Abre el partido para consultar la hora y la pista actualizadas.',
      'Ordutegiak alda daitezke. Ireki partida eguneratutako ordua eta kantxa ikusteko.')}</p>
    <div class="clubActions"><a class="outline" href="${maps}Ibarra+kiroldegia+Aretxabaleta" ${external}>${I(MapPin,16)}${t('Cómo llegar a Ibarra','Nola iritsi Ibarrara')}</a>
      <a href="#equipo/smartlog-lf2-2026" class="outline">${t('Todos los partidos de LF2','LF2ko partida guztiak')}</a></div>
    <div class="clubFixtures">${games.map(g=>`<a href="#partido/${esc(g.id)}" class="${g===next?'clubNext':g.score?'clubPast':''}">
      <time datetime="${g.day}">${esc(shortDay(g.day))}</time>
      <span>${g===next?`<small>${t('Próximo','Hurrengoa')}</small>`:''}${esc(title(g.away))}</span>
      <strong>${g.score?g.score.join('–'):esc(status(g))}</strong></a>`).join('')}</div>`;
}

export function shop(ctx){
  const {I,t,esc}=ctx;
  const sizes=(kids,adults)=>t('Infantil','Haurrak')+' · '+kids+'<br>'+t('Adultos','Helduak')+' · '+adults;
  const products=[
    ['parka',t('Parka negra','Parka beltza'),45,sizes('4, 6, 8, 10, 12, 14, 16','S, M, L, XL, 2XL, 3XL')],
    ['sudadera',t('Sudadera gris','Sudadera grisa'),35,sizes('3/4, 5/6, 7/8, 9/10, 11/12','XS, S, M, L, XL, 2XL, 3XL, 4XL')],
    ['galtzerdiak',t('Calcetines negros','Galtzerdi beltzak'),15,'SX (31–34) · M (35–38)<br>L (39–42) · XL (43–47)'],
    ['motxila',t('Mochila negra','Motxila beltza'),30,t('Consulta la disponibilidad con la tienda.','Galdetu dendan motxilarik badagoen.')]
  ];
  return `<div class="clubProducts" data-album>${products.map(([id,name,price,details])=>{
    const draft=t('Hola, me gustaría pedir','Kaixo, hau eskatu nahi nuke')+'\n\n'+name+'\n'+
      (id==='motxila'?'':t('Talla','Neurria')+'\n')+t('Cantidad\n\n¿Me confirmáis disponibilidad y recogida? Gracias.','Kopurua\n\nBaduzue halakorik? Noiz eta non jaso dezaket? Eskerrik asko.');
    return `<section>${photo(ctx,'denda/'+id,name)}<div>
      <h3>${name}<span>${price} €</span></h3><p>${details}</p>
      <a class="outline" href="${esc(mail(store,'Ointxe · '+name,draft))}">${I(Mail,16)}${t('Pedir por correo','Eskatu postaz')}</a></div></section>`;
  }).join('')}</div>
  <h3>${t('Equipaciones de archivo','Artxiboko ekipazioak')}</h3>
  <p>${t('Camisetas y pantalones que hemos vestido en otras temporadas. Para consultar la equipación actual, escribe a la tienda.',
    'Beste denboraldi batzuetan erabilitako kamisetak eta galtzak. Aurtengo ekipazioari buruz galdetzeko, idatzi dendara.')}</p>
  <div class="clubKits" data-album>
    ${photo(ctx,'denda/morea',t('Equipación morada','Ekipazio morea'))}
    ${photo(ctx,'denda/zuria',t('Equipación blanca','Ekipazio zuria'))}
  </div>`;
}
