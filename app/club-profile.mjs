import {ArrowUpRight,Download} from 'lucide';
import {orderedTeams} from './team-order.mjs';
import {media,photo,gallery} from './club-archive.mjs';

const history=[
  ['1966',
    'La Asociación Juventud Deportiva de Mondragón, impulsada por José María Arizmendiarrieta, encarga a Jon Basurko poner en marcha la sección de baloncesto.',
    'Jose Maria Arizmendiarrietaren babesarekin sortutako Arrasateko Kirol Gazteria Elkarteak saskibaloi saila martxan jartzeko ardura eman zion Jon Basurkori.'],
  ['1968',
    'El frontón de Iturripe acoge el primer partido oficial de baloncesto de Arrasate. Ointxe gana por un punto al Txangurro Iturriotz de Donostia (51–50).',
    'Iturripeko pilotalekuan jokatu zen Arrasateko lehen saskibaloi partida ofiziala. Ointxek puntu bakarraz irabazi zion Donostiako Txangurro Iturriotzi (51–50).'],
  ['1977–1990',
    'Abre el polideportivo de Musakola, el equipo masculino sube a Segunda División Nacional y se forman los primeros equipos femeninos.',
    'Musakola kiroldegia zabaldu zuten, mutilen taldea Espainiako Bigarren Mailara igo zen eta nesken lehen taldeak sortu ziren.'],
  ['1994–1997',
    'Tras la fase de ascenso en Portas llegan tres temporadas en la Liga EBA. Los partidos se trasladan al polideportivo de Iturripe. En la fase de ascenso a la ACB, Ointxe se mide a Valencia, Fuenlabrada y Huelva.',
    'Portasen igoera fasea jokatu ondoren, hiru denboraldi egin zituen Ointxek EBA Ligan. Etxeko partidak Iturripe kiroldegian jokatzen hasi ziren. ACBra igotzeko fasean Valentzia, Fuenlabrada eta Huelva izan zituzten aurkari.'],
  ['1997–2007',
    'Una nueva directiva toma el relevo. La estructura femenina pasa a Eskoriatza y varios equipos de cantera llegan a la Liga Vasca.',
    'Zuzendaritza batzorde berriak hartu zuen lekukoa. Nesken egitura Eskoriatzara eraman zuten eta harrobiko hainbat talde Euskal Ligara igo ziren.'],
  ['2007–2014',
    'El club consigue el ascenso a EBA, renuncia a la plaza y centra sus esfuerzos en reforzar la cantera.',
    'EBAra igotzea lortu arren, Ointxek uko egin zion plazari eta harrobia indartzeari ekin zion.'],
  ['2014–2020',
    'El equipo masculino se consolida en EBA. Nace Saskieskola y las chicas vuelven a tener equipos en Arrasate. En 2016, el infantil femenino disputa el Campeonato de España.',
    'Gizonen taldea EBAn finkatu zen. Saskieskola sortu zen eta neskek berriro izan zuten Arrasaten jokatzeko aukera. 2016an, nesken haur taldeak Espainiako Txapelketa jokatu zuen.'],
  ['2021',
    'El equipo masculino mantiene su trayectoria en EBA. En esta etapa logra un ascenso a LEB Plata que no llega a materializarse y disputa una fase de ascenso en Salou. La cantera sigue presente en las ligas vascas.',
    'Gizonen taldeak EBAn jarraitu zuen. Urte haietan Zilarrezko LEBera igotzea lortu zuen, baina ezin izan zuen maila horretan jokatu. Saloun ere igoera fasea jokatu zuen. Harrobiko taldeek Euskal Ligetan jarraitu zuten.'],
  ['2024',
    'El equipo femenino consigue en Granada el ascenso a Liga Femenina 2 y debuta en la categoría en 2024/25. Ese mismo año nace Ointxapeldunak, el equipo de baloncesto inclusivo.',
    'Emakumeen taldeak Granadan lortu zuen Emakumezkoen 2. Ligara igotzea. 2024/25ean jokatu zuen lehen denboraldia maila horretan. 2024an sortu zen Ointxapeldunak saskibaloi inklusiboko taldea ere.']
];

export function themes(ctx,items){
  return `<div class="clubThemes">${items.map(([name,description])=>
    `<section><h4>${name}</h4><p>${description}</p></section>`).join('')}</div>`;
}

