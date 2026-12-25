import {official,clubPages} from './home.mjs';
import {media,teamArchive,viewer} from './club-archive.mjs';
import {documents,profile,school} from './club-profile.mjs';
import {campus,join,mail,members,shop,store} from './club-activities.mjs';
import {ArrowLeft,ArrowRight,ArrowUpRight,CalendarDays,ChevronRight,Files,GraduationCap,
  Handshake,Images,Landmark,Mail,Shirt,Ticket} from 'lucide';

export const labels={
  club:['Conoce Ointxe','Ezagutu Ointxe'],school:['Saskieskola','Saskieskola'],
  members:['Hazte socio','Egin zaitez bazkide'],shop:['Tienda','Denda'],
  archive:['Archivo fotográfico','Argazki artxiboa'],
  campus:['Campus de Navidad','Gabonetako kanpusa'],partners:['Patrocinadores','Babesleak'],
  docs:['Documentos','Dokumentuak']
};

const menuIcons={club:Landmark,school:GraduationCap,members:Ticket,shop:Shirt,archive:Images,
  campus:CalendarDays,partners:Handshake,docs:Files};

function partners({t,esc},sponsors){
  const blocks=[
    [t('Patrocinadores principales','Babesle nagusiak'),sponsors],
    [t('Patrocinadores oficiales','Laguntzaileak'),[
      ['aretxabaleta','Aretxabaletako Udala','https://www.aretxabaleta.eus/'],
      ['lingua','Mondragon Lingua','https://www.mondragonlingua.com/'],
      ['jma','JMA','https://www.jma.es/'],['goizper','Goizper','https://www.goizper.com/'],
      ['caixa','Fundación “la Caixa”','https://fundacionlacaixa.org/es/'],
      ['gipuzkoa','Gipuzkoa Kirolak','https://kirolak.gipuzkoa.eus/es/'],
      ['ondoan','Ondoan','https://www.ondoan.com/']
    ]],
    [t('Colaboradores','Kolaboratzaileak'),[
      ['hotel','Mondragon Hotela','https://www.mondragonhotela.com/'],
      ['kruce','Kruce','https://kruce.es/'],['iker','Iker Sukaldeak','https://www.ikersukaldeak.com/'],
      ['epele','Epele','https://epele.eus/'],['aritu','Aritu Ingeniaritza','https://aritu.com/'],
      ['abantail','Abantail','https://abantail.com/']
    ]],
    [t('Amigos','Lagunak'),[
      ['ion','Ion Merino Zerbitzuak','https://www.instagi.com/asociados/ion-merino-zerbitzuak-sl/'],
      ['aga','AGA','https://aga.es/'],['pando','Pando Errotuloak',t('https://www.pandoerrotuloak.es/','https://www.pandoerrotuloak.es/?lang=eu')],
      ['elektra','Grupo Elektra','https://grupoelektra.es/es']
    ]]
  ];
  return blocks.map(([title,items],i)=>`<section class="clubPartners"><h3>${title}</h3>
    <div class="infoLogos">${items.map(([id,name,url])=>`<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">
      <img src="${i?media('babesleak/'+id+'.webp'):'/img/partners/'+id+'.png'}" loading="lazy" alt="">
      <span>${esc(name)}</span></a>`).join('')}</div></section>`).join('');
}

