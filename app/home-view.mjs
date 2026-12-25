import {Mail,ArrowUpRight,CalendarDays,ChevronLeft,ChevronRight,MapPin,Images,Star,Newspaper,Trophy,Users} from 'lucide';
import {ours,title,norm} from './domain.mjs';
import {homeEdition,homeSchedule,readStory,teamLevel,official,youthLevels} from './home.mjs';

import {picture as img,articleHTML,uploaded} from './news.mjs';
export const sponsors=[
  ['mu','Mondragon Unibertsitatea','https://www.mondragon.edu/'],
  ['smartlog','Smartlog','https://smartlog-group.com/'],
  ['ausolan','Ausolan','https://www.ausolan.com/'],
  ['arrasate','Arrasateko Udala','https://www.arrasate.eus/eu'],
  ['lana','Lana','https://www.lana.eu/'],
  ['laboral','Laboral Kutxa','https://www.laboralkutxa.com/']
];

export function homeHero(stories,selected,{t,I,esc,shortDay}) {
  if(!stories.length)return '';
  const count=stories.length;
  const i=((selected%count)+count)%count;
  const slide=stories[i];
  const target=slide.target||'#noticia/'+slide.key;
  const action=slide.target==='#equipos'?t('Ver equipos','Ikusi taldeak'):slide.target?t('Ver partido','Ikusi partida'):t('Leer noticia','Irakurri albistea');
  const control=(name,delta,icon)=>`<button type="button" aria-label="${name}" data-a="slide" data-index="${(i+count+delta)%count}">${I(icon,23)}</button>`;
  return `<section class="leadStage art-${slide.photo}" aria-label="${t('Destacados','Nabarmenduak')}" aria-roledescription="${t('Carrusel','Irudi birakaria')}">
    <img class="leadPhoto" src="${img(slide.photo)}" fetchpriority="high" alt="">
    <div class="leadShade"></div>
    <div class="shell leadInner">
      <div class="leadWords" aria-live="polite" aria-atomic="true" ${slide.lang?`lang="${slide.lang}"`:''}>
        <div class="leadKicker"><i></i>${esc(slide.label)}${slide.day?`<span></span><time datetime="${slide.day}">${esc(shortDay(slide.day))}</time>`:''}</div>
        <h1 class="${slide.lines.some(line=>line.length>17)?'longTitle':''}">${slide.lines.map(line=>`<span>${esc(line)}</span>`).join(' ')}</h1>
        <p>${esc(slide.intro.length>165?slide.intro.slice(0,162)+'…':slide.intro)}</p>
        <a href="${esc(target)}" class="leadLink">${I(slide.target?CalendarDays:Newspaper,18)}${action}</a>
      </div>
      ${count>1?`<div class="leadNav">
        <div class="leadBars">${stories.map((s,k)=>`<button type="button" data-a="slide" data-index="${k}" aria-label="${esc(s.headline)}" aria-pressed="${k===i}"></button>`).join('')}</div>
        <div class="leadControls">${control(t('Destacado anterior','Aurreko albistea'),-1,ChevronLeft)}${control(t('Siguiente destacado','Hurrengo albistea'),1,ChevronRight)}</div>
      </div>`:''}
    </div>
  </section>`;
}

function featuredGame(g,{t,tr,esc,I,full,badge,cat,status,placeName}) {
  if(!g)return '';
  const crest=side=>`<span class="gameClub">${badge(g[side],g[side+'Id'],62,g.stage)}<b>${esc(title(g[side]))}</b></span>`;
  const result=g.score?g.score.join(' – '):status(g);
  return `<a class="shell headlineGame" href="#partido/${esc(g.id)}">
    <div class="headlineLeague">
      <span class="homeKicker"><i></i>${g.score?t('Último resultado','Azken emaitza'):t('Próximo partido','Hurrengo partida')}</span>
      <h2>${esc(cat(ours(g)))}</h2><span>${esc(tr(g.round))}</span>
    </div>
    <div class="headlineTeams">
      ${crest('home')}
      <span class="headlineTime"><time datetime="${g.day}">${esc(full(g.day))}</time><strong class="${result.length>9?'unknown':''}">${esc(result)}</strong></span>
      ${crest('away')}
    </div>
    <div class="headlineLocation">
      <span>${I(MapPin,16)}${esc(placeName(g).replace(/ \((Guipúzcoa|Gipuzkoa)\)$/,'').replace(/Ibarra Kiroldegia Aretxabaleta/,'Ibarra · Aretxabaleta')||t('Pista por confirmar','Kantxa zehazteke'))}</span>
      <span class="btn">${t('Ver partido','Ikusi partida')}</span>
    </div>
  </a>`;
}

function newsCards(list,{esc,shortDay}) {
  return `<div class="newsGrid">${list.map(s=>`<a class="storyTile art-${s.photo}" href="#noticia/${esc(s.key)}">
    <div><img src="${img(s.photo)}" loading="lazy" decoding="async" alt=""></div>
    <span class="storyMeta"><b>${esc(s.label)}</b><time datetime="${s.day}">${esc(shortDay(s.day))}</time></span>
    <h3>${esc(s.headline)}</h3>
  </a>`).join('')}</div>`;
}