export function profile(ctx){
  const {data,t,esc}=ctx;
  const stats=[
    [Object.keys(data.teams).length,t('Equipos','Taldeak')],
    [data.games.length,t('Partidos','Partidak')],
    [data.games.filter(g=>g.score).length,t('Resultados','Emaitzak')]
  ];
  const pillars=[
    [1,t('Inclusión','Inklusioa'),
      t('Ointxapeldunak fue una iniciativa pionera en nuestra comarca. En el equipo comparten cancha personas con distintas capacidades. Cada pase es una oportunidad para participar, competir y hacer amistades.',
        'Ointxapeldunak eskualdeko lehen ekimenetako bat izan zen saskibaloi inklusiboan. Gaitasun desberdinetako pertsonek elkarrekin jokatzen dute. Pase bakoitza parte hartzeko, lehiatzeko eta lagunak egiteko aukera da.')],
    [2,t('Alto rendimiento','Goi mailako lehia'),
      t('Los equipos sénior femeninos y masculinos han competido a escala estatal. Hoy Smartlog Ointxe juega en Liga Femenina 2 y varios equipos compiten en las ligas vascas. Ointxe también es un referente en Euskadi en el 3×3 de élite.',
        'Emakumeen eta gizonen senior taldeak estatuko ligetan aritu dira. Gaur egun, Smartlog Ointxek Emakumezkoen 2. Ligan jokatzen du eta hainbat taldek Euskal Ligetan. Ointxe erreferentea da Euskadin eliteko 3×3an ere.')],
    [3,t('Cantera','Harrobia'),
      t('Desde los primeros entrenamientos en Saskieskola hasta sénior, chicas y chicos pueden completar su formación en el club. Aprender a jugar incluye cuidar a quien tenemos al lado y asumir responsabilidades en el equipo.',
        'Saskieskolako lehen entrenamenduetatik senior mailara arteko ibilbide osoa egin dezakete neska-mutilek klubean. Jokatzen ikastearekin batera, taldekideak zaintzen eta ardurak hartzen ikasten dute.')]
  ];
  return `<h3>${t('La temporada','Denboraldia')} · ${esc(data.season)}</h3>
    <dl class="clubFigures" aria-label="${esc(data.season)}">${stats.map(([value,name])=>
      `<div><dt>${name}</dt><dd>${value}</dd></div>`).join('')}</dl>
    <div class="clubPillars" data-album>${pillars.map(([i,title,text])=>`<section>
      ${photo(ctx,'kluba/'+i,title)}<div><h4>${title}</h4><p>${text}</p></div></section>`).join('')}</div>
    <details class="clubRecord"><summary>${t('El club en cifras · Archivo','Kluba zenbakitan · Artxiboa')}</summary>
      <p>${t('En su presentación institucional, Ointxe recogía 301 licencias, el 60 % femeninas, y 22 equipos, 13 femeninos y 9 masculinos. A ellos se sumaban las veteranas y el equipo inclusivo. Son cifras de archivo sin temporada indicada. El recuento de arriba se actualiza con el calendario de competición.',
      'Klubaren aurkezpenean 301 lizentzia jaso ziren, horien % 60 emakumezkoenak. 22 talde ziren guztira, emakumezkoen 13 eta gizonezkoen 9. Horiez gain, emakume beteranoen taldea eta talde inklusiboa zeuden. Artxiboko datuek ez dute denboraldia zehazten. Goiko kopuruak lehiaketako egutegiarekin eguneratzen dira.')}</p>
    </details>
    <h3>${t('Historia de Ointxe','Ointxeren historia')}</h3>
    <ol class="clubHistory">${history.map(([year,es,eu])=>`<li><strong>${year}</strong><p>${t(es,eu)}</p></li>`).join('')}</ol>`;
}

export function school(ctx){
  const {t}=ctx;
  return `<h3>${t('Lo que aprendemos en equipo','Taldean ikasten duguna')}</h3>${themes(ctx,[
    [t('Compromiso','Konpromisoa'),t('Asistir a los entrenamientos, esforzarnos cada día y respetar los objetivos que fijamos entre todos.', 'Entrenamenduetara etortzea, egunero ahalegina egitea eta elkarrekin adostutako helburuak errespetatzea.')],
    [t('Formación integral','Heziketa integrala'),t('La técnica se entrena junto con la responsabilidad, la solidaridad y la confianza en las propias capacidades.', 'Teknika lantzeaz gain, arduraz jokatzen, elkarri laguntzen eta geure buruarengan konfiantza izaten ikasten dugu.')],
    [t('Trabajo en equipo','Talde lana'),t('Pasar a quien está libre, compartir el balón y confiar en las decisiones de los demás es parte de nuestra forma de jugar.', 'Bakarrik dagoenari baloia pasatzea, baloia partekatzea eta taldekideen erabakietan konfiantza izatea dira gure jokatzeko moduaren oinarriak.')],
    [t('Sentido de pertenencia','Ointxeko kide izatea'),t('Queremos que cada familia encuentre su lugar en Ointxe y que quienes empiezan en la escuela quieran seguir creciendo con el club.', 'Familia bakoitzak Ointxen bere lekua aurkitzea nahi dugu, eta eskolan hasten direnek klubean hazten jarraitzeko gogoa izatea.')]
  ])}
  ${gallery(ctx,[['eskola/1',t('Entrada a canasta','Saskirako sarrera')],['eskola/2',t('Trabajo con balón','Baloiarekin lanean')],['eskola/3',t('El grupo de Saskieskola','Saskieskolako taldea')]])}`;
}