export function clubPage(key,ctx,sponsors){
  const {t,esc,data,I}=ctx;
  if(!Object.hasOwn(labels,key))key='club';
  const email=(address,subject)=>[mail(address,subject),address];
  const signUp=[join,t('Preinscripción','Aurreinskripzioa')];
  const teams=['#equipos',t('Nuestros equipos','Gure taldeak')];
  const info={
    club:['harrobia',t('Jugamos en Arrasate desde 1968.','1968tik Arrasaten jokatzen dugu.'),
      t('Un club, una escuela, una familia. Desde Saskieskola hasta la alta competición, el baloncesto nos sirve para formar personas. La participación de las chicas marca nuestra historia y Ointxapeldunak abre la cancha a personas con distintas capacidades.',
        'Klub bat, eskola bat, familia bat. Saskieskolatik goi mailako lehiara, pertsonak hezteko bidea da guretzat saskibaloia. Nesken parte hartzeak gure ibilbidea markatu du, eta Ointxapeldunak taldeari esker gaitasun desberdinetako pertsonek elkarrekin jokatzen dute.'),
      [teams,['#noticia/ointxapeldunak','Ointxapeldunak'],email('ointxe@ointxe.eus','Ointxe')],profile],
    archive:['ointxapeldunak',t('Los equipos a lo largo de los años','Urtez urteko taldeak'),
      t('Estas fotos proceden de las galerías del club en euskera y castellano. Conservamos los nombres con los que se publicaron, aunque hayan cambiado las plantillas o los patrocinadores. Abre una categoría para ver sus fotos.',
        'Klubak euskaraz eta gaztelaniaz argitaratutako argazkiak bildu ditugu. Orduko izenak gorde ditugu, nahiz eta jokalariak edo babesleak aldatu. Zabaldu maila bakoitza argazkiak ikusteko.'),
      [teams,signUp],teamArchive],
    school:['eskola',t('Los primeros pasos en la cancha','Lehen urratsak kantxan'),
      t('En Saskieskola aprendemos a botar, pasar y tirar a través del juego. Para consultar grupos, plazas y horarios, indica el año de nacimiento al escribir al club.',
        'Saskieskolan, jolasaren bidez ikasten dugu baloia botatzen, pasatzen eta jaurtitzen. Taldeei, plazei eta ordutegiei buruz galdetzeko, adierazi jaiotza urtea klubari idaztean.'),
      [signUp,email('ointxe@ointxe.eus','Saskieskola')],school],
    members:['lf2',t('Tu abono para Ibarra','Ibarrarako zure abonua'),
      t('El abono incluye todos los partidos de casa de Smartlog Ointxe en Liga Femenina 2, en el polideportivo Ibarra de Aretxabaleta.',
        'Abonuarekin Smartlog Ointxek Emakumezkoen 2. Ligan etxean jokatzen dituen partida guztiak ikusi ahal izango dituzu Aretxabaletako Ibarra kiroldegian.'),[],members],
    shop:['smartlog',t('Viste los colores de Ointxe','Jantzi Ointxeren koloreak'),
      t('Elige el artículo para preparar tu pedido por correo. Indica la talla y la cantidad. La tienda confirmará el precio, la disponibilidad y la recogida.',
        'Aukeratu produktua eskaera posta elektronikoz prestatzeko. Adierazi neurria eta kopurua. Dendan baieztatuko dizkizute prezioa, eskuragarritasuna eta eskaera jasotzeko modua.'),
      [email(store,t('Pedido de ropa','Arropa eskaera'))],shop],
    campus:['campus','Musakola · Arrasate',
      t('Seis mañanas de tecnificación para mejorar el manejo del balón, las finalizaciones, el tiro y la toma de decisiones en el uno contra uno.',
        'Sei goiz, baloiaren kontrola, sarrerak, jaurtiketa eta buruz buruko jokaldietako erabakiak lantzeko.'),
      [],campus],
    partners:['ondoan',t('Quienes nos acompañan','Gurekin daudenak'),
      t('Gracias por apoyar al baloncesto de Arrasate desde la escuela hasta los equipos sénior. Para colaborar con el club, escríbenos.',
        'Eskerrik asko Arrasateko saskibaloiari laguntzeagatik, eskolatik senior taldeetaraino. Klubari lagundu nahi badiozu, idatzi guri.'),
      [email('ointxe@ointxe.eus',t('Colaborar con Ointxe','Ointxeri lagundu'))],partners],
    docs:['almeda',t('Documentos del club','Klubaren dokumentuak'),
      t('Aquí puedes consultar las normas de funcionamiento de Ointxe y los acuerdos del club para proteger a quienes juegan en él. Están dirigidos a las personas socias, deportistas, personal técnico y familias.',
        'Ointxeren funtzionamendu arauak eta jokalariak babesteko hartutako erabakiak kontsultatu ditzakezu hemen. Bazkideei, kirolariei, teknikariei eta familiei zuzenduta daude.'),[],documents]
  };
  const [cover,subtitle,body,actions,details]=info[key];
  const label=id=>t(...labels[id]);
  const action=([url,name],index)=>{
    const mail=url.startsWith('mailto:'),external=url.startsWith('https:');
    return `<a class="${index?'outline':'btn'}" href="${esc(url)}"${external?' target="_blank" rel="noopener noreferrer"':''}>
      ${mail?I(Mail,17):''}<span>${esc(name)}</span>${mail?'':I(external?ArrowUpRight:ArrowRight,17)}</a>`;
  };
  const season=key==='campus'||key==='members'?'2026/27':data.season;
  return `<article class="clubInfo">
    <a class="back" href="#inicio">${I(ArrowLeft,17)}${t('Inicio','Hasiera')}</a>
    <div class="infoCover art-${cover}"><img src="/img/home/${cover}.webp" alt=""><div><span class="leadKicker"><i></i> OINTXE · ${esc(season)}</span><h1>${label(key)}</h1></div></div>
    <div class="infoGrid">
      <section class="clubContent"><h2>${subtitle}</h2><p>${body}</p>
        ${actions.length?`<div class="clubActions">${actions.map(action).join('')}</div>`:''}
        ${details(ctx,sponsors)}
        ${key==='campus'?`<div class="clubActions">${action(email('ointxe@ointxe.eus',label(key)),1)}</div>`:''}
      </section>
      <div class="clubMenu" role="navigation" aria-label="${t('El club','Kluba')}">
        ${Object.keys(clubPages).map(id=>`<a href="${official(id)}"${id===key?' aria-current="page"':''}>
          ${I(menuIcons[id],19)}<span>${label(id)}</span>${I(ChevronRight,17)}</a>`).join('')}
      </div>
    </div>
    ${viewer(ctx)}
  </article>`;
}