function schedules(schedule,saved,{t,esc,cat,I,shortDay,status,matchName,stars,canPosters}) {
  const {week,previous,fixtures,finals}=schedule;
  const list=(items,result)=>`<section class="scheduleColumn">
    <div class="scheduleTitle"><h3>${result?t('Últimos resultados','Azken emaitzak'):t('Próximos partidos','Hurrengo partidak')}</h3>
    <a class="homeAction" href="${result?'#resultados':'#agenda'+(week?'/'+week:'')}">${result?t('Ver resultados','Ikusi emaitzak'):t('Ver agenda','Ikusi agenda')}</a></div>
    ${items.length?items.slice(0,4).map(g=>`<a class="scheduleItem" href="#partido/${esc(g.id)}">
      <span class="scheduleDay">${esc(shortDay(g.day))}<b>${esc(status(g))}</b></span>
      <span class="schedulePair"><small>${esc(cat(ours(g)))}</small>${['home','away'].map((side,i)=>`<span class="${g[side+'Id']?'homeSide':''}">${matchName(g,side)}${result?`<b>${g.score[i]}</b>`:''}</span>`).join('')}</span>
    </a>`).join(''):`<p>${result?t('Todavía no hay resultados.','Oraindik ez dago emaitzarik.'):t('No hay partidos programados.','Ez dago partidarik programatuta.')}</p>`}
  </section>`;
  return `<section class="matchHub shell" aria-labelledby="hubTitle">
    <div class="frontTitle">
      <h2 id="hubTitle">${t('La jornada','Jardunaldia')}</h2>
      <div class="hubActions">
        ${stars.size?`<button class="homeAction" data-a="homeFav" aria-pressed="${saved}">${I(Star,17)}${saved?t('Ver todos','Ikusi guztiak'):t('Mis equipos','Nire taldeak')}</button>`:''}
        ${canPosters?`<a class="homeAction" href="${week?'#carteles/agenda/'+week:previous?'#carteles/resultados/'+previous:'#carteles'}">${I(Images,18)}${t('Carteles','Kartelak')}</a>`:''}
      </div>
    </div>
    <div class="scheduleGrid">${list(fixtures,false)}${list(finals,true)}</div>
  </section>`;
}

function academy({t,tr,esc,eu,data}) {
  const levels=youthLevels.map(key=>[key,Object.values(data.teams).filter(team=>teamLevel(team.category)===key).length]).filter(([,n])=>n);
  return `<section class="academy">
    <img src="${img('eskola')}" alt="" loading="lazy" decoding="async">
    <div class="shell">
      <div class="leadKicker"><i></i>Ointxe Saskibaloia</div>
      <h2>${t('Nuestra cantera','Gure harrobia')}</h2>
      <div class="academyLinks">${levels.map(([level,n])=>`<a href="#equipos/${norm(level)}">${esc(tr(level))}<span>${n}</span></a>`).join('')}</div>
      <a class="academySchool" href="${official('school')}">${t('Conoce la Saskieskola','Ezagutu Saskieskola')}</a>
    </div>
  </section>`;
}

function clubFooter({t,I}) {
  const more=(key,label)=>`<a href="${official(key)}">${label}</a>`;
  return `<section class="frontSponsors"><div class="shell">
    <h2>${t('Patrocinadores principales','Babesle nagusiak')}</h2>
    <div>${sponsors.map(([logo,name,url])=>`<a href="${url}" target="_blank" rel="noopener noreferrer"><img src="/img/partners/${logo}.png" loading="lazy" alt="${name}"></a>`).join('')}</div>
    ${more('partners',t('Patrocinadores','Babesleak'))}
  </div></section>
  <div class="clubLinks" role="navigation" aria-label="${t('Enlaces del club','Klubeko estekak')}"><div class="shell">
    <div class="footerBrand">
      <a href="#inicio"><img src="/img/ointxe.png" alt="Ointxe Saskibaloia"></a>
      <a href="mailto:ointxe@ointxe.eus">${I(Mail,16)}ointxe@ointxe.eus</a>
    </div>
    <div><b>${t('El club','Kluba')}</b>
      ${more('club',t('Conoce Ointxe','Ezagutu Ointxe'))}
      <a href="#actualidad">${t('Actualidad','Albisteak')}</a>
      ${more('archive',t('Archivo fotográfico','Argazki artxiboa'))}
      ${more('partners',t('Patrocinadores','Babesleak'))}
      ${more('docs',t('Documentos','Dokumentuak'))}
    </div>
    <div><b>${t('Competición','Lehiaketa')}</b>
      <a href="#equipos">${t('Equipos','Taldeak')}</a>
      <a href="#agenda">${t('Agenda','Agenda')}</a>
      <a href="#resultados">${t('Resultados','Emaitzak')}</a>
      <a href="#clasificaciones">${t('Clasificaciones','Sailkapenak')}</a>
      <a href="#estadisticas">${t('Estadísticas','Estatistikak')}</a>
    </div>
    <div><b>${t('Participa','Parte hartu')}</b>
      ${more('school','Saskieskola')}
      ${more('campus',t('Campus','Kanpusa'))}
      ${more('members',t('Hazte socio','Egin zaitez bazkide'))}
      ${more('shop',t('Tienda','Denda'))}
    </div>
    <div><b>${t('Síguenos','Jarrai gaitzazu')}</b>
      ${[['Instagram','https://www.instagram.com/ointxe/'],['Facebook','https://www.facebook.com/ointxearrasate/'],
        ['TikTok','https://www.tiktok.com/@ointxesaskibaloia'],['X','https://x.com/ointxe/']].map(([network,url])=>
        `<a href="${url}" target="_blank" rel="noopener noreferrer">${network}${I(ArrowUpRight,14)}</a>`).join('')}
    </div>
  </div></div>`;
}

