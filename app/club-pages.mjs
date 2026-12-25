import {picture} from './news.mjs';
import {official,clubPages} from './home.mjs';
import {ArrowLeft,ArrowRight,ArrowUpRight,CalendarDays,ChevronRight,Files,GraduationCap,
  Handshake,Landmark,Mail,Shirt,Ticket,Users} from 'lucide';

export const labels={
  club:['Conoce Ointxe','Ezagutu Ointxe'],school:['Saskieskola','Saskieskola'],
  members:['Hazte socio','Egin zaitez bazkide'],shop:['Tienda','Denda'],
  campus:['Campus de Navidad','Gabonetako kanpusa'],partners:['Patrocinadores','Babesleak'],
  docs:['Documentos','Dokumentuak']
};

const menuIcons={club:Landmark,school:GraduationCap,members:Ticket,shop:Shirt,
  campus:CalendarDays,partners:Handshake,docs:Files};

function details(key,{t,esc,data,tr,I},sponsors){
  if(key==='club'){
    const stats=[
      [Object.keys(data.teams).length,t('Equipos','Taldeak')],
      [data.games.length,t('Partidos','Partidak')],
      [data.games.filter(g=>g.score).length,t('Resultados','Emaitzak')]
    ];
    return `<dl class="clubFigures" aria-label="${esc(data.season)}">${stats.map(([value,name])=>
      `<div><dt>${name}</dt><dd>${value}</dd></div>`).join('')}</dl>`;
  }
  if(key==='campus'){
    const dates=t('21, 23, 24, 28, 29 y 30 de diciembre de 2026',
      '2026ko abenduaren 21, 23, 24, 28, 29 eta 30ean');
    return `<dl class="clubFacts">
      <div><dt>${I(CalendarDays,19)}${t('Fechas','Egunak')}</dt><dd>${dates}</dd></div>
      <div><dt>${I(Users,19)}${t('Participantes','Parte-hartzaileak')}</dt><dd>${t('Nacidos entre 2009 y 2018','2009tik 2018ra bitartean jaiotakoak')}</dd></div>
    </dl>`;
  }
  if(key==='members'&&data.season==='2026/27'){
    const price=[[t('General','Orokorra'),'50 €'],[t('Familias de jugadores de Ointxe','Ointxeko jokalarien familiak'),t('Un abono gratuito','Abonu bat doan')],['Saskieskola','40 €']];
    return `<dl class="clubPrices">${price.map(([k,v])=>`<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
  }
  const external=' target="_blank" rel="noopener noreferrer"';
  if(key==='partners')return `<div class="infoLogos">${sponsors.map(([id,name,url])=>
    `<a href="${esc(url)}"${external}><img src="/img/partners/${id}.png" alt="${esc(name)}"></a>`).join('')}</div>`;
  if(key==='docs'){
    const documents=Object.values(data.competitions).filter(c=>/^https:\/\//.test(c.url));
    return `<div class="clubDocs">${documents.map(c=>`<a href="${esc(c.url)}"${external}>
      <span>${esc(tr(c.name))}</span><small>${esc(c.organizer)}</small>${I(ArrowUpRight,18)}</a>`).join('')}</div>`;
  }
  return '';
}

export function clubPage(key,ctx,sponsors){
  const {t,esc,data,I}=ctx;
  if(!Object.hasOwn(labels,key))key='club';
  const email=(address,subject)=>['mailto:'+address+'?subject='+encodeURIComponent(subject),address];
  const info={
    club:['harrobia',t('Jugamos en Arrasate desde 1968.','1968tik Arrasaten jokatzen dugu.'),
      t('El camino empieza en Saskieskola. Continúa en la cantera y los equipos sénior, con Smartlog Ointxe en Liga Femenina 2. Ointxapeldunak abre la cancha al baloncesto inclusivo.',
        'Saskieskolan hasi eta harrobian zein senior taldeetan jarraitzen dugu, Smartlog Ointxe Emakumezkoen 2. Ligan dugula. Ointxapeldunak taldean saskibaloi inklusiboan aritzen gara.'),
      [['#equipos',t('Nuestros equipos','Gure taldeak')],['#noticia/ointxapeldunak','Ointxapeldunak'],email('ointxe@ointxe.eus','Ointxe')]],
    school:['eskola',t('Los primeros pasos en la cancha','Lehen urratsak kantxan'),
      t('En Saskieskola aprendemos a botar, pasar y tirar a través del juego. Para consultar grupos, plazas y horarios, indica el año de nacimiento al escribir al club.',
        'Saskieskolan baloia botatzen, pasatzen eta jaurtitzen ikasten dugu jolasaren bidez. Talde, plaza eta ordutegiei buruz galdetzeko, adierazi jaiotza urtea klubari idaztean.'),
      [['https://ointxe.playoffinformatica.com/preinscripcion/6/JOKALARIAK/',t('Preinscripción','Aurreinskripzioa')],email('ointxe@ointxe.eus','Saskieskola')]],
    members:['lf2',t('Tu abono para Ibarra','Ibarrarako zure abonua'),
      t('El abono incluye todos los partidos de casa de Liga Femenina 2 en Aretxabaleta. Escribe a administración para tramitar el alta o consultar tu modalidad.',
        'Abonuarekin Emakumezkoen 2. Ligako etxeko partida guztiak ikusi ahal izango dituzu Aretxabaletan. Idatzi administrazioari alta emateko edo zure modalitatea kontsultatzeko.'),
      [email('administrazioa@ointxe.eus',t('Abono Ointxe','Ointxeko abonua')),['#equipo/smartlog-lf2-2026',t('Partidos de LF2','LF2ko partidak')]]],
    shop:['smartlog',t('Viste los colores de Ointxe','Jantzi Ointxeren koloreak'),
      t('Los pedidos se gestionan por correo. Indica la prenda, la talla y la cantidad que buscas. Consulta la disponibilidad, el precio y la recogida con la tienda del club.',
        'Eskaerak posta elektronikoz egiten dira. Adierazi zer jantzi, neurri eta kopuru nahi dituzun. Galdetu klubeko dendan prezioari, izakinei eta jasotzeko aukerei buruz.'),
      [email('denda@ointxe.eus',t('Pedido de ropa','Arropa eskaera'))]],
    campus:['campus','Musakola · Arrasate',
      t('Seis jornadas en el polideportivo de Musakola para trabajar el manejo del balón, las finalizaciones, el tiro y la toma de decisiones en el uno contra uno.',
        'Sei saio egingo ditugu Musakola kiroldegian. Baloiaren kontrola, sarrerak, jaurtiketa eta buruz buruko jokaldietan erabakiak hartzea landuko ditugu.'),
      [email('ointxe@ointxe.eus',t(...labels.campus))]],
    partners:['ondoan',t('Quienes nos acompañan','Gurekin daudenak'),
      t('Gracias por apoyar al baloncesto de Arrasate desde la escuela hasta los equipos sénior.',
        'Eskerrik asko Arrasateko saskibaloiari laguntzeagatik, eskolatik senior taldeetaraino.'),
      [email('ointxe@ointxe.eus',t('Colaborar con Ointxe','Ointxeri lagundu'))]],
    docs:['eskola',t('Bases de competición','Lehiaketa arauak'),
      t('Consulta las bases oficiales de cada competición. En Clasificaciones encontrarás el resumen de las fases y los cruces de cada equipo.',
        'Kontsultatu lehiaketa bakoitzeko arau ofizialak. Sailkapenetan, talde bakoitzaren faseen eta kanporaketen laburpena aurkituko duzu.'),
      [['#clasificaciones',t('Clasificaciones y fases','Sailkapenak eta faseak')]]]
  };
  const [photo,subtitle,body,actions]=info[key];
  const label=id=>t(...labels[id]);
  const action=([url,name],index)=>{
    const mail=url.startsWith('mailto:'),external=url.startsWith('https:');
    return `<a class="${index?'outline':'btn'}" href="${esc(url)}"${external?' target="_blank" rel="noopener noreferrer"':''}>
      ${mail?I(Mail,17):''}<span>${esc(name)}</span>${mail?'':I(external?ArrowUpRight:ArrowRight,17)}</a>`;
  };
  return `<article class="clubInfo">
    <a class="back" href="#inicio">${I(ArrowLeft,17)}${t('Inicio','Hasiera')}</a>
    <div class="infoCover art-${photo}"><img src="${picture(photo)}" alt=""><div><span class="leadKicker"><i></i> OINTXE · ${esc(data.season)}</span><h1>${label(key)}</h1></div></div>
    <div class="infoGrid">
      <section class="clubContent"><h2>${subtitle}</h2><p>${body}</p>
        ${details(key,ctx,sponsors)}
        <div class="clubActions">${actions.map(action).join('')}</div>
      </section>
      <div class="clubMenu" role="navigation" aria-label="${t('El club','Kluba')}">
        ${Object.keys(clubPages).map(id=>`<a href="${official(id)}"${id===key?' aria-current="page"':''}>
          ${I(menuIcons[id],19)}<span>${label(id)}</span>${I(ChevronRight,17)}</a>`).join('')}
      </div>
    </div>
  </article>`;
}