export function documents(ctx){
  const {data,t,I,tr,esc}=ctx;
  const items=[
    ['lopivi',t('Protección de la infancia y la adolescencia','Haurren eta nerabeen babesa'),
      t('Protocolo LOPIVI · Aprobado por la Junta Directiva','LOPIVI protokoloa · Zuzendaritza Batzordeak onartua'),
      t('Ointxe quiere que niñas, niños y adolescentes disfruten de un entorno seguro, saludable y respetuoso. El protocolo, elaborado en el marco de la Ley Orgánica 8/2021, recoge los principios del club, los tipos de violencia y cómo prevenirlos, detectar señales y actuar.',
        'Haurrek eta nerabeek ingurune seguru, osasungarri eta errespetuzkoan jokatzea nahi du Ointxek. 8/2021 Lege Organikoaren esparruan osatutako protokoloak klubaren printzipioak, indarkeria motak eta horiek prebenitzeko, garaiz antzemateko eta esku hartzeko jarraibideak biltzen ditu.'),55],
    ['estatutos',t('Estatutos del club','Klubaren estatutuak'),
      t('Aprobados por la Asamblea General','Batzar Nagusiak onartuak'),
      t('Los estatutos explican cómo funciona Ointxe y cómo pueden participar sus integrantes en las decisiones del club. Recogen su denominación, sede y fines, los derechos y deberes de las personas socias, la composición y el funcionamiento de los órganos de gobierno y el régimen económico.',
        'Estatutuek Ointxeren funtzionamendua eta kideek erabakietan parte hartzeko modua azaltzen dituzte. Klubaren izena, egoitza eta helburuak, bazkideen eskubideak eta betebeharrak, gobernu organoen osaera eta funtzionamendua eta araubide ekonomikoa jasotzen dituzte.'),15]
  ];
  const ids=ctx.ids||orderedTeams(data.teams);
  const isCup=k=>Number(data.competitions[k]?.cup==='included');
  const byTeam=ids.flatMap(id=>data.teams[id].entries.map(x=>data.stages[x.stage]?.competition)
    .sort((a,b)=>isCup(a)-isCup(b)));
  const rules=[...new Set([...byTeam,...Object.keys(data.competitions)])]
    .map(key=>data.competitions[key]).filter(c=>/^https:\/\//.test(c?.url));
  return `<div class="clubPapers">${items.map(([id,title,approval,body,n])=>{
    const pdf=media('dokumentuak/'+id+'.pdf');
    return `<section><h3>${title}</h3><strong>${approval}</strong><p>${body}</p>
      <div class="clubActions"><a class="btn" target="_blank" rel="noopener noreferrer" href="${pdf}">${t('Ver PDF','Ikusi PDFa')} · ${n} ${t('págs.','or.')} ${I(ArrowUpRight,17)}</a>
      <a class="outline" download href="${pdf}">${I(Download,17)} ${t('Descargar','Deskargatu')}</a></div></section>`;
  }).join('')}</div>
  <h3>${t('Bases de competición','Lehiaketa arauak')}</h3>
  <p>${t('Consulta las bases oficiales de cada competición. En Clasificaciones encontrarás las fases y los cruces de cada equipo.',
        'Kontsultatu lehiaketa bakoitzeko arau ofizialak. Sailkapenetan, talde bakoitzaren faseak eta kanporaketak aurkituko dituzu.')}</p>
  <div class="clubDocs">${rules.map(c=>`<a href="${esc(c.url)}" target="_blank" rel="noopener noreferrer">
      <span>${esc(tr(c.name))}</span><small>${esc(c.organizer)}</small>${I(ArrowUpRight,18)}</a>`).join('')}</div>
  <div class="clubActions"><a class="outline" href="#clasificaciones">${t('Clasificaciones y fases','Sailkapenak eta faseak')}</a></div>
  ${gallery(ctx,[4,5,6,7,8].map(n=>['kluba/'+n,t('La vida del club','Klubeko egunerokoa')+' · '+(n-3)]))}`;
}