export function homeView(ctx,selected,saved) {
  const {data,now,eu,t,stars,favGame}=ctx;
  const {slides,featured,front,schedule}=homeEdition(data,now,eu);
  const onlySaved=saved&&stars.size>0;
  return `<div class="clubFront">
    ${homeHero(slides,selected,ctx)}
    ${featuredGame(featured,ctx)}
    ${front.length?`<section class="frontNews shell">
      <div class="frontTitle"><h2>${t('Actualidad','Albisteak')}</h2>
        <a class="homeAction" href="#actualidad">${t('Todas las noticias','Albiste guztiak')}</a>
      </div>${newsCards(front,ctx)}
    </section>`:''}
    ${schedules(onlySaved?homeSchedule(data.games,now,favGame):schedule,onlySaved,ctx)}
    ${academy(ctx)}${clubFooter(ctx)}
  </div>`;
}

export function newsView(ctx,key) {
  const {data,now,eu,t,esc,I,full,matchRow}=ctx;
  const s=key&&readStory(data,now,eu,key);
  const back=`<a href="#inicio" class="back">${t('Inicio','Hasiera')}</a>`;
  if(!s)return `<section class="newsArchive">${back}<h1>${t('Actualidad','Albisteak')}</h1>
    ${newsCards(homeEdition(data,now,eu).stories,ctx)}
  </section>`;
  return storyPage(s,ctx);
}
export function storyPage(s,{t,esc,I,full,matchRow},preview=false) {
  const photo=!s.manual&&s.photo==='smartlog'?'lf2':s.photo;
  const credit=s.credit||(uploaded(photo)?'Ointxe Saskibaloia':t('Foto de archivo','Artxiboko argazkia')+' · Ointxe Saskibaloia');
  return `<article class="storyPage art-${esc(photo)}" ${s.lang?`lang="${s.lang}"`:''}>
    ${preview?'':`<a href="#actualidad" class="back">${I(Newspaper,17)}${t('Todas las noticias','Albiste guztiak')}</a>`}
    <span class="storyMeta"><b>${esc(s.label)}</b><time datetime="${s.day}">${esc(full(s.day))}</time></span>
    <h1>${esc(s.headline)}</h1>
    <p class="storyIntro">${esc(s.intro)}</p>
    <figure><img src="${img(photo)}" alt=""><figcaption>${esc(credit)}</figcaption></figure>
    ${s.body?`<div class="articleText">${articleHTML(s.body,esc)}</div>`:''}
    ${s.gallery?.length?`<div class="articleGallery">${s.gallery.map(id=>`<a target="_blank" rel="noopener" href="${img(id)}"><img src="${img(id)}" alt="${t('Ampliar foto','Handitu argazkia')}" loading="lazy"></a>`).join('')}</div>`:''}
    ${s.details.map(p=>`<p>${esc(p)}</p>`).join('')}
    ${s.game?`<div class="storyGames"><h2>${esc(s.meta)}</h2><div class="games">${matchRow(s.game)}</div>
      ${s.more?`<h2>${t('Próximo partido','Hurrengo partida')}</h2><div class="games">${matchRow(s.more)}</div>`:''}
    </div>`:''}
    <div class="actions">
      ${s.team?`<a class="btn" href="#equipo/${esc(s.team)}">${I(Users,17)}${t('Ver equipo','Ikusi taldea')}</a>
      <a class="outline" href="#clasificaciones/${esc(s.team)}${s.game?'/'+esc(s.game.stage):''}">${I(Trophy,17)}${t('Clasificación','Sailkapena')}</a>`:''}
      ${s.url?.startsWith('#club/')?`<a class="btn" href="${esc(s.url)}">${esc(s.action)}</a>`:''}
      ${s.url&&/^https:\/\//i.test(s.url)?`<a class="btn" href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.action)}</a>`:''}
    </div>
  </article>`;
}
