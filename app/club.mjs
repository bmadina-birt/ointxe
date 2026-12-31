import {agendaGames,newerAgenda} from './friendlies.mjs';
import {installation,installSteps} from './install.mjs';
import {bindShop} from './shop.mjs';
import {isGame,official} from './originals.mjs';
import {crestIndex,crestSource} from './crests.mjs';
import {archiveFor,sportsUrl,seasonList,seasonSlug,sportPage,currentSeason} from './seasons.mjs';
import {activeEntry,ruleSource,situation} from './competition.mjs';
import {legend,outlook,zoneMarker} from './competition-view.mjs';
import {coming,confirmed,interrupted,matchday,personalSchedule,summaryText,trackSchedule} from './matchday.mjs';
import {calendarOptions,dayView,directions,exceptions,personalView} from './matchday-view.mjs';
import {paper} from './pencil.mjs';
import {clubPage,content,mainSponsors} from './club-pages.mjs';
import {bindGallery,media} from './club-archive.mjs';
import {accessView,attachLogin} from './login.mjs';
import {homeView,homeHero,newsView} from './home-view.mjs';
import {homeEdition,homeSchedule,clubPages} from './home.mjs';
import {teamLevel,youthLevels,levels,orderedTeams,orderedGames,byTime} from './team-order.mjs';
import {createDesk} from './desk.mjs';
import {madridTime} from './news.mjs';
import {handPanel,startHandEditor} from './hand-editor.mjs';
import {rosterView,linkControl,namesPanel} from './names.mjs';
import {CalendarDays,CalendarPlus,ChevronDown,ChevronLeft,ChevronRight,ChartNoAxesColumn,Share2,
  ChartColumnIncreasing,Star,Users,MapPin,Trophy,ArrowUpRight,ArrowRight,Search,X,ClipboardList,
  LockKeyhole,Plus,Trash2,ArrowLeft,Save,RefreshCw,Copy,
  Download,Globe2,CalendarRange,Images,House,LayoutDashboard} from 'lucide';
import {title,add,date,iso,monday,madrid,norm,record,involves,ours,points,ics,playerStats,unassigned} from './domain.mjs';
import {formatDate,weekRange,updatedAt,localize,reportMessage,reviewNote} from './language.mjs';
import {differentScore,schoolMeeting,unresolved,shouldCheck} from './scoreboard.mjs';
import {clubRequest} from './requests.mjs';
import {aggregate,extended,displayStat,suggestions} from './advanced.mjs';
import {reportData,sheetScore,sheetKey,sheetTeams} from './api/report.mjs';
import {coverage,rowsFor} from './sheets.mjs';
import {mean,summarize,splitStage,breakdown,topGames} from './history.mjs';
import {leagueFixtures,leagueDetail} from './demo/players.mjs';
import {leagueTeam,leagueRows} from './lf2.mjs';
import {clubOrigin} from './bridge.mjs';

const $=q=>document.querySelector(q);
const main=$('#main'), modal=$('#detail');
const esc=s=>String(s??'').replace(/[<>"'&]/g,k=>({'<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;','&':'&amp;'}[k]));
const safeUrl=url=>/^https:\/\//.test(url)?esc(url):'';
const I=(icon,n=19)=>`<svg aria-hidden="true" width="${n}" height="${n}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">${icon.map(([tag,attr])=>`<${tag} ${Object.entries(attr).map(([k,v])=>k==='key'?'':k+'="'+v+'"').join(' ')}/>`).join('')}</svg>`;
const read=(key,fallback)=>{try{return JSON.parse(localStorage.getItem('oi-'+key))??fallback;}catch{return fallback;}};
const save=(key,value)=>{try{localStorage.setItem('oi-'+key,JSON.stringify(value));}catch{/* Navegación privada */}};
let eu=read('eu',false),stars=new Set(read('stars',[])),editor=false;
let canPosters=false,publisher=null,news,newsTimer,feedRevision=0,lastFeedCheck=0;
let session={},panel;
// Los dos empaquetadores fijan __OINTXE_DEMO__. La autorización se aplica en el servidor.
const desk=__OINTXE_DEMO__?null:createDesk(acceptFeed);
// La sede privada requiere sesión. Solo se comparten rutas públicas reconstruidas.
const publicOrigin=(__OINTXE_DEMO__||__OINTXE_PORTAL__)?location.origin:'https://ointxe.pages.dev';
const t=(es,basque)=>eu?basque:es;
const cap=s=>s.charAt(0).toUpperCase()+s.slice(1);
const fmt=(day,options)=>formatDate(day,options,eu);
const tr=value=>localize(value,eu);
const shortDay=d=>cap(fmt(d,{weekday:'short',day:'numeric',month:'short'}).replaceAll('.',''));
const full=d=>cap(fmt(d,{weekday:'long',day:'numeric',month:'long'}));
const simple=d=>fmt(d,{day:'2-digit',month:'2-digit'});
let now=madrid(),slide=0,homeFav=false,levelFilter='';
let arenas=false,schedule=null;
let week=monday(now),day='',calendar=false,resultWeek='',query='',group='',place='',fav=false;
let opponent='',statsTab='club',teamTab='calendario',leader='smartlog-lf2-2026',stageChoice='',rankSort='points';
let data,ids,lf,pilot,games,eligible,loadingReports=false,reportError='',selectedGame,editing,shown=[],toastTimer,matchReturn;
const favGame=g=>stars.has(g.homeId)||stars.has(g.awayId);
const sections=()=>[['inicio',t('Inicio','Hasiera'),House],['agenda',t('Agenda','Agenda'),CalendarDays],['resultados',t('Resultados','Emaitzak'),ClipboardList],['equipos',t('Equipos','Taldeak'),Users],['clasificaciones',t('Clasificaciones','Sailkapenak'),Trophy,t('Tabla','Sailk.')],['estadisticas',t('Estadísticas','Estatistikak'),ChartNoAxesColumn,t('Datos','Datuak')]];
const routes=()=>location.hash.slice(1).split('/');
const archive=__OINTXE_PORTAL__?archiveFor(location.search):'';
const seasons=['resultados','equipos','equipo','estadisticas','clasificaciones','partido','favoritos'];
if(__OINTXE_PORTAL__&&!archive&&/^\?temporada=\d{4}-\d{2}$/.test(location.search)){
  const [page,tab]=routes();
  const next=seasons.includes(page)?sportPage(page,tab):'inicio';
  window.history?.replaceState(null,'',sportsUrl(currentSeason,next));
}
const starKey=archive?'stars-'+archive.slice(0,4):'stars';
if(archive)stars=new Set(read(starKey,[]));
function seasonPicker(){
  const [page]=routes();
  if(archive&&page==='favoritos')return `${esc(data.season)} <a href="/#favoritos">${t('Mi Ointxe','Nire Ointxe')} ↗</a>`;
  if(!__OINTXE_PORTAL__||!seasons.includes(page)||page==='favoritos')return esc(data.season);
  const next=sportPage(page,statsTab);
  const label=t('Temporada','Denboraldia');
  return `<label class="seasonSwitch"><select id="seasonPicker" aria-label="${label}">${
    seasonList.map(year=>`<option value="${sportsUrl(year,next)}" ${year===data.season?'selected':''}>${year}</option>`).join('')
  }</select>${I(ChevronDown,16)}</label>`;
}
const team=id=>data.teams[id];
const stage=g=>g.friendly?{name:'Gisaski',url:g.source}:data.stages[g.stage];
const comp=g=>g.friendly?{name:team(ours(g)).category}:data.competitions[stage(g).competition];
const teamGames=id=>games.filter(g=>involves(g,id));
const upcoming=g=>coming(g,now);
const pinned=()=>ids.filter(id=>stars.has(id));
const myName=()=>archive?t('Mis equipos','Nire taldeak'):t('Mi Ointxe','Nire Ointxe');
const weekGames=d=>games.filter(g=>g.day>=d&&g.day<=add(d,6));
const venueName=g=>title([g.venue.replace(/ Alicante\/Alacant \(Alicante\)$/i,''),g.town].filter(Boolean).join(' · ').replace(/pol\.\s*/i,'Pol. '));
const placeName=g=>eu?venueName(g).replace(/Guipúzcoa/gi,'Gipuzkoa').replace(/Vizcaya/gi,'Bizkaia').replace(/Álava/gi,'Araba').replace(/\bPol\.\s*/g,'Kiroldegia '):venueName(g);
function status(g) {
  if(g.score)return t('Final','Amaituta');
  if(g.status==='suspended')return t('Suspendido','Etenda');
  if(g.status==='postponed')return t('Aplazado','Atzeratuta');
  if(g.status==='cancelled')return t('Cancelado','Bertan behera');
  if(!g.friendly&&g.day<now)return schoolMeeting(g)?t('Escuelas','Eskolak'):t('Sin resultado','Emaitzarik gabe');
  return g.status==='pending'||!g.hour?t('Por confirmar','Zehazteke'):g.hour;
}
const cat=id=>tr(team(id).category.replace('Benjamin','Benjamín'));
const category=id=>teamLevel(team(id).category);
const label=id=>title(team(id).name)+' · '+cat(id);
const teamOptions=(selected,all=true)=>(all?`<option value="">${t('Todos los equipos','Talde guztiak')}</option>`:'')+ids.map(id=>`<option value="${esc(id)}" ${selected===id?'selected':''}>${esc(label(id))}</option>`).join('');
const link=(url,content,cls='textlink')=>safeUrl(url)?`<a class="${cls}" href="${safeUrl(url)}" target="_blank" rel="noopener noreferrer">${content} ${I(ArrowUpRight,16)}</a>`:'';
const iconBtn=(action,icon,label,cls='square',extra='')=>`<button class="${cls}" data-a="${action}" title="${esc(label)}" aria-label="${esc(label)}" ${extra}>${I(icon)}</button>`;
const favBtn=id=>iconBtn('star',Star,stars.has(id)?t('Quitar de mis equipos','Kendu nire taldeetatik'):t('Añadir a mis equipos','Gehitu nire taldeetara'),'star '+(stars.has(id)?'saved':''),`data-id="${esc(id)}" aria-pressed="${stars.has(id)}"`);
function notify(message) {
  $('#toast').textContent=message;
  $('#toast').classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>$('#toast').classList.remove('visible'),3200);
}
const range=from=>weekRange(from,eu);
const clubKey=id=>Object.keys(clubPages).find(key=>clubPages[key]===id)||'club';
const installer=__OINTXE_PORTAL__?installation(window,({visible,ready})=>{
  for(const button of document.querySelectorAll('.installApp'))button.hidden=!visible;
  const direct=modal.querySelector('.installNow');
  if(direct){
    direct.hidden=!ready;
    if(!visible&&modal.open)modal.close();
  }
}):null;
function installButton(){
  return installer?`<button type="button" class="installApp" data-a="install" aria-label="${t('Instalar Ointxe','Instalatu Ointxe')}" ${installer.visible()?'':'hidden'}>${I(Download,16)}${t('Instalar','Instalatu')}</button>`:'';
}
async function installApp(){
  if(!installer)return;
  if(modal.querySelector('.installNow'))modal.close();
  if(await installer.request()!=='help'||modal.open||!installer.visible())return;
  modal.innerHTML=`<div class="bar"><h2 id="installTitle">${t('Instalar Ointxe','Instalatu Ointxe')}</h2>${iconBtn('close',X,t('Cerrar','Itxi'))}</div>
    <div class="installIntro"><img src="/img/ointxe-app-192.png" alt="" width="50" height="50">
    <strong>${t('Abre Ointxe desde tu pantalla de inicio','Ireki Ointxe hasierako pantailatik')}</strong></div>
    <ol class="installSteps">${installSteps(navigator,t).map(step=>`<li>${esc(step)}</li>`).join('')}</ol>
    <button class="btn installNow" data-a="install" ${installer.ready()?'':'hidden'}>${I(Download,17)}${t('Instalar ahora','Instalatu orain')}</button>`;
  modal.setAttribute('aria-labelledby','installTitle');
  modal.addEventListener('close',()=>modal.removeAttribute('aria-labelledby'),{once:true});
  modal.showModal();
}
const accountView=()=>accessView(t,esc,{editor,publisher,canPosters,admin:session.admin});
function layout(page) {
  document.documentElement.lang=eu?'eu':'es';
  $('.skip').textContent=t('Saltar al contenido','Edukira joan');
  const news=['actualidad','noticia'].includes(page);
  const selected=page==='equipo'?'equipos':news?'inicio':page;
  const items=sections();
  const heading=page==='club'?(clubKey(routes()[1])==='campus'?t('Campus','Kanpusa'):t(...content(frontTools().data,clubKey(routes()[1])).title)):page==='acceso'?t('Acceso del club','Klubeko sarbidea'):page==='admin'?t('Administración','Administrazioa'):news?t('Actualidad','Albisteak'):page==='carteles'?t('Carteles de jornada','Jardunaldiko kartelak'):items.find(([k])=>k===selected)?.[1]||myName();
  document.title=heading+' · Ointxe Saskibaloia';
  const accountLabel=canPosters||session.admin?t('Mi cuenta','Nire kontua'):t('Acceso del club','Klubeko sarbidea');
  const account=__OINTXE_PORTAL__?`<a class="adminEntry" href="#acceso" title="${accountLabel}" aria-label="${accountLabel}" ${page==='acceso'?'aria-current="page"':''}>${I(canPosters||session.admin?LayoutDashboard:LockKeyhole,18)}</a>`:'';
  $('#head').innerHTML=`<div class="shell top">
    <a class="brand" href="#inicio" aria-label="Ointxe Saskibaloia"><span class="ball"><img src="/img/escudo.png" alt=""></span><span>OINTXE<small>SASKIBALOIA</small></span></a>
    <nav>${items.map(([path,name,icon,short])=>`<a href="#${path}" aria-label="${name}" ${selected===path?'aria-current="page"':''}>${I(icon,21)}<span>${name}</span>${short?`<span class="navShort">${short}</span>`:''}</a>`).join('')}</nav>
    <div class="tools">${installButton()}${account}${!__OINTXE_PORTAL__&&publisher?`<a href="#admin" class="adminEntry" title="${t('Administración','Administrazioa')}" aria-label="${t('Administración','Administrazioa')}" ${page==='admin'?'aria-current="page"':''}>${I(LayoutDashboard,19)}</a>`:''}<button data-a="lang" class="lang" aria-label="${t('Euskaraz','En castellano')}">${I(Globe2,16)}${eu?'EU':'ES'} ${I(ChevronDown,14)}</button>
    <a class="my ${page==='favoritos'?'chosen':''}" href="#favoritos" aria-label="${myName()}" ${page==='favoritos'?'aria-current="page"':''}>${I(Star,18)}${myName()}${stars.size?`<b>${stars.size}</b>`:''}</a></div></div>`;
  const stamp=updatedAt(data.updated,eu);
  $('#foot').innerHTML=`<span>OINTXE SASKIBALOIA · ARRASATE &nbsp; / &nbsp; ${esc(data.season)}</span>
    <div>${link('https://www.gisaski.eus/es/competicion/jornada-actual/','Gisaski')} ${link('https://basketbasko.com/es/competicion-esf/','Basketbasko')} ${link('https://baloncestoenvivo.feb.es/equipo/1008896','FEB')}</div>
    ${!__OINTXE_DEMO__&&!__OINTXE_PORTAL__?`<div class="siteShare">${link(publicOrigin+'/',t('Web pública','Web publikoa'))}<button data-a="copyPublic">${I(Copy,14)} ${t('Copiar enlace público','Kopiatu esteka publikoa')}</button></div>`:''}
    ${installButton()}<button class="sync" data-a="reload"  title="${t('Comprobar si hay una actualización','Begiratu eguneraketarik dagoen')}">${I(RefreshCw,14)} ${t('Actualizado','Eguneratuta')} ${stamp}</button>`;
}
function hero(name,caption,pic='portada',actions='') {
  return `<section class="hero ${pic}"><div class="heroIm"></div><div class="heroContent">
    <div class="eyebrow"><i></i> ${t('Temporada','Denboraldia')} ${seasonPicker()}</div>
    <h1>${esc(name)}</h1><div class="heroMeta">${caption}</div></div>
    <div class="heroActions">${actions}</div></section>`;
}
let rivalCrest;
function badge(name,id='',size=32,stageId='') {
  const src=id?'/img/escudo.png':esc(rivalCrest(name,stageId));
  const initial=name.split(/\s+/).slice(0,2).map(s=>s[0]).join('').toUpperCase();
  return `<span class="badge" aria-hidden="true" style="--s:${size}px"><span>${esc(initial)}</span>${src?`<img loading="lazy" decoding="async" alt="" src="${src}">`:''}</span>`;
}
document.addEventListener('error',({target})=>{
  if(!target.matches?.('.badge img'))return;
  const fallback=crestSource(target.getAttribute('src'));
  if(fallback)target.src=fallback;
  else target.remove();
},true);
function side(g,who,sz=26) {
  return `<span class="side ${g[who+'Id']?'ours':''}">${badge(g[who],g[who+'Id'],sz,g.stage)}<span>${esc(title(g[who]))}</span></span>`;
}
function matchRow(g) {
  const id=ours(g),sheet=differentScore(g);
  return `<a class="match" href="#partido/${esc(g.id)}">
    <span class="time">${g.score?`<strong>${simple(g.day)}</strong>`:`<strong class="${status(g).length>5?'small':''}">${esc(status(g))}</strong>`}
      <small class="${g.homeId?'local':''}">${sheet?'Gisaski':g.score?t('Final','Amaituta'):g.homeId?t('Casa','Etxean'):t('Fuera','Kanpoan')}</small></span>
    <span class="versus">${side(g,'home')}${side(g,'away')}</span>
    ${g.score?`<span class="score"><b>${g.score[0]}</b><b>${g.score[1]}</b></span>`:''}
    <span class="matchInfo"><b>${favGame(g)?I(Star,13):''}${g.friendly?`<span class="friendlyTag">${tr(g.round)}</span> `:''}${esc(cat(id))}</b>${!g.venue&&g.score?'':`<span>${I(MapPin,15)}${esc(placeName(g)||t('Pista por confirmar','Kantxa zehazteke'))}</span>`}
    ${sheet?`<span class="sheetMark">${I(ClipboardList,14)} ${t('Acta','Akta')} · ${sheet.join(' – ')}</span>`:''}</span>${I(ChevronRight,18)}</a>`;
}
const empt=(message,action='')=>`<div class="empty">${I(CalendarRange,33)}<b>${message}</b>${action}</div>`;
function grouped(list,reverse=false) {
  if(!list.length) return empt(t('No hay partidos con esta selección','Ez dago partidarik hautapen honekin'),`<button class="textlink" data-a="reset">${t('Ver todos','Ikusi guztiak')}</button>`);
  const byDay=Map.groupBy?Map.groupBy(list,g=>g.day):list.reduce((m,g)=>m.set(g.day,[...(m.get(g.day)||[]),g]),new Map());
  const days=[...byDay.keys()].sort();
  if(reverse)days.reverse();
  return days.map(d=>`<section class="dateGroup">
    <h3>${full(d)} <span>${byDay.get(d).length}</span></h3>
    <div class="games">${byDay.get(d).map(matchRow).join('')}</div></section>`).join('');
}
function featured(g) {
  if(!g)return '';
  const c=comp(g);
  return `<article class="panel spotlight"><div class="panelTitle"><div class="marker"></div><h2>${t('Partido destacado','Partida nabarmena')}</h2></div>
    <a class="feature" href="#partido/${esc(g.id)}"><div class="featComp">${esc(tr(c.name).split(' · ')[0])} <span>·</span> ${esc(tr(g.round))}</div>
    <div class="faceoff"><div>${badge(g.home,g.homeId,65,g.stage)}<b>${esc(title(g.home))}</b></div>
    <div class="v"><small>${esc(shortDay(g.day))}</small><strong>${g.score?g.score.join(' – '):esc(status(g))}</strong></div>
    <div>${badge(g.away,g.awayId,65,g.stage)}<b>${esc(title(g.away))}</b></div></div>
    <div class="where">${I(MapPin,15)} ${esc(placeName(g).replace(/ Alicante\/Alacant.*$/i,'')||t('Por confirmar','Zehazteke'))}</div>
    <span class="more">${t('Ver partido','Ikusi partida')} ${I(ArrowRight,17)}</span></a></article>`;
}
function latest() {
  const items=games.filter(g=>g.score).sort((a,b)=>byTime(b,a)).slice(0,4);
  return `<article class="panel latest"><div class="panelTitle"><div class="marker"></div><h2>${t('Últimos resultados','Azken emaitzak')}</h2></div>
    ${items.map(g=>`<a href="#partido/${g.id}"><small>${g.friendly?tr(g.round)+' · ':''}${esc(cat(ours(g)))} · ${simple(g.day)}</small>
      <span class="line">${side(g,'home',22)}<b>${g.score[0]}</b></span>
      <span class="line">${side(g,'away',22)}<b>${g.score[1]}</b></span></a>`).join('')}
    <a class="more" href="#resultados">${t('Todos los resultados','Emaitza guztiak')} ${I(ArrowRight,16)}</a></article>`;
}
function aside() {
  const next=teamGames(lf).find(g=>upcoming(g)&&confirmed(g))||teamGames(lf).findLast(g=>g.score);
  return `<aside>${featured(next)}${latest()}<a class="promo" href="#equipos">${t('Nuestros equipos','Gure taldeak')} ${I(ArrowUpRight,25)}</a></aside>`;
}
function filterPanel() {
  return `<div class="filters">
    <label class="picker">${I(Users,17)}<select id="group" aria-label="${t('Equipo','Taldea')}">${teamOptions(group)}</select>${I(ChevronDown,15)}</label>
    <label class="picker">${I(MapPin,17)}<select id="place" aria-label="${t('Localía','Non')}">
      <option value="">${t('Todas las pistas','Kantxa guztiak')}</option>
      <option value="home" ${place==='home'?'selected':''}>${t('En casa','Etxean')}</option>
      <option value="away" ${place==='away'?'selected':''}>${t('Fuera','Kanpoan')}</option></select>${I(ChevronDown,15)}</label>
    <button aria-label="${t('Favoritos','Gogokoak')}" class="filterFav ${fav?'active':''}" aria-pressed="${fav}" data-a="fav">${I(Star,17)}<span>${t('Favoritos','Gogokoak')}</span></button>
    ${group||place||fav?iconBtn('reset',X,t('Borrar filtros','Kendu iragazkiak'),'bare'):''}</div>`;
}
function matchesFilters(g) {
  return (!group||involves(g,group))&&(!place||g[place+'Id'])&&(!fav||favGame(g));
}
function datePanel() {
  const d=day||add(week,3);
  const start=d.slice(0,8)+'01',first=monday(start);
  const buttons=Array.from({length:42},(_,i)=>{
    const date=add(first,i),count=games.filter(g=>g.day===date&&(g.score||confirmed(g))&&matchesFilters(g)).length;
    return `<button data-a="day" data-day="${date}" class="${date.slice(0,7)!==start.slice(0,7)?'muted':''} ${date===now?'today':''} ${date===day?'chosen':''}" aria-label="${full(date)} · ${count}">${+date.slice(8)}${count?`<small>${count}</small>`:''}</button>`;
  });
  return `<div class="month"><div class="bar">${iconBtn('backMonth',ChevronLeft,t('Mes anterior','Aurreko hilabetea'))}<b>${cap(fmt(d,{month:'long',year:'numeric'}))}</b>${iconBtn('forwardMonth',ChevronRight,t('Mes siguiente','Hurrengo hilabetea'))}</div>
    <div class="gridMonth">${Array.from({length:7},(_,i)=>`<b>${cap(fmt(add(first,i),{weekday:'short'}))}</b>`).join('')}${buttons.join('')}</div>
    <button data-a="allweek" class="textlink">${t('Ver semana completa','Aste osoa ikusi')}</button></div>`;
}
function posterLink(source,from) {
  if(!canPosters||archive)return '';
  const url=['#carteles',source,from,group,place].join('/').replace(/\/+$/,'');
  const label=t('Crear cartel','Sortu kartela');
  return `<a class="ghost posterLaunch" href="${esc(url)}" title="${label}" aria-label="${label}">${I(Images)}<span>${label}</span></a>`;
}
function agenda() {
  const all=weekGames(week);
  shown=all.filter(g=>(!day||g.day===day)&&matchesFilters(g));
  const next=games.find(g=>g.day>add(week,6)&&matchesFilters(g)&&confirmed(g));
  const {games:ready,home,away}=matchday(shown);
  return hero(t('Agenda de partidos','Partiden agenda'),`${I(CalendarDays,17)} <b>${ready.length} ${t(ready.length===1?'partido':'partidos','partida')}</b> <em>·</em> ${home} ${t('en casa','etxean')} <em>·</em> ${away} ${t('fuera','kanpoan')}`,'portada',
    posterLink('agenda',week)+iconBtn('share',Share2,t('Compartir agenda','Partekatu agenda'),'ghost')+iconBtn('ics',CalendarPlus,t('Descargar calendario','Jaitsi egutegia'),'ghost'))+
   `<div class="columns"><div class="primary">
     <section class="weekBox"><div class="bar week">
      ${iconBtn('prev',ChevronLeft,t('Semana anterior','Aurreko astea'))}<button class="range" data-a="calendar">${esc(range(week))} ${I(ChevronDown,17)}</button>${iconBtn('next',ChevronRight,t('Semana siguiente','Hurrengo astea'))}
      <button class="todayBtn" data-a="today">${t('Hoy','Gaur')}</button></div>
      ${calendar?datePanel():''}${filterPanel()}</section>
     ${day?`<button class="chip" data-a="allweek">${full(day)} ${I(X,15)}</button>`:''}
     ${!shown.length?empt(t('No hay partidos para esta selección','Ez dago partidarik hautapen honekin'),
       `<div class="actions">${next?`<button data-a="jump" data-day="${next.day}" class="btn">${t('Siguiente partido','Hurrengo partida')} · ${simple(next.day)}</button>`:''}
       <button class="textlink" data-a="reset">${t('Ver toda la semana','Aste osoa ikusi')}</button></div>`):dayView(shown,arenas,matchTools())}
   </div>${aside()}</div>`;
}
function results() {
  const all=games.filter(g=>g.score),unscored=games.filter(g=>unresolved(g,now));
  const weeks=[...new Set([...all,...unscored].map(g=>monday(g.day)))].sort().reverse();
  const selected=g=>matchesFilters(g)&&(!resultWeek||monday(g.day)===resultWeek);
  const pending=unscored.filter(selected);
  shown=all.filter(selected);
  return hero(t('Resultados','Emaitzak'),`${I(ClipboardList,18)} ${all.length} ${t('partidos finalizados','partida amaituta')}`,'resultados',posterLink('resultados',resultWeek))+
  `<div class="columns"><div class="primary"><div class="weekBox">
  <label class="picker wide">${I(CalendarDays)}<select id="resultWeek" aria-label="${t('Semana','Astea')}"><option value="">${t('Toda la temporada','Denboraldi osoa')}</option>${weeks.map(d=>`<option value="${d}" ${resultWeek===d?'selected':''}>${range(d)} · ${d.slice(0,4)}</option>`).join('')}</select>${I(ChevronDown)}</label>${filterPanel()}</div>
  ${pending.length?`<details class="unscored" ${shown.length?'':'open'}>
    <summary>${I(CalendarRange,17)} ${t('Sin marcador publicado','Argitaratutako emaitzarik gabe')} <b>${pending.length}</b>${I(ChevronDown,16)}</summary>
    ${grouped(pending,true)}</details>`:''}
  ${shown.length||!pending.length?grouped(shown,true):''}</div><aside>${featured(teamGames(lf).filter(g=>g.score).at(-1))}${miniTable(lf)}</aside></div>`;
}
function teamCard(id) {
  const next=teamGames(id).find(g=>upcoming(g)&&confirmed(g)),latest=teamGames(id).filter(g=>g.score).at(-1);
  const opp=g=>title(g.homeId===id?g.away:g.home);
  return `<article class="teamCard"><div class="cardTop">${badge(team(id).name,id,39)}${favBtn(id)}</div>
  <a href="#equipo/${esc(id)}"><h3>${esc(title(team(id).name))}</h3><span>${esc(cat(id))}</span>
  <div>${next?`${I(CalendarDays,16)}${simple(next.day)} · ${esc(opp(next))}`:latest?`${I(ClipboardList,16)}${latest.friendly?tr(latest.round)+' · ':''}${points(latest,id).join(' – ')} · ${esc(opp(latest))}`:t('Ver el equipo','Ikusi taldea')}${I(ChevronRight,17)}</div></a></article>`;
}
function cards(saved) {
  const found=ids.filter(id=>(!levelFilter||category(id)===levelFilter)&&(!saved||stars.has(id))&&norm(label(id)+' '+team(id).category).includes(norm(query)));
  return levels.map(c=>{
    const pool=found.filter(id=>category(id)===c);
    return pool.length?`<section class="cardBlock"><h2>${esc(tr(c))} <small>${pool.length}</small></h2><div class="teamGrid">${pool.map(teamCard).join('')}</div></section>`:'';
  }).join('')||empt(t('Sin equipos para esta búsqueda','Ez da talderik aurkitu'));
}
function matchTools(){
  return {...frontTools(),hero,range,grouped,changes:schedule?.changes||{}};
}
function myOintxe(){
  if(archive)return teams(true);
  const model=personalSchedule(data,pinned(),now);
  shown=model.games;
  return personalView(model,routes()[1]==='elegir',matchTools());
}
function teams(saved) {
  const count=saved?stars.size:levelFilter?ids.filter(id=>category(id)===levelFilter).length:ids.length;
  const gamesFav=games.filter(g=>favGame(g)&&upcoming(g));
  shown=gamesFav;
  return (levelFilter?`<a class="back" href="#equipos">${t('Todos los equipos','Talde guztiak')}</a>`:'')+
    hero(saved?t('Mis equipos','Nire taldeak'):levelFilter?tr(levelFilter):t('Equipos','Taldeak'),`${I(Users)}${count} ${t('equipos','talde')}`,'equipos',saved&&count?iconBtn('ics',CalendarPlus,t('Guardar calendario','Gorde egutegia'),'ghost'):'')+
    (saved&&!count?empt(t('Marca la estrella en los equipos que quieres seguir.','Markatu jarraitu nahi dituzun taldeen izarra.'),`<a class="btn" href="#equipos">${t('Elegir equipos','Aukeratu taldeak')} ${I(ArrowRight)}</a>`):
    `${!saved?`<div class="browse"><label class="search">${I(Search)}<input id="search" type="search" placeholder="${t('Buscar equipo o categoría','Bilatu taldea edo kategoria')}" value="${esc(query)}"></label><a href="#favoritos" class="textlink">${I(Star,17)} ${myName()} (${stars.size})</a></div>`:''}
    <div id="cards">${cards(saved)}</div>
    ${saved||levelFilter?'':`<section class="directoryAbout">
      <h2>${t('Del primer bote al equipo sénior','Lehen botetik senior mailara')}</h2>
      <p>${t('Chicas y chicos pueden recorrer todas las etapas desde Saskieskola. Además del baloncesto de liga, Ointxe participa en el 3×3 de élite. En Ointxapeldunak, nuestro equipo inclusivo, personas con distintas capacidades comparten entrenamientos, partidos y amistades.',
        'Neska-mutilek maila guztietan jokatzeko aukera dute Saskieskolatik hasita. Ligako saskibaloiaz gain, Ointxe eliteko 3×3an ere aritzen da. Ointxapeldunak talde inklusiboan, gaitasun desberdinetako pertsonak elkarrekin entrenatzen dira, partidak jokatzen dituzte eta lagunak egiten dituzte.')}</p>
      <div class="directoryLinks">
      <a class="textlink" href="#club/archivo">${I(Images,17)} ${t('Archivo fotográfico','Argazki artxiboa')}</a>
      <a class="textlink" href="#club/club">${t('Conoce Ointxe','Ezagutu Ointxe')}</a>
      <a class="textlink" href="#club/saskieskola">Saskieskola</a>
      <a class="textlink" href="#noticia/ointxapeldunak">Ointxapeldunak</a>
      <a class="textlink" href="${esc(content({...data,news},'school').registration)}" target="_blank" rel="noopener noreferrer">${t('Preinscripción','Aurreinskripzioa')} ${I(ArrowUpRight,16)}</a>
    </div></section>`}${saved?`<div class="bar"><h2>${t('Próximos partidos','Hurrengo partidak')}</h2><a href="#equipos" class="textlink">${I(Plus,17)} ${t('Añadir equipo','Gehitu taldea')}</a></div>
    ${gamesFav.length?grouped(gamesFav):empt(t('Sin partidos programados','Ez dago partidarik programatuta'))}`:''}`);
}
function getEntry(id) {
  return team(id).entries.find(e=>e.stage===stageChoice)||activeEntry(data,id,now);
}
function ranking(s,id,compact=false,zones=[]) {
  if(!s.table.length) return empt(t('La federación no publica una tabla para esta fase.','Federazioak ez du fase honetarako sailkapenik argitaratu.'),link(s.url,t('Ver fase','Ikusi fasea')));
  const pos=s.table.findIndex(r=>r.club===id);
  const showPoints=s.table.some(r=>r.points!=null);
  const rows=compact?s.table.slice(Math.max(0,pos-2),Math.max(0,pos-2)+5):s.table;
  return `<div class="scroll"><table class="ranking ${compact?'compact':'fullTable'}"><thead><tr><th>#</th><th>${t('Equipo','Taldea')}</th><th>${t('PJ','J')}</th><th>${t('G','I')}</th><th>${t('P','G')}</th>${compact?'':`<th>${t('PF','AP')}</th><th>${t('PC','KP')}</th><th>+/-</th>`}${showPoints?`<th>${t('PTS','PTU')}</th>`:''}</tr></thead>
  <tbody>${rows.map(r=>`<tr class="${r.club===id?'highlight':''}"><td>${zoneMarker(zones,r,esc)}</td><td><span class="rankName">${badge(r.name,r.club,24,team(id).entries.find(e=>stage(e)===s)?.stage)}${r.club?`<a href="#equipo/${r.club}">${esc(title(r.name))}</a>`:esc(title(r.name))}</span></td><td>${r.played}</td><td>${r.won}</td><td>${r.lost}</td>${compact?'':`<td>${r.for??'–'}</td><td>${r.against??'–'}</td><td>${r.for==null||r.against==null?'–':r.for-r.against}</td>`}${showPoints?`<td><b>${r.points??'–'}</b></td>`:''}</tr>`).join('')}</tbody></table></div>`;
}
function miniTable(id) {
  const active=activeEntry(data,id,now);
  const entry=stage(active).table.length?active:team(id).entries.find(e=>stage(e).table.length);
  if(!entry||!stage(entry).table.some(r=>r.played>0)) return '';
  return `<article class="panel"><div class="panelTitle"><div class="marker"></div><h2>${t('Clasificación','Sailkapena')}</h2></div>
  <small class="under">${esc(cat(id))}</small>${ranking(stage(entry),id,true)}
  <a href="#clasificaciones/${esc(id)}" class="more">${t('Tabla completa','Sailkapen osoa')} ${I(ArrowRight,16)}</a></article>`;
}
function rules(id,entry) {
  const c=comp(entry);
  if(archive&&!c.rules.length){
    const stages=team(id).entries.map(e=>{
      const list=teamGames(id).filter(g=>g.stage===e.stage);
      return {e,list,last:list.at(-1)?.day||''};
    }).sort((a,b)=>a.last.localeCompare(b.last));
    return `<section class="panel regulations seasonPath"><div class="panelTitle"><div class="marker"></div><h2>${t('Recorrido del equipo','Taldearen ibilbidea')}</h2></div>
      ${stages.map(({e,list})=>{
        const r=record(list,id),name=tr(stage(e).name);
        const summary=r.n?t(`${r.won} ${r.won===1?'victoria':'victorias'} · ${r.lost} ${r.lost===1?'derrota':'derrotas'}`,`${r.won} garaipen · ${r.lost} porrot`):t(`${list.length} ${list.length===1?'partido':'partidos'}`,`${list.length} partida`);
        return `<a href="#clasificaciones/${esc(id)}/${esc(e.stage)}" ${entry.stage===e.stage?'aria-current="true"':''}>
          <span><b>${esc(name)}</b><small>${esc(comp(e).organizer)} · ${summary}</small></span>${I(ChevronRight,16)}</a>`;
      }).join('')}
      <a class="textlink" href="#equipo/${esc(id)}">${t('Ver todos los partidos','Ikusi partida guztiak')} ${I(ArrowRight,16)}</a>
    </section>`;
  }
  const outlook=situation(data,id,now,t)?.projection?'':entry.outlook;
  return `<section class="panel regulations"><div class="panelTitle"><div class="marker"></div><h2>${t('Cómo se juega','Lehiaketa sistema')}</h2></div>
  <h4>${esc(tr(c.name))}</h4><small>${esc(c.organizer)} · ${c.cup==='included'?t('Con copa','Koparekin'):c.cup==='none'?t('Sin copa en estas bases','Koparik gabe arau hauetan'):t('Copa sin confirmar','Kopa baieztatzeke')}</small>
  ${outlook?`<p class="note">${I(Trophy,18)} ${esc(tr(outlook))}</p>`:''}
  ${c.rules.length?c.rules.map(([k,v])=>`<details><summary>${esc(tr(k))}${I(ChevronDown,16)}</summary><p>${esc(tr(v))}</p></details>`).join(''):`<p>${t('Pendiente de confirmar las bases de esta categoría.','Kategoria honetako araudia baieztatzeke.')}</p>`}
  ${link(ruleSource(data,entry.stage),t('Bases oficiales','Araudi ofiziala'))}
  ${c.organizer==='Basketbasko'?link('https://basketbasko.com/es/competicion-esf/','Basketbasko'):''}</section>`;
}
function tablePanel(id,entry) {
  const entries=team(id).entries;
  const s=stage(entry);
  const current=situation(data,id,now,t);
  const model=current?.key===entry.stage?current:null;
  const zones=model?.zones||[];
  const phaseGames=s.table.length?[]:teamGames(id).filter(g=>g.stage===entry.stage);
  const showTable=s.table.length&&!(model?.valid&&model.row.played===0);
  return outlook(id,model,frontTools())+`<section class="panel tableBox"><div class="tableHead"><h2>${esc(title(team(id).name))}</h2>${favBtn(id)}</div>
    <p>${esc(cat(id))}</p>
    ${entries.length>1?`<label class="picker wide">${I(Trophy,17)}<select id="stageChoice" aria-label="${t('Fase','Fasea')}">${entries.map(e=>`<option value="${e.stage}" ${entry.stage===e.stage?'selected':''}>${esc(tr(stage(e).name))} · ${esc(tr(comp(e).name))}</option>`).join('')}</select>${I(ChevronDown,16)}</label>`:`<div class="stageName">${esc(tr(s.name))}</div>`}
    ${showTable?`<button class="textlink expandTable" data-a="expand" aria-expanded="false">${t('Más columnas','Zutabe gehiago')} ${I(ChevronDown,14)}</button>`:''}
    ${legend(zones,esc)}
    ${phaseGames.length?`<div class="oiPhaseGames">${grouped(phaseGames)}</div>`:
      showTable||!s.table.length?ranking(s,id,false,zones):''}
    <div class="byline"><span>${s.updated&&!archive?esc(simple(s.updated.slice(0,10)))+' · ':''}${esc(comp(entry).organizer)}</span>${link(s.url,t('Ver fuente','Ikusi iturria'))}</div></section>`;
}
function standings() {
  const id=leader,e=getEntry(id);
  return hero(t('Clasificaciones','Sailkapenak'),`${I(Trophy)} ${Object.values(data.stages).filter(s=>s.table.length).length} ${t('tablas disponibles','sailkapen eskuragarri')}`,'clasificaciones')+
    `<label class="picker teamSelect">${I(Users)}<select id="leader" aria-label="${t('Elegir equipo','Aukeratu taldea')}">${teamOptions(id,false)}</select>${I(ChevronDown,16)}</label><div class="columns"><div class="primary">${tablePanel(id,e)}</div><aside>${rules(id,e)}</aside></div>`;
}
const tabs=(options,selected,action)=>`<div class="tabs">${options.map(([id,text])=>`<button data-a="${action}" data-tab="${id}" class="${selected===id?'active':''}">${text}</button>`).join('')}</div>`;
function individualLink(id){
  if(!eligible.has(id))return '';
  if(__OINTXE_PORTAL__)return `<a class="textlink" href="#estadisticas/actas/${esc(id)}">${I(LockKeyhole,15)} ${t('Jugadores y actas','Jokalariak eta aktak')}</a>`;
  const text=t('Estadísticas individuales','Jokalarien estatistikak');
  return id===leagueTeam?`<a class="textlink teamStatsLink" href="#estadisticas/jugadoras">${I(ChartColumnIncreasing,16)} ${text}</a>`
    :link(clubOrigin+'/#estadisticas/actas/'+id,I(LockKeyhole,15)+' '+text+t(' · Acceso privado',' · Sarbide pribatua'),'textlink teamStatsLink');
}
function teamView(id) {
  const all=teamGames(id),e=getEntry(id),stats=record(all,id);
  const stat=`${stats.n} ${t('jugados','jokatuta')}<em>·</em>${stats.won} ${t('victorias','garaipen')}<em>·</em>${stats.lost} ${t('derrotas','porrot')}`;
  shown=all.filter(upcoming);
  const future=matchday(all.filter(g=>!g.score&&g.day>=now));
  return `<a href="#equipos" class="back">${I(ArrowLeft,16)} ${t('Todos los equipos','Talde guztiak')}</a>`+
    hero(title(team(id).name),esc(cat(id)),'equipos',favBtn(id)+iconBtn('ics',CalendarPlus,t('Calendario del equipo','Taldearen egutegia'),'ghost'))+
    `<div class="summaryLine">${stat}${__OINTXE_DEMO__||(__OINTXE_PORTAL__&&!editor)?individualLink(id):''}</div>
    ${tabs([['calendario',t('Partidos','Partidak')],['tabla',t('Clasificación','Sailkapena')],['formato',t('Competición','Lehiaketa')],...(eligible.has(id)&&editor?[['actas',t('Actas','Aktak')]]:[])],teamTab,'teamTab')}
    <div class="columns"><div class="primary">
    ${teamTab==='tabla'?tablePanel(id,e):teamTab==='formato'?rules(id,e):`${outlook(id,situation(data,id,now,t),frontTools(),true)}${exceptions(future,matchTools())}${future.games.length?grouped(future.games):''}<div class="bar"><h2>${t('Partidos anteriores','Aurreko partidak')}</h2></div>${grouped(all.filter(g=>g.score||g.day<now),true)}`}</div>
    <aside>${teamTab==='tabla'?rules(id,e):miniTable(id)}${teamTab==='calendario'?rules(id,e):featured(shown[0]||all.at(-1))}</aside></div>`;
}
function clubStats() {
  const rows=ids.map(id=>({id,...record(games,id)})).filter(r=>r.n);
  const average=(total,n)=>n?(total/n).toFixed(1).replace('.',','):'–';
  const recent=form=>form.slice(-5).map(f=>`<span class="dot ${f}">${f==='w'?t('G','I'):f==='l'?t('P','G'):'='}</span>`).join('');
  return `<section class="panel tableBox"><div class="tableHead"><h2>${t('Balance por equipo','Taldeen balantzea')}</h2></div>
    <p>${t('Partidos con marcador publicado en todas las competiciones. PF y PC son medias por partido.','Emaitza argitaratua duten partidak, lehiaketa guztietan. Aldeko eta kontrako puntuak (AP eta KP) partidako batezbestekoak dira.')}</p>
    <div class="scroll"><table class="clubStats"><thead><tr><th>${t('Equipo','Taldea')}</th><th>${t('PJ','J')}</th><th>${t('G','I')}</th><th>${t('P','G')}</th><th>${t('PF','AP')}</th><th>${t('PC','KP')}</th><th>${t('Últimos 5','Azken 5ak')}</th></tr></thead><tbody>
    ${rows.map(r=>`<tr><td><a href="#equipo/${r.id}"><b>${esc(title(team(r.id).name))}</b><small>${esc(cat(r.id))}</small></a></td><td>${r.n}</td><td>${r.won}</td><td>${r.lost}</td><td>${average(r.pf,r.n)}</td><td>${average(r.pa,r.n)}</td><td><span class="dots">${recent(r.form)}</span></td></tr>`).join('')}</tbody></table></div></section>`;
}
let showFeb=false,board=null,sheetChoice='',listFilter='all',requestNumber=0;
function resetBoard(){
  ++requestNumber;
  board=null;loadingReports=false;reportError='';editing=null;
}
function chooseTeam(id){
  const next=eligible.has(id)?id:pilot;
  if(next!==sheetChoice){
    resetBoard();
    sheetChoice=next;
    listFilter='all';
    showFeb=false;rankSort='points';
  }
}
async function readReports(target){
  const r=await clubRequest('/api/actas?team='+target);
  if([401,403].includes(r.status))return null;
  if(!r.ok)throw Error();
  const result=await r.json();
  if(result.team!==target||!Array.isArray(result.checks)||!Array.isArray(result.totals)
      ||!Array.isArray(result.reports)||!result.reports.every(sheet=>Array.isArray(sheet.players)))throw Error();
  return result;
}
async function loadReports() {
  if(loadingReports||!editor)return;
  loadingReports=true;
  const request=++requestNumber;
  const target=sheetChoice;
  try {
    const result=await readReports(target);
    if(request!==requestNumber)return;
    if(!result){reportError='access';if(__OINTXE_PORTAL__)location.reload();return;}
    if(request===requestNumber)board={...result,fetched:Date.now()};
  } catch {if(request===requestNumber)reportError='retry';}
  finally {
    if(request===requestNumber){
      loadingReports=false;
      if(routes()[0]==='estadisticas'&&statsTab==='actas'&&!modal.open)render();
    }
  }
}

function sheetSelector(){
  const counts=coverage(data,board?.totals);
  const teams=ids.filter(id=>counts.has(id));
  const options=teams.map(id=>{
    const row=counts.get(id);
    return `<option value="${esc(id)}" ${id===sheetChoice?'selected':''}>${esc(label(id))}${board?' · '+row.saved+'/'+row.games:''}</option>`;
  }).join('');
  const totals=[...counts.values()].reduce((acc,r)=>[acc[0]+r.saved,acc[1]+r.games,acc[2]+r.partial],[0,0,0]);
  const [saved,games,partial]=totals;
  return `<section class="panel sheetPicker">
    <div class="sheetTools"><label class="picker">${I(Users,18)}<select id="sheetTeam" aria-label="${t('Equipo de las actas','Akten taldea')}">${options}</select>${I(ChevronDown,17)}</label>
    ${iconBtn('reports',RefreshCw,t('Actualizar actas','Eguneratu aktak'),'square',loadingReports?'disabled':'')}</div>
    <div class="clubSheets">${I(LockKeyhole,15)} ${t('Club','Kluba')} · ${teams.length} ${t('equipos','talde')}${board?' · '+saved+'/'+games+' '+t('actas con datos','akta datuekin'):''}</div>
    ${board&&archive&&saved<games?`<p class="note">${t('Las medias solo incluyen partidos con datos individuales. Los resultados sin acta no cuentan como cero.','Batezbestekoetan banakako datuak dituzten partidak soilik sartzen dira. Aktarik gabeko partidak ez dira zero gisa zenbatzen.')}</p>`:''}
    ${board?`<details class="clubArchive">
      <summary>${t('Anotación','Puntuak')} · ${saved-partial} ${t('completas','oso')} · ${partial} ${t('parciales','partzial')} · ${games-saved} ${t('pendientes','falta dira')}</summary>
      <p>${t('Se cuentan los partidos con marcador de las competiciones con estadísticas individuales. Las actas parciales pueden omitir participaciones o tener puntos sin asignar.','Banakako estatistikak dituzten lehiaketetan emaitza duten partidak zenbatu dira. Akta partzialetan jokalari batzuen parte-hartzea edo puntuen egilea falta daiteke.')}</p>
      ${board.peaks?.length?`<h3>${t('Máxima anotación individual registrada por temporada','Denboraldi bakoitzean jokalari batek partida batean sartutako puntu gehien')}</h3>
        ${board.peaks.map(r=>`<a class="peak" href="${sportsUrl(r.season,'estadisticas/actas/'+esc(r.team))}">
          <strong>${r.points} ${statTitles().points}</strong><span>${esc(r.season)} · ${esc(r.name)}<small>${esc(title(r.label))} – ${esc(title(r.opponent))} · ${esc(fmt(r.day,{year:'numeric',month:'short',day:'numeric'}))}</small></span>${I(ChevronRight,16)}</a>`).join('')}`:''}
      <h3>${t('Actas por equipo','Talde bakoitzaren aktak')} · ${esc(data.season)}</h3>
      <div class="archiveTeams">${teams.map(id=>{
        const {games,saved,partial}=counts.get(id);
        return `<a href="#estadisticas/actas/${esc(id)}"><span>${esc(label(id))}</span>${actaMeter({total:games,included:saved,partial})}</a>`;
      }).join('')}</div>
    </details>`:''}
    </section>`;
}

const states=()=>({
  all:t('Partidos','Partidak'),digital:'PDF · FEB',fvb:'Basketbasko',
  hand:t('En papel','Paperean'),photo:t('Sin tanteo leído','Tanteoa irakurri gabe'),pending:t('Incidencias','Gorabeherak')
});
const sameInitials=report=>report?.players.some(p=>/ · #\d+$/.test(p.name));
const reason=entry=>{
  if(archive&&!entry.report&&(!entry.check||entry.check.status==='missing'))return t('Sin acta disponible','Aktarik ez dago eskuragarri');
  if(entry.status==='changed')return t('Acta modificada','Akta aldatuta');
  if(entry.status==='verified')return t('Revisada','Berrikusita');
  if(entry.status==='included'){
    const source=({feb:'FEB',fvb:'Basketbasko',hand:t('Papel','Papera'),manual:t('Manual','Eskuz')})[entry.included.origin]||'PDF';
    return source+' · '+(entry.byNumber?t('Con dorsales','Dortsalekin'):t('Incluida','Barne'));
  }
  if(entry.check?.status==='scan')return t('Escaneo sin leer','Eskaneatua, irakurri gabe');
  if(entry.status==='photo')return t('Foto sin leer','Argazkia irakurri gabe');
  return ({
    date:t('Fecha distinta','Beste data bat'),teams:t('Revisar equipos','Egiaztatu taldeak'),
    score:t('Marcador distinto','Emaitza desberdina'),missing:t('Sin acta','Aktarik gabe'),
    unavailable:t('Reintento pendiente','Berriro saiatzeko'),
    ocr:t('Revisar imagen','Egiaztatu irudia'),format:t('Revisar documento','Egiaztatu dokumentua'),invalid:t('Revisar datos','Egiaztatu datuak')
  })[entry.check?.status]||t('Pendiente de consulta','Kontsultatzeke');
};
function rowState(entry){
  if(entry.status==='changed'||entry.status==='pending')return 'pending';
  if(entry.status==='photo')return 'photo';
  const origin=entry.included.origin;
  return origin==='fvb'?'fvb':['hand','manual'].includes(origin)?'hand':'digital';
}
function sheetList(rows) {
  const names=states(),shownRows=rows.filter(r=>listFilter==='all'||rowState(r)===listFilter);
  const filters=Object.entries(names).map(([k,name])=>{
    const count=k==='all'?rows.length:rows.filter(r=>rowState(r)===k).length;
    return `<button type="button" aria-pressed="${listFilter===k}" data-a="sheetFilter" data-id="${k}"><b>${count}</b>${name}</button>`;
  }).join('');
  return `<section class="panel sheetsList">
    <div class="tableHead"><h2>${t('Actas del equipo','Taldearen aktak')}</h2></div>
    <div class="sheetFilters" role="group" aria-label="${t('Filtrar actas','Iragazi aktak')}">${filters}</div>
    ${shownRows.length?shownRows.map(r=>{
      const g=r.g;
      return `<button class="reportRow" data-a="edit" data-id="${esc(g.id)}"><b>${simple(g.day)}</b>
        <span>${esc(title(g.home))} <strong>${g.score.join(' – ')}</strong> ${esc(title(g.away))}</span>
        <small class="sheet-${r.status==='changed'?'pending':r.status}">${reason(r)}</small>${I(ChevronRight,17)}</button>`;
    }).join(''):`<p class="sheetNone">${t('No hay partidos en este estado.','Ez dago egoera horretan dagoen partidarik.')}</p>`}
  </section>`;
}
const statTitles=()=>eu
  ? {pj:'J',points:'PTU',avg:'PTU/J',max:'Geh.',free_throws:'JL',twos:'2ko',threes:'3ko',fouls:'F',started:'5eko'}
  : {pj:'PJ',points:'PTS',avg:'PTS/PJ',max:'Máx.',free_throws:'TL',twos:'T2',threes:'T3',fouls:'FP',started:'5i'};
const statHead=keys=>keys.split(' ').map(k=>'<th>'+statTitles()[k]+'</th>').join('');
const febTitles=()=>({
  count:statTitles().pj,minutes:t('Min/PJ','Min/J'),rating:t('Val.','Bal.'),points:statTitles().points,avg:statTitles().avg,
  ...Object.fromEntries(['free_throws','twos','threes'].map((k,i)=>[['ftPct','twoPct','threePct'][i],statTitles()[k]+' %'])),
  rebounds:t('Reb.','Erreb.'),offensive:t('Reb. of.','Eras. err.'),defensive:t('Reb. def.','Def. err.'),
  assists:t('Asist.','Asist.'),steals:t('Recup.','Lap.'),turnovers:t('Pérd.','Gald.'),
  blocks:t('Tap.','Txap.'),against:t('Tap. rec.','Jas. txap.'),received:t('F. rec.','Jas. f.'),plusMinus:'+/-'
});
const febLabels=()=>({
  count:t('Partidos jugados','Jokatutako partidak'),minutes:t('Minutos por partido','Minutuak partidako'),
  rating:t('Valoración','Balorazioa'),points:t('Puntos','Puntuak'),avg:t('Puntos por partido','Puntuak partidako'),
  ftPct:t('Tiros libres','Jaurtiketa libreak'),twoPct:t('Tiros de dos','Bikoak'),threePct:t('Triples','Hirukoak'),
  rebounds:t('Rebotes','Erreboteak'),offensive:t('Rebotes ofensivos','Erasoko erreboteak'),defensive:t('Rebotes defensivos','Defentsako erreboteak'),
  assists:t('Asistencias','Asistentziak'),steals:t('Recuperaciones','Lapurtutako baloiak'),turnovers:t('Pérdidas','Galdutako baloiak'),
  blocks:t('Tapones','Txapelak'),against:t('Tapones recibidos','Jasotako txapelak'),received:t('Faltas recibidas','Jasotako faltak'),
  plusMinus:t('Más / menos','Alde / kontra')
});
const shortcuts=()=>`<div class="febJump" role="group" aria-label="${t('Ir a una columna','Joan zutabe batera')}">
  ${[['minutes',t('Resumen','Laburpena')],['ftPct',t('Tiro','Jaurtiketak')],['rebounds',t('Rebotes','Erreboteak')],['assists',t('Más','Gehiago')]]
    .map(([k,name])=>`<button type="button" data-a="column" data-id="${k}">${name}</button>`).join('')}
</div>`;
function goColumn(table,key){
  const cell=table?.querySelector('th[data-key="'+key+'"]');
  if(!cell)return;
  const scroll=table.closest('.scroll');
  const first=table.querySelector('th');
  const offset=cell.getBoundingClientRect().left-scroll.getBoundingClientRect().left-first.offsetWidth;
  scroll.scrollLeft=key==='minutes'?0:scroll.scrollLeft+offset;
}
const febTitle=()=>t('Estadísticas FEB','FEB estatistikak');
const febHelp=()=>t('Solo Liga Femenina 2. Minutos por partido, totales y porcentajes sobre todos los intentos. El guion indica que falta el dato o que no hubo intentos.',
  'Emakumezkoen 2. Liga soilik. Partidako minutuak, guztizkoak eta saio guztien gaineko ehunekoak. Marrak daturik edo saiorik ez dagoela adierazten du.');
const gameAction=__OINTXE_DEMO__?'febGame':'edit';
const boxSheets=sheets=>sheets.map(r=>({...r,players:r.players.filter(p=>p.box)})).filter(r=>r.players.length);
function febDetail(lines){
  const box=aggregate(lines.map(x=>x.line));
  if(!box.count)return '';
  const titles=febTitles(),labels=febLabels();
  const cells=Object.keys(titles).filter(k=>k!=='count');
  const games=lines.filter(x=>x.line.box&&x.line.played!==false).reverse();
  return `<section class="febDetail"><h3>${febTitle()} · ${box.count} ${titles.count}</h3>
    <p>${febHelp()}</p>
    <div class="shotCards">${Object.entries(box.shots).map(([k,[made,total]])=>`<div><span>${titles[k]}</span><b>${displayStat(box,k)}</b><small>${made} / ${total}</small></div>`).join('')}</div>
    ${shortcuts()}<div class="scroll"><table class="roster febStats"><thead><tr><th>${t('Fecha','Data')}</th>${cells.map(k=>`<th scope="col" data-key="${k}" title="${labels[k]}" aria-label="${labels[k]}">${titles[k]}</th>`).join('')}</tr></thead>
    <tbody><tr class="highlight"><td>${t('Temporada','Denboraldia')}</td>${cells.map(k=>`<td>${displayStat(box,k)}</td>`).join('')}</tr>
    ${games.map(({g,line})=>{
      const row=aggregate([line]);
      return `<tr><td><button class="textlink" data-a="${gameAction}" data-id="${esc(g.id)}">${simple(g.day)} · ${esc(title(g.homeId===sheetChoice?g.away:g.home))}</button></td>${cells.map(k=>`<td>${displayStat(row,k)}</td>`).join('')}</tr>`;
    }).join('')}</tbody></table></div></section>`;
}
function numberLines(reports){
  const list=unassigned(reports);
  if(!list.length)return '';
  const count=list.reduce((sum,p)=>sum+p.points,0);
  return `<details class="numberLines" open>
    <summary>${t('Anotación por dorsal','Puntuak dortsalaren arabera')} · ${count} ${statTitles().points}</summary>
    <p>${t('Estos puntos cuentan para el equipo. Cuando falta un nombre claro, cada dorsal se muestra solo en su partido y queda fuera de las medias individuales.',
      'Puntu hauek taldearenak dira. Izena argi ez dagoenean, dortsala partida horretan bakarrik agertzen da eta ez da jokalarien batezbestekoetan sartzen.')}</p>
    <div class="scroll"><table class="roster"><thead><tr><th>${t('Partido','Partida')}</th><th>#</th>${statHead('points free_throws twos threes fouls')}</tr></thead>
      <tbody>${list.map(p=>{
        const g=games.find(g=>g.id===p.id);
        return `<tr><td><button class="textlink" data-a="edit" data-id="${esc(p.id)}">${simple(g.day)} · ${esc(title(g.homeId===sheetChoice?g.away:g.home))}</button></td><td>${esc(p.number)}</td><td><b>${p.points}</b></td><td>${p.free_throws??'–'}</td><td>${p.twos??'–'}</td><td>${p.threes??'–'}</td><td>${p.fouls??'–'}</td></tr>`;
      }).join('')}</tbody></table></div></details>`;
}
function rosterTable(included,extra) {
  const titles=extra?febTitles():statTitles(),labels=extra?febLabels():titles;
  const sort=Object.hasOwn(titles,rankSort)?rankSort:'points';
  const score=p=>p[sort]??p.known[sort]?.sum??-Infinity;
  const roster=playerStats(included);
  const sorted=(extra?extended(roster,included):roster).sort((a,b)=>score(b)-score(a));
  const total=(p,k)=>extra?displayStat(p,k):k==='avg'?mean({points:p.points,games:p.pj}):p[k]??(p.known[k]?p.known[k].sum+'*':'–');
  return `${!included.length?`<p>${t('Todavía no hay actas con datos para esta vista.','Oraindik ez dago daturik ikuspegi honetarako.')}</p>`:!sorted.length?'':`${extra?shortcuts():''}<div class="scroll"><table class="roster${extra?' febStats':''}"><thead><tr><th>${__OINTXE_DEMO__?t('Jugadora','Jokalaria'):t('Jugador/a','Jokalaria')}</th>${Object.entries(titles).map(([k,label])=>`<th scope="col" data-key="${k}" title="${labels[k]}" aria-sort="${sort===k?'descending':'none'}"><button data-a="sort" aria-label="${labels[k]}" data-id="${k}" class="${sort===k?'accent':''}">${label}${sort===k?' ↓':''}</button></th>`).join('')}</tr></thead>
  <tbody>${sorted.map(p=>`<tr><td><button class="textlink" data-a="player" data-id="${esc(norm(p.name))}">${esc(p.name)} ${I(ChevronRight,14)}</button></td>${Object.keys(titles).map(k=>`<td class="${sort===k?'accent':''}">${total(p,k)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`}`;
}
function playerBoard() {
  chooseTeam(routes()[2]||sheetChoice);
  const selector=sheetSelector();
  if(!board){
    if(reportError)return selector+empt(reportError==='access'
      ?t('Abre la aplicación con la cuenta autorizada para consultar las actas.','Ireki aplikazioa baimendutako kontuarekin aktak ikusteko.')
      :t('No se han podido consultar las actas.','Ezin izan dira aktak eskuratu.'),`<button class="btn" data-a="reports">${t('Reintentar','Saiatu berriro')}</button>`);
    loadReports();
    return selector+`<div class="loading">${t('Consultando actas…','Aktak kargatzen…')}</div>`;
  }
  const rows=rowsFor(data,board),view=rosterView(board,rows,false),{valid}=view;
  const feb=boxSheets(valid),available=rows.some(r=>r.report?.players.some(p=>p.box));
  const extra=showFeb&&available, included=extra?feb:valid;
  const counts=breakdown(rows),partial=counts.partial>0;
  const images=included.filter(r=>['hand','fvb'].includes(r.origin)).length;
  const heading=t('Anotación individual','Jokalarien puntuak');
  return selector+`<div class="panel tableBox sheetRoster"><div class="tableHead">
  ${available?`<div class="statSwitch" role="group" aria-label="${t('Vista','Ikuspegia')}">
    <button data-a="box" data-id="points" aria-pressed="${!extra}">${t('Anotación','Puntuak')}</button>
    <button data-a="box" data-id="feb" aria-pressed="${extra}">${febTitle()}</button></div>`:`<h2>${heading}</h2>`}
  ${images?`<span class="imageCount">${t('De imagen','Irudietatik')} · ${images}</span>`:''}</div>
  <p><span class="sheetCategory">${esc(cat(sheetChoice))}</span><b>${included.length} / ${extra?rows.filter(r=>r.g.id.startsWith('feb-')).length:rows.length} ${t('partidos incluidos','partida kontuan hartuta')}.</b>
  ${images?t('Las lecturas de imagen cuadran con el marcador.','Emaitzarekin bat datozen irakurketak barne.'):''}
  ${partial?t('En las actas parciales contamos las participaciones registradas. Si faltan partidos sin anotar, la media puede salir más alta.','Akta partzialetan jasotako parte-hartzeak zenbatu ditugu. Punturik sartu gabeko partidak falta badira, batezbestekoa handiagoa izan daiteke.'):''}
  ${extra?febHelp():t('Pulsa un nombre para ver su trayectoria. Los tiros son aciertos. El asterisco indica un total parcial y el guion un dato desconocido.','Sakatu izena ibilbidea ikusteko. Saskiratzeak soilik. Izartxoa batuketa partziala da eta marra datu ezezaguna.')}</p>
  ${extra?'':teamHistory(rows,included,counts)}
  ${archive&&session.manage&&counts.included<counts.total?`<p class="note">${t('Puedes completar las actas que faltan desde la lista de partidos. Solo guarda una ficha si tienes el original y coinciden los puntos.','Falta diren aktak partiden zerrendatik osa ditzakezu. Gorde fitxa jatorrizko akta baduzu eta puntuak bat badatoz soilik.')}</p>`:''}
  ${archive?'':linkControl(view,t)}
  ${rosterTable(included,extra)}</div>
  ${extra?'':numberLines(included)}
  ${sheetList(rows)}`;
}
async function loadLeague(){
  if(loadingReports)return;
  loadingReports=true;
  const request=++requestNumber;
  try {
    const response=await clubRequest('/api/lf2');
    if(!response.ok)throw Error();
    const feed=await response.json();
    if(request!==requestNumber)return;
    const rows=leagueRows(data,feed);
    if(feed.games.length&&!rows.some(r=>r.report))throw Error();
    board={rows,fetched:Date.now()};
  }catch{if(request===requestNumber)reportError='retry';}
  finally{
    if(request===requestNumber){
      loadingReports=false;
      if(routes()[0]==='estadisticas'&&statsTab==='jugadoras'&&!modal.open)render();
    }
  }
}

function leagueBoard(){
  sheetChoice=leagueTeam;
  const intro=`<div class="leagueHead"><div class="teamName">${badge(team(lf).name,lf,47)}
    <div><h2>${esc(title(team(lf).name))}</h2><small>${esc(tr('Liga Femenina 2'))} · ${t('Grupo B','B multzoa')}</small></div></div>
    ${link(clubOrigin+'/#estadisticas/actas',I(LockKeyhole,16)+' '+t('Área privada · Equipos y actas','Eremu pribatua · Taldeak eta aktak'),'outline')}</div>`;
  if(!board){
    if(reportError)return intro+empt(t('No se han podido consultar las estadísticas de la FEB.','Ezin izan dira FEBeko estatistikak eskuratu.'),
      `<button class="btn" data-a="reports">${t('Reintentar','Saiatu berriro')}</button>`);
    loadLeague();
    return intro+`<div role="status" class="loading">${t('Consultando estadísticas de la FEB…','FEBeko estatistikak kargatzen…')}</div>`;
  }
  const included=board.rows.filter(r=>r.report).map(r=>r.report);
  if(!included.length)return intro+empt(t('La FEB todavía no ha publicado estadísticas de esta liga.','FEBek oraindik ez ditu liga honetako estatistikak argitaratu.'));
  return `${intro}<div class="league">
    <section class="panel tableBox sheetRoster"><div class="tableHead">
      <div class="statSwitch" role="group" aria-label="${t('Vista','Ikuspegia')}">
        <button data-a="box" data-id="points" aria-pressed="${!showFeb}">${t('Anotación','Puntuak')}</button>
        <button data-a="box" data-id="feb" aria-pressed="${showFeb}">${febTitle()}</button>
      </div>
      ${link('https://baloncestoenvivo.feb.es/equipo/1008896',t('Equipo en la FEB','Taldea FEBen'))}
    </div>
    <p><b>${included.length} / ${board.rows.length} ${t('partidos incluidos','partida kontuan hartuta')}.</b>
    ${showFeb?febHelp():t('Selecciona una jugadora para ver su evolución. TL, T2 y T3 son los tiros anotados, FP las faltas cometidas y 5i las titularidades.',
      'Aukeratu jokalari bat haren bilakaera ikusteko. JL, 2ko eta 3ko zutabeetan sartutako jaurtiketak agertzen dira, F zutabean egindako faltak eta 5ekoan hasierako bostekoan jokatutako partidak.')}</p>
    ${rosterTable(included,showFeb)}</section>
    ${leagueFixtures(board.rows,{t,tr,esc,simple})}
  </div>`;
}
function showLeagueDialog(){
  if(!modal.open)modal.showModal();
  modal.scrollTop=0;
  modal.querySelector('[data-a="close"]')?.focus({preventScroll:true});
}
function leagueGameDetail(id){
  const row=board?.rows.find(r=>r.g.id===id);
  if(!row?.report)return;
  modal.className='wideModal league';
  modal.innerHTML=leagueDetail(row,{t,tr,esc,full,statTitles,febTitles,link,close:iconBtn('close',X,t('Cerrar','Itxi'))});
  showLeagueDialog();
}

function statistics() {
  const choices=[['club',t('Club','Kluba')]];
  if(!archive)choices.push(['lf2',t('Comparar LF2','LF2 alderatu')]);
  if(__OINTXE_DEMO__)choices.push(['jugadoras',t('Jugadoras LF2','LF2ko jokalariak')]);
  else if(editor||__OINTXE_PORTAL__)choices.push(['actas',t('Jugadores y actas','Jokalariak eta aktak')]);
  let caption=games.filter(g=>!g.friendly&&g.score).length+' '+t('partidos con resultado','partida emaitzarekin');
  let view;
  if(__OINTXE_DEMO__&&statsTab==='jugadoras'){
    const included=board?.rows.filter(r=>r.report).map(r=>r.report);
    caption=included?.length?playerStats(included).length+' '+t('jugadoras','jokalari')+' · '+included.length+' '+t('partidos','partida'):'Smartlog Ointxe · LF2';
    view=leagueBoard();
  }else if(!__OINTXE_DEMO__&&statsTab==='actas'&&(editor||__OINTXE_PORTAL__))view=editor?playerBoard():accountView();
  else view=statsTab==='lf2'?compareLF2():clubStats();
  return hero(t('Estadísticas','Estatistikak'),I(ChartColumnIncreasing)+' '+caption,'estadisticas')+
    tabs(choices,statsTab,'statsTab')+view;
}
const checkOptions=(name,value)=>`<select name="${name}" aria-label="${name==='started'?t('Titular','Hasierako bostekoa'):t('Jugó','Jokatu du')}">${[['','–'],['1',t('Sí','Bai')],['0',t('No','Ez')]].map(([k,v])=>`<option value="${k}" ${(value==null?'':value?'1':'0')===k?'selected':''}>${v}</option>`).join('')}</select>`;
function playerRow(p={}) {
  const fields={points:t('Puntos','Puntuak'),free_throws:t('Tiros libres','Jaurtiketa libreak'),twos:t('Canastas de dos','Bikoak'),threes:t('Triples','Hirukoak'),fouls:t('Faltas','Faltak')};
  return `<tr><td><input aria-label="${t('Dorsal','Dortsala')}" name="number" value="${esc(p.number)}" inputmode="numeric" maxlength="3" required></td>
    <td><input aria-label="${t('Nombre','Izena')}" name="name" value="${esc(p.name)}" maxlength="100" required></td>
    <td>${checkOptions('played',p.played)}</td><td>${checkOptions('started',p.started)}</td>
    ${Object.keys(fields).map(k=>`<td><input name="${k}" aria-label="${fields[k]}" inputmode="numeric" type="number" min="0" max="${k==='fouls'?5:200}" ${k==='points'?'required':''} value="${p[k]??''}"></td>`).join('')}
    <td>${iconBtn('remove',Trash2,t('Quitar fila','Kendu errenkada'),'bare','type="button"')}</td></tr>`;
}
function totals() {
  const g=games.find(g=>g.id===editing.id),total=sheetScore(g)[g.homeId===sheetChoice?0:1];
  const sum=[...modal.querySelectorAll('[name="points"]')].reduce((s,i)=>s+(+i.value||0),0);
  $('#points').textContent=sum+' / '+total+' '+t('puntos','puntu');
  $('#points').className=sum===total?'good':'';
}
function originalSheet(source){
  if(!source)return '';
  if(source.startsWith('https://www.afedegi.com/baloncesto/uploads/actas/baloncesto/'))
    return link(source,t('Consultar acta original','Ikusi jatorrizko akta'));
  if(/^https:\/\/baloncestoenvivo\.feb\.es\/partido\/\d+$/.test(source))
    return link(source,t('Ficha FEB','FEB fitxa'));
  if(/^https:\/\/basketbasko\.com\/es\/match\/\?matchcalluuid=[a-f0-9-]{36}$/i.test(source))
    return link(source,t('Partido en Basketbasko','Partida Basketbaskon'));
  return '';
}
function teammates(){
  return suggestions(rosterView(board,rowsFor(data,board),false).valid,editing.id);
}
function pickerRows(){
  const options=teammates();
  if(!options.length)return '';
  return `<details class="reusePlayers"><summary>${t('Elegir de otras actas del equipo','Aukeratu taldeko beste aktetatik')}</summary>
    <p>${t('Se copian solo nombre y dorsal. Comprueba ambos con el original.','Izena eta dortsala soilik kopiatuko dira. Egiaztatu biak jatorrizko aktan.')}</p>
    <div>${options.map(({number,name},i)=>`<button type="button" data-a="usePlayer" data-id="${i}"><strong>#${esc(number)}</strong> ${esc(name)} ${I(Plus,14)}</button>`).join('')}</div>
  </details>`;
}
function usePlayer(id){
  if(!editor||!editing||!board)return;
  const person=teammates()[Number(id)],list=$('#lines');
  if(!person||!list)return;
  const rows=[...list.rows];
  const duplicate=rows.find(row=>norm(row.querySelector('[name=name]').value)===norm(person.name));
  if(duplicate){
    duplicate.querySelector('[name=points]').focus();
    return;
  }
  let row=rows.find(row=>row.querySelector('[name=number]').value===person.number&&
    row.querySelector('[name=name]').value==='#'+person.number);
  row??=rows.find(row=>[...row.querySelectorAll('input,select')].every(e=>e.value===''));
  if(row){
    row.querySelector('[name=number]').value=person.number;
    row.querySelector('[name=name]').value=person.name;
  }else{
    list.insertAdjacentHTML('beforeend',playerRow(person));
    row=list.lastElementChild;
  }
  row.querySelector('[name=points]').focus();
  totals();
}
function inspectReport(entry,fromMatch=false){
  const {g}=entry,r=entry.report;
  const source=['missing','unavailable'].includes(entry.check?.status)?'':originalSheet(entry.check?.source)||originalSheet(r?.source);
  modal.className='wideModal';
  modal.innerHTML=`${fromMatch?`<button class="textlink" data-a="backResult">${I(ArrowLeft,15)} ${t('Volver al resultado','Itzuli emaitzara')}</button>`:''}
    <div class="bar"><span class="tag">${full(g.day)} · ${esc(data.season)}</span>${iconBtn('close',X,t('Cerrar','Itxi'))}</div>
    <h2>${esc(title(g.home))} ${g.score.join(' – ')} ${esc(title(g.away))}</h2>
    <p>${differentScore(g)?t('Marcador del acta','Aktako emaitza')+' '+differentScore(g).join(' – ')+' · ':''}${reason(entry)}</p>
    <div class="actions">${source||''}<span data-private-copy></span></div>
    ${fromMatch&&!source?`<p>${t('No hay enlace federativo disponible.','Ez dago federazioaren estekarik.')}</p>`:''}
    ${r?.periods?.length?`<div class="summaryLine">${r.periods.map(pair=>`<b>${pair.join(' – ')}</b>`).join('<em>·</em>')}</div>`:''}
    ${r?`<div class="scroll"><table class="roster"><thead><tr><th>${t('Jugador/a','Jokalaria')}</th><th>#</th>${statHead('points free_throws twos threes fouls started')}</tr></thead>
    <tbody>${r.players.map(p=>`<tr><td>${esc(p.name)}</td><td>${esc(p.number)}</td><td>${p.played===false?'–':p.points}</td><td>${p.free_throws??'–'}</td><td>${p.twos??'–'}</td><td>${p.threes??'–'}</td><td>${p.fouls??'–'}</td><td>${p.started==null?'–':p.started?t('Sí','Bai'):t('No','Ez')}</td></tr>`).join('')}</tbody></table></div>`:''}`;
  if(!modal.open)modal.showModal();
  modal.scrollTop=0;
  void sheetLink(g,true);
  if(fromMatch)modal.querySelector('[data-a="backResult"]')?.focus();
}
function edit(id) {
  const g=games.find(g=>g.id===id);
  const entry=board&&rowsFor(data,board).find(r=>r.g.id===id);
  if(!entry||!editor)return;
  if(archive&&(!session.manage||entry.report&&entry.report.origin!=='manual')){
    inspectReport(entry);
    return;
  }
  const handwritten=paper(entry.check)||entry.report?.origin==='hand';
  const goal=sheetScore(g)[g.homeId===sheetChoice?0:1];
  editing=entry.report||{id,revision:0,players:entry.prepared||[{}]};
  const source=entry.check?.source||editing.source;
  const target=sheetChoice;
  const periods=editing.periods?.map((row,i)=>`<b>${i+1}${t("º",".")}</b> ${row.join(' – ')}`).join(' &nbsp; ');
  modal.className='wideModal';
  modal.innerHTML=`<form id="report"><div class="bar"><h2>${t('Acta','Akta')} · ${simple(g.day)}${archive?' · '+esc(archive):''}</h2>${iconBtn('close',X,t('Cerrar','Itxi'),'square','type="button"')}</div>
  <h3>${esc(title(g.home))} ${g.score.join(' – ')} ${esc(title(g.away))}</h3>
  ${differentScore(g)?`<p class="note">${t('Marcador del acta para la anotación individual','Jokalarien puntuak kalkulatzeko aktako emaitza')} · <strong>${sheetScore(g).join(' – ')}</strong></p>`:''}
  ${originalSheet(source)}<span data-private-copy></span>
  ${handwritten||editing.origin==='fvb'?`<p class="note">${entry.status==='included'||entry.status==='verified'?
    t('Incluida en las estadísticas. Puedes corregir los datos si lo necesitas.','Estatistiketan sartuta. Nahi izanez gero, datuak zuzen ditzakezu.'):
    t('La ficha se incluirá al guardar si la suma cuadra.','Batura zuzena bada, fitxa gordetzean sartuko da estatistiketan.')}
    ${t('Los nombres con # se muestran por partido y dorsal.','Izenean # dutenak partidaren eta dortsalaren arabera agertzen dira.')}</p>`:''}
  ${handwritten?handPanel(entry,goal,t):''}
  ${editing.players.some(p=>p.box)?`<p class="note">${t('Al modificar una fila se retiran sus estadísticas avanzadas de la FEB. Marcar la revisión sin cambiar datos las conserva.',
    'Errenkada bat aldatuz gero, haren FEB estatistika aurreratuak kenduko dira. Datuak aldatu gabe berrikuspena markatuz gero, gorde egingo dira.')}</p>`:''}
  ${sameInitials(editing)?`<p class="note">${t('Hay iniciales y apellidos iguales. El dorsal distingue estas filas. Comprueba los nombres antes de agrupar partidos.',
    'Hasierako letrak eta abizenak berdinak dira. Dortsalak bereizten ditu errenkada horiek. Egiaztatu izenak partidak elkartu aurretik.')}</p>`:''}
  ${['pending','changed'].includes(entry.status)?`<p class="note">${reason(entry)} · ${t('Contrasta el documento antes de guardar.','Gorde aurretik, alderatu jatorrizko dokumentuarekin.')}</p>`:''}
  ${entry.report?.players.every(p=>p.started==null)?`<p class="note">${t('El quinteto inicial no está confirmado. Se muestran guiones hasta comprobarlo.','Hasierako bostekoa baieztatu gabe dago. Marrak agertuko dira egiaztatu arte.')}</p>`:''}
  ${editing.note&&!editing.verified?`<p class="note">${esc(reviewNote(editing.note,eu))}</p>`:''}
  ${periods?`<p>${periods}</p>`:''}
  <p>${t('Solo integrantes de este equipo. Deja en blanco las cifras desconocidas. Para agrupar grafías distintas usa «Unificar nombres» en la tabla.','Talde honetako jokalariak soilik. Utzi hutsik datu ezezagunak. Idazkera desberdinak biltzeko, erabili taulako «Izenak bateratu».')}</p>
  ${pickerRows()}
  <div class="scroll"><table class="edit"><thead><tr><th>#</th><th>${t('Nombre','Izena')}</th><th>${t('Jugó','Jokatu')}</th>${statHead('started points free_throws twos threes fouls')}<th></th></tr></thead><tbody id="lines">${editing.players.map(playerRow).join('')}</tbody></table></div>
  <div class="bar"><button type="button" class="textlink" data-a="add">${I(Plus,17)} ${t('Jugador/a','Jokalaria')}</button><b id="points" aria-live="polite"></b></div>
  <p role="alert" id="error"></p>
  <div class="bar"><label class="check"><input type="checkbox" name="verified" ${editing.verified?'checked':''}> ${t('Cotejada con el original (opcional)','Jatorrizkoarekin alderatuta (aukerakoa)')}</label>
  <button class="btn" type="submit">${I(Save,17)} ${t('Guardar','Gorde')}</button></div></form>`;
  if(!modal.open)modal.showModal();
  void sheetLink(g,true);
  totals();
  if(handwritten){
    const snapshot=()=>JSON.stringify([...$('#lines').querySelectorAll('input,select')].map(e=>e.value));
    let before=snapshot();
    startHandEditor({root:modal,entry,goal,t,fill:rows=>{
      if(before!==snapshot())return false;
      $('#lines').innerHTML=rows.map(playerRow).join('');
      $('#report').elements.verified.checked=false;
      before=snapshot();
      totals();
      return true;
    }});
  }
  $('#report').addEventListener('input',totals);
  $('#report').addEventListener('submit',async event=>{
    event.preventDefault();
    const btn=event.submitter;
    btn.disabled=true;
    try {
      const players=[...$('#lines').rows].map(row=>Object.fromEntries([...row.querySelectorAll('input,select')].map(e=>[e.name,
        ['name','number'].includes(e.name)?e.value:e.value===''?null:e.tagName==='SELECT'?e.value==='1':Number(e.value)])));
      const body={id,team:target,revision:editing.revision,players,...(archive?{season:archive}:{}),verified:$('#report').elements.verified.checked};
      reportData(body,data);
      const response=await clubRequest('/api/actas',JSON.stringify(body));
      const value=await response.json();
      if(!response.ok)throw Error(value.error);
      if(board?.team!==target)return;
      if(archive){
        modal.close();resetBoard();render();
        notify(t('Acta guardada','Akta gordeta'));
        return;
      }
      board.reports=board.reports.filter(r=>r.id!==id).concat(value);
      const key=sheetKey(g,target);
      board.totals=board.totals.filter(r=>r.id!==key).concat({id:key});
      modal.close();
      render();
      notify(t('Acta guardada','Akta gordeta'));
    } catch(e) {$('#error').textContent=reportMessage(e.message,eu);}
    finally {btn.disabled=false;}
  });
}
async function sheetLink(g,privateCopy=false){
  if(!__OINTXE_PORTAL__||g.friendly||!g.score||!isGame(g.id)||g.archived||privateCopy&&!editor)return;
  const slot=modal.querySelector(privateCopy?'[data-private-copy]':'[data-official-sheet]');
  if(!slot)return;
  const path='/api/'+(privateCopy?'archivo':'federacion')+'/'+seasonSlug(data.season)+'/'+g.id;
  try{
    const response=await fetch(path,{method:privateCopy?'HEAD':'GET',cache:'no-store',redirect:'error',
      credentials:privateCopy?'same-origin':'omit',signal:AbortSignal.timeout(9000)});
    if(response.status!==200)return;
    const url=privateCopy?path:official(g.id,(await response.json()).ref);
    if(!slot.isConnected||!url)return;
    if(privateCopy){
      slot.innerHTML=`<a class="outline" download href="${esc(path)}">${I(LockKeyhole,16)} ${t('Descargar copia del club','Deskargatu klubeko kopia')}</a>`;
    }else{
      const name=url.includes('basketbasko.com')?'Basketbasko':'Gisaski';
      slot.outerHTML=link(url,I(ClipboardList,17)+t('Ver acta oficial','Ikusi akta ofiziala')+' · '+name,'detailLink');
    }
  }catch{/* La ficha del partido es útil aunque no responda el archivo. */}
}
function matchReports(g){
  if(__OINTXE_DEMO__||!editor||!g.score)return '';
  const teams=sheetTeams(g,data);
  return teams.map(id=>`<button type="button" class="detailLink reportLink" data-a="matchReport" data-id="${esc(id)}">${I(ClipboardList,17)}
    ${t('Consultar acta','Akta kontsultatu')}${teams.length>1?' · '+esc(team(id).name):''} ${I(ChevronRight,17)}</button>`).join('');
}
async function matchReport(button,id){
  const g=selectedGame;
  if(!editor||!g?.score||!sheetTeams(g,data).includes(id)||button.disabled)return;
  // El permiso se comprueba al abrir. No cambiamos el equipo de la pestaña de estadísticas.
  button.disabled=true;
  button.textContent=t('Buscando el acta…','Aktaren bila…');
  try{
    const result=await readReports(id);
    if(!button.isConnected||!modal.open||selectedGame!==g)return;
    if(!result){location.reload();return;}
    const entry=rowsFor(data,result).find(row=>row.g.id===g.id);
    if(!entry)throw Error();
    inspectReport(entry,true);
  }catch{
    if(button.isConnected&&modal.open&&selectedGame===g){
      button.textContent=t('No se ha podido consultar el acta. Volver a intentar','Ezin izan da akta eskuratu. Saiatu berriro');
      button.disabled=false;
    }
  }
}
function friendlyDetail(g){
  const selection=/^Selecci[oó]n J[uú]nior (Masculina|Femenina)$/i.exec(g.label);
  const detail=selection?(/masc/i.test(selection[1])?
    t('Selección júnior masculina','Mutil juniorren selekzioa'):
    t('Selección júnior femenina','Neska juniorren selekzioa')):'Gisaski';
  const note=g.inferred?t('Equipo de Ointxe identificado por su pista habitual','Ointxeko taldea ohiko kantxaren arabera identifikatu da'):'';
  return `<h2>${esc(detail)}</h2><p>${esc([cat(ours(g)),note].filter(Boolean).join(' · '))}</p>`;
}
function matchDetail(g) {
  selectedGame=g;
  const id=ours(g),c=comp(g),s=stage(g),sheet=differentScore(g);
  modal.className='matchDetail';
  const map=directions(g);
  const labelTeam=(who)=>`<div>${badge(g[who],g[who+'Id'],72,g.stage)}<b>${esc(title(g[who]))}</b></div>`;
  modal.innerHTML=`<div class="bar"><span class="tag">${esc(tr(g.round||s.name))}</span>${iconBtn('close',X,t('Cerrar','Itxi'))}</div>
  ${g.friendly?friendlyDetail(g):`<h2>${esc(tr(c.name))}</h2><p>${esc(tr(s.name))}</p>`}
  <div class="faceoff">${labelTeam('home')}<div class="v"><strong>${g.score?g.score.join(' – '):esc(status(g))}</strong><small>${sheet?t('Oficial · Gisaski','Ofiziala · Gisaski'):g.score?t('Final','Amaituta'):shortDay(g.day)}</small></div>${labelTeam('away')}</div>
  ${sheet?`<section class="sheetScore"><div>${I(ClipboardList,17)}${t('Marcador del acta','Aktako emaitza')}<strong>${sheet.join(' – ')}</strong></div>
    <p>${t('Para la clasificación y el balance del equipo cuenta el resultado publicado por Gisaski.','Sailkapenean eta taldearen balantzean Gisaskik argitaratutako emaitza hartzen da kontuan.')}</p></section>`:''}
  ${g.id==='gisaski-3283744'?`<p>${t('Resultado reconstruido con los puntos a favor y en contra de ambos equipos en la clasificación final.','Azken sailkapenean bi taldeek sartutako eta jasotako puntuetatik ondorioztatutako emaitza.')}</p>`:''}
  <div class="matchMeta"><div>${I(CalendarDays)}${full(g.day)} ${g.hour&&!interrupted(g)&&g.status!=='pending'?' · '+esc(g.hour):''}</div>
  ${interrupted(g)||g.score&&!g.venue?'':`<div>${I(MapPin)}${esc(placeName(g)||t('Pista por confirmar','Kantxa zehazteke'))}</div>`}
  ${g.venue&&!interrupted(g)?link(map,t('Cómo llegar','Nola iritsi')):''}</div>
  <div class="actions">${upcoming(g)&&confirmed(g)?`<button class="btn" data-a="matchIcs">${I(CalendarPlus,17)} ${t('Añadir al calendario','Gehitu egutegira')}</button>`:''}
  <button class="outline" data-a="share">${I(Share2,17)} ${t('Compartir','Partekatu')}</button></div>
  ${__OINTXE_PORTAL__&&!g.friendly&&g.score&&!g.id.startsWith('feb-')?'<span data-official-sheet></span>':''}
  ${matchReports(g)}
  ${canPosters&&!archive?`<a class="detailLink" href="#carteles/partido/${esc(g.id)}">${I(Images)}${t('Crear cartel','Sortu kartela')} ${I(ChevronRight,17)}</a>`:''}
  ${!archive&&g.id.startsWith('feb-')?`<a class="detailLink" data-opp="${esc(g.homeId?g.away:g.home)}" href="#estadisticas/lf2">${I(ChartNoAxesColumn)}${t('Comparar los dos equipos','Bi taldeak alderatu')} ${I(ChevronRight,17)}</a>`:''}
  <a class="detailLink" href="#equipo/${esc(id)}">${I(Users)}${t('Ficha del equipo','Taldearen fitxa')} ${I(ChevronRight,17)}</a>
  ${g.friendly?'':`<a class="detailLink" href="#clasificaciones/${esc(id)}">${I(Trophy)}${t('Clasificación y fases','Sailkapena eta faseak')} ${I(ChevronRight,17)}</a>`}
  ${link(g.source||s.url,g.friendly?t('Ver en Gisaski','Ikusi Gisaskin'):g.source?.startsWith('https://baloncestoenvivo.feb.es/')?(g.score?t('Ficha y estadísticas FEB','FEB fitxa eta estatistikak'):t('Ficha oficial FEB','FEB fitxa ofiziala')):t('Calendario oficial','Egutegi ofiziala'),'detailLink')}`;
  if(!modal.open)modal.showModal();
  void sheetLink(g);
}
let lastPage='',activeRoute='',posterState;
const frontTools=()=>({t,eu,tr,cat,I,esc,now,canPosters,full,shortDay,status,placeName,data:{...data,news},stars,favGame,matchRow,badge,ids,label,notify,matchName:(g,who)=>side(g,who,22)});
function acceptFeed(value){
  feedRevision++;
  if(__OINTXE_PORTAL__&&!value.pages)value={...value,pages:news?.pages};
  news=value;
  lastFeedCheck=lastPage==='admin'?0:Date.now();
  clearTimeout(newsTimer);
  if(value.next){
    const minutes=(Date.parse(value.next+'Z')-Date.parse(madridTime()+'Z'))/60000;
    const seconds=Math.max(1,minutes*60-new Date().getSeconds()+1);
    newsTimer=setTimeout(()=>{if(!document.hidden)refreshNews(true);},Math.min(86400,seconds)*1000);
  }
}
const refreshNews=__OINTXE_DEMO__?()=>{}:async function(force=false){
  const showsFeed=['inicio','actualidad','noticia',...(!archive?['favoritos']:[]),...(__OINTXE_PORTAL__?['club','equipos','carteles']:[])];
  if(!showsFeed.includes(lastPage)&&!force)return;
  if(!force&&Date.now()-lastFeedCheck<300000&&(!news?.next||news.next>madridTime()))return;
  const serial=++feedRevision;
  try{
    const result=await clubRequest('/api/noticias');
    if(!result.ok)return;
    const value=await result.json();
    if(serial!==feedRevision||!Array.isArray(value.items))return;
    const changed=JSON.stringify(value.pages||{})!==JSON.stringify(news?.pages||{})||
      JSON.stringify(value.items)!==JSON.stringify(news?.items||[])||JSON.stringify(value.hidden)!==JSON.stringify(news?.hidden||[]);
    acceptFeed(value);
    if(changed&&!modal.open&&showsFeed.includes(lastPage)&&!main.querySelector('.clubZoom[open]'))render();
  }catch{ /* La agenda y las noticias deportivas siguen disponibles sin conexión. */ }
};
function chooseSlide(index) {
  const stage=$('.leadStage');
  if(!stage)return;
  const {slides}=homeEdition({...data,news},now,eu);
  if(!slides.length)return;
  slide=(index+slides.length)%slides.length;
  stage.outerHTML=homeHero(slides,slide,frontTools());
}
let swipe;
document.addEventListener('touchstart',e=>{
  swipe=e.touches.length===1&&e.target.closest('.leadStage')?e.touches[0]:null;
},{passive:true});
document.addEventListener('touchend',e=>{
  if(!swipe)return;
  const dx=e.changedTouches[0].clientX-swipe.clientX,dy=e.changedTouches[0].clientY-swipe.clientY;
  swipe=null;
  if(Math.abs(dx)>55&&Math.abs(dx)>Math.abs(dy)*1.5)chooseSlide(slide+(dx<0?1:-1));
},{passive:true});
function render(navigate=false) {
  if(desk&&!desk.leave(location.hash)||panel&&!panel.leave(location.hash))return;
  let [page,id]=routes();
  if(archive&&!seasons.includes(page)){
    location.replace('/'+location.hash);
    return;
  }
  if(__OINTXE_DEMO__&&page==='admin')page='inicio';
  if(page==='acceso'&&!__OINTXE_PORTAL__)page='inicio';
  if(page==='carteles'&&!canPosters)page=__OINTXE_PORTAL__?'acceso':'inicio';
  if(__OINTXE_PORTAL__&&page==='admin'&&!publisher&&!session.admin)page='acceso';
  if(page==='partido') {
    const g=games.find(g=>g.id===id);
    if(g) {
      // Un enlace compartido puede resolverse tras cargar la agenda en vivo.
      // El archivo solo tiene resultados, no una agenda de la temporada en curso.
      if(matchReturn==null&&!selectedGame) {
        clearFilters();
        if(archive)resultWeek=monday(g.day);
        else week=monday(g.day);
        lastPage=archive?'resultados':'agenda';
        layout(lastPage);
        main.innerHTML=archive?results():agenda();
      }
      matchDetail(g);
      return;
    }
  }
  selectedGame=null;
  matchReturn=null;
  if(modal.open)modal.close();
  if(!['admin','acceso','club','inicio','actualidad','noticia','agenda','resultados','equipos','favoritos','equipo','clasificaciones','estadisticas','carteles'].includes(page))page='inicio';
  const changed=activeRoute!==location.hash;
  if(changed) {
    if(page==='inicio')slide=0;
    if(page==='equipos'||page==='favoritos')query='';
    levelFilter=page==='equipos'?youthLevels.find(v=>norm(v)===id)||'':'';
    if(page==='equipo')teamTab='calendario';
    if(page==='agenda'&&lastPage&&lastPage!=='agenda')clearFilters();
    stageChoice='';
    if(page==='clasificaciones'&&Object.hasOwn(data.teams,id)){
      leader=id;
      stageChoice=routes()[2]||'';
    }
    if(page==='agenda'&&!id){
      week=weekGames(monday(now)).length?monday(now):homeSchedule(games,now).week||monday(now);
    }
    if(page==='estadisticas')statsTab=id==='lf2'&&!archive?'lf2':__OINTXE_DEMO__&&['jugadoras','demo','actas'].includes(id)?'jugadoras':(['actas','jugadoras','demo'].includes(id)&&(editor||__OINTXE_PORTAL__))?'actas':'club';
    if(page==='agenda'&&id&&/^\d{4}-\d{2}-\d{2}$/.test(id)&&Number.isFinite(+date(id))) {
      week=monday(id);
      const [, ,teamCode,venue,oneDay]=routes();
      group=Object.hasOwn(data.teams,teamCode)?teamCode:'';
      place=['home','away'].includes(venue)?venue:'';
      fav=false;day=oneDay>=week&&oneDay<=add(week,6)&&/^\d{4}-\d{2}-\d{2}$/.test(oneDay)?oneDay:'';
    }
    if(page!==lastPage)calendar=false;
  }
  if((board||loadingReports||reportError)&&(page!=='estadisticas'||statsTab!==(__OINTXE_DEMO__?'jugadoras':'actas')))resetBoard();
  lastPage=page;
  activeRoute=location.hash;
  layout(page);
  const views={acceso:accountView,club:()=>clubPage(clubKey(id),frontTools()),inicio:()=>homeView(frontTools(),slide,homeFav),actualidad:()=>newsView(frontTools()),noticia:()=>newsView(frontTools(),id),
    agenda,resultados:results,equipos:()=>teams(false),favoritos:myOintxe,equipo:()=>Object.hasOwn(data.teams,id)?teamView(id):teams(false),clasificaciones:standings,estadisticas:statistics};
  if(!__OINTXE_DEMO__&&page==='admin'){
    posterState?.custom?.close();
    posterState=null;
    if(__OINTXE_PORTAL__&&session.admin&&(!id||['pagina','permisos','equipo','archivo'].includes(id)||!publisher)){
      main.innerHTML=`<section id="clubPanel"><div class="loading">${t('Abriendo administración…','Administrazioa irekitzen…')}</div></section>`;
      const root=$('#clubPanel'),source='/api/panel.js';
      import(source).then(({createPanel})=>{
        if(!root.isConnected)return;
        panel??=createPanel();
        panel.mount(root,{...frontTools(),session,eligible,refresh:()=>refreshNews(true)});
      }).catch(()=>{if(root.isConnected)root.innerHTML=`<a class="outline" href="#acceso">${t('Comprueba tu sesión','Egiaztatu saioa')}</a>`;});
    }else{
      main.innerHTML=(session.admin?`<a class="back panelBack" href="#admin">${I(ArrowLeft,16)}${t('Administración','Administrazioa')}</a>`:'')+'<section id="newsDesk"></section>';
      desk.mount($('#newsDesk'),frontTools(),publisher);
    }
  }else if(page==='carteles'&&canPosters) {
    const sponsorLogos=mainSponsors({...data,news}).map(p=>media(p.image));
    const tools={data:{...data,sponsorLogos},route:routes(),ids,t,eu,I,label,esc,notify,now};
    main.innerHTML='<section id="posterStudio" class="loading">'+t('Cargando carteles…','Kartelak kargatzen…')+'</section>';
    const root=$('#posterStudio');
    const studio='/api/carteles.js';
    import(studio).then(({startPosters,mountPosters})=>{
      if(!root.isConnected||!canPosters)return;
      if(changed||!posterState){
        posterState?.custom?.close();
        posterState=startPosters(tools);
      }
      root.className='';
      mountPosters(root,posterState,tools);
    }).catch(()=>{
      if(root.isConnected)root.textContent=t('No se pudo abrir el editor. Comprueba tu sesión.','Ezin izan da editorea ireki. Egiaztatu saioa.');
    });
  }else{
    posterState?.custom?.close();
    posterState=null;
    main.innerHTML=views[page]();
    if(page==='club'){
      bindGallery(main);
      if(clubKey(id)==='shop')bindShop(main,frontTools(),content(frontTools().data,'shop'));
    }
  }
  if(navigate&&changed)window.scrollTo({top:0,behavior:'instant'});
  if(navigate&&publisher!==null)refreshNews();
}
function download(list) {
  const value=ics(list,publicOrigin);
  if(!value.includes('BEGIN:VEVENT'))return notify(t('No hay horarios confirmados','Ez dago ordutegi baieztaturik'));
  const anchor=document.createElement('a');
  anchor.href=URL.createObjectURL(new Blob([value],{type:'text/calendar;charset=utf-8'}));
  anchor.download='Ointxe-'+list[0].day+'.ics';
  anchor.click();
  setTimeout(()=>URL.revokeObjectURL(anchor.href),1500);
}
async function shareLink(url,title) {
  try{
    if(title&&navigator.share){await navigator.share({title,url});return;}
    await navigator.clipboard.writeText(url);
    notify(t('Enlace copiado','Esteka kopiatuta'));
  }catch(e){if(e.name!=='AbortError')window.prompt(t('Copia este enlace','Kopiatu esteka hau'),url);}
}
const subscriptionUrl=()=>__OINTXE_PORTAL__?publicOrigin+'/api/calendario.ics?equipos='+pinned().join(','):'';
async function shareSummary(){
  const url=publicOrigin+'/#agenda/'+[week,group,place,day].join('/');
  const text=summaryText(shown,{...frontTools(),range:range(week)});
  const message=text+'\n\n'+t('Consultar la agenda','Kontsultatu agenda')+'\n'+url;
  try{
    if(navigator.share){await navigator.share({title:'Ointxe · '+range(week),text:message});return;}
    await navigator.clipboard.writeText(message);
    notify(t('Resumen copiado','Laburpena kopiatuta'));
  }catch(e){if(e.name!=='AbortError')window.prompt(t('Copia este resumen','Kopiatu laburpen hau'),message);}
}
function share() {
  if(!selectedGame&&fav&&shown.length)return shareSummary();
  const path=selectedGame?'partido/'+selectedGame.id:'agenda/'+[week,group,place,day].join('/');
  const title=selectedGame?selectedGame.home+' – '+selectedGame.away:'Ointxe · '+range(week);
  return shareLink(publicOrigin+sportsUrl(archive,path),title);
}
function clearFilters() {place='';group='';day='';resultWeek='';fav=false;calendar=false;}
window.addEventListener('hashchange',()=>render(true));
window.addEventListener('beforeunload',event=>{
  if(desk?.dirty()||panel?.dirty()){event.preventDefault();event.returnValue='';}
});
modal.addEventListener('close',()=>{
  if(routes()[0]==='partido'&&selectedGame&&!modal.open){
    if(matchReturn!=null){matchReturn=null;history.back();}
    else{
      history.replaceState(null,'',archive?'#resultados':'#agenda/'+monday(selectedGame.day));
      render();
    }
  }
  if(!modal.open)modal.replaceChildren();
});
modal.addEventListener('click',e=>{
  if(e.target!==modal)return;
  const rect=modal.getBoundingClientRect();
  if(e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom)modal.close();
});
document.addEventListener('change',e=>{
  const {id,value,checked}=e.target;
  switch(id) {
    case 'seasonPicker':{
      const page=sportPage(routes()[0],statsTab);
      if(seasonList.some(y=>sportsUrl(y,page)===value))location.assign(value);
      return;
    }
    case 'leader': leader=value;stageChoice='';history.replaceState(null,'','#clasificaciones/'+leader);break;
    case 'stageChoice':stageChoice=value;
      if(lastPage==='clasificaciones'){
        history.replaceState(null,'','#clasificaciones/'+leader+'/'+value);
        activeRoute=location.hash;
      }
      break;
    case 'place':place=value;break;
    case 'group':group=value;break;
    case 'resultWeek':resultWeek=value;break;
    case 'sheetTeam':
      if(!eligible.has(value))return;
      chooseTeam(value);
      history.replaceState(null,'','#estadisticas/actas/'+value);
      break;
    case 'opponent':opponent=value;break;
    default:return;
  }
  render();
});
document.addEventListener('input',e=>{
  if(e.target.id==='search'){query=e.target.value;$('#cards').innerHTML=cards(false);}
});
document.addEventListener('click',async e=>{
  const anchor=e.target.closest('a');
  if(anchor?.dataset.opp)opponent=anchor.dataset.opp;
  if(anchor?.hash.startsWith('#partido/'))matchReturn=location.hash;
  if(anchor?.hash==='#agenda'&&lastPage==='agenda'&&!modal.open){week=monday(now);clearFilters();render();}
  if(anchor?.hash==='#estadisticas'&&lastPage==='estadisticas'){statsTab='club';render();}
  const b=e.target.closest('[data-a]');
  if(!b)return;
  const {a,id,tab}=b.dataset;
  switch(a) {
    case 'slide':{
      const direction=b.closest('.leadControls')?(b===b.parentElement.firstElementChild?'first':'last'):'';
      chooseSlide(Number(b.dataset.index));
      const focus=direction?`.leadControls button:${direction}-child`:'.leadBars button[aria-pressed=true]';
      $(focus)?.focus({preventScroll:true});
      return;
    }
    case 'homeFav':homeFav=!homeFav;render();$('[data-a="homeFav"]')?.focus({preventScroll:true});return;
    case 'install':return installApp();
    case 'lang':eu=!eu;save('eu',eu);break;
    case 'order':arenas=id==='venue';break;
    case 'digest':return shareSummary();
    case 'dismiss':
      for(const game of b.dataset.games.split(','))delete schedule.changes[game];
      save('schedule',schedule);break;
    case 'calendarOptions':
      modal.className='oiCalendar';
      modal.innerHTML=iconBtn('close',X,t('Cerrar','Itxi'))+calendarOptions(subscriptionUrl(),frontTools());
      modal.showModal();return;
    case 'copyCalendar':{
      const url=subscriptionUrl();
      if(!url)return;
      try{
        await navigator.clipboard.writeText(url);
        b.textContent=t('Enlace copiado','Esteka kopiatuta');
      }catch{window.prompt(t('Copia este enlace','Kopiatu esteka hau'),url);}
      return;
    }
    case 'singleIcs':return download(games.filter(g=>g.id===id&&confirmed(g)));
    case 'star':
      if(!archive&&location.hash==='#favoritos'&&!stars.size)history.replaceState(null,'','#favoritos/elegir');
      if(stars.has(id))stars.delete(id);else stars.add(id);
      save(starKey,[...stars]);
      notify(stars.has(id)?t('Equipo añadido','Taldea gehitu da'):t('Equipo quitado','Taldea kendu da'));
      if(!stars.size){homeFav=false;fav=false;}
      render();
      if(lastPage==='favoritos')document.querySelector(`.oiChoices button[data-id="${id}"]`)?.focus?.({preventScroll:true});
      return;
    case 'fav':
      if(!stars.size){location.hash='favoritos';return;}
      fav=!fav;break;
    case 'prev':case 'next':week=add(week,a==='next'?7:-7);day='';calendar=false;break;
    case 'backMonth':case 'forwardMonth':{
      const current=date((day||add(week,3)).slice(0,8)+'15');
      current.setUTCMonth(current.getUTCMonth()+(a==='backMonth'?-1:1));
      week=monday(iso(current));day='';break;
    }
    case 'calendar':calendar=!calendar;break;
    case 'jump':case 'day':day=a==='day'?b.dataset.day:'';week=monday(b.dataset.day);calendar=false;break;
    case 'allweek':day='';calendar=false;break;
    case 'today':week=monday(now);day='';calendar=false;break;
    case 'reset':clearFilters();break;
    case 'reload':refreshNews(true);return refresh(true);
    case 'share':return share();
    case 'copyPublic':if(!__OINTXE_DEMO__)return shareLink(publicOrigin+'/');return;
    case 'ics':if(modal.open)modal.close();return download(shown.filter(confirmed));
    case 'matchReport':return __OINTXE_DEMO__?undefined:matchReport(b,id);
    case 'backResult':
      if(selectedGame){matchDetail(selectedGame);modal.querySelector('[data-a="matchReport"]')?.focus();}
      return;
    case 'matchIcs':return download([selectedGame]);
    case 'close':return modal.close();
    case 'teamTab':if(tab==='actas'){location.hash='estadisticas/actas/'+routes()[1];return;}teamTab=tab;break;
    case 'statsTab':
      statsTab=tab;
      history.replaceState(null,'','#estadisticas/'+tab+(tab==='actas'&&sheetChoice?'/'+sheetChoice:''));
      break;
    case 'expand':{
      const open=b.closest('.tableBox').querySelector('.fullTable').classList.toggle('expanded');
      b.setAttribute('aria-expanded',String(open));
      b.textContent=open?t('Menos columnas','Zutabe gutxiago'):t('Más columnas','Zutabe gehiago');
      return;
    }
    case 'reports':resetBoard();break;
    case 'sheetFilter':listFilter=id;break;
    case 'box':showFeb=id==='feb';rankSort=showFeb?'rating':'points';break;
    case 'usePlayer':return usePlayer(id);
    case 'names':if(!__OINTXE_DEMO__){
      if(!editor||!board)return;
      const current=board;
      const heading=`<div class="bar"><h2>${t('Unificar nombres','Izenak bateratu')}</h2>${iconBtn('close',X,t('Cerrar','Itxi'))}</div><h3>${esc(label(sheetChoice))}</h3>`;
      return namesPanel({modal,board,rows:rowsFor(data,board),t,eu,esc,heading,
        dates:id=>simple(games.find(g=>g.id===id).day),
        refresh:()=>{
          if(current!==board)return;
          if(modal.querySelector('#linkForm'))modal.close();
          render();notify(t('Nombres actualizados','Izenak eguneratu dira'));
        }});
    }return;
    case 'febGame':return __OINTXE_DEMO__?leagueGameDetail(id):undefined;
    case 'player':return profile(id);
    case 'edit':return __OINTXE_DEMO__?undefined:edit(id);
    case 'add':$('#lines').insertAdjacentHTML('beforeend',playerRow());return totals();
    case 'remove':b.closest('tr').remove();return totals();
    case 'column':return goColumn(b.closest('.febJump').nextElementSibling.querySelector('table'),id);
    case 'sort':{
      const scroll=$('.sheetRoster .scroll')?.scrollLeft;
      rankSort=id;
      render();
      if(scroll) $('.sheetRoster .scroll').scrollLeft=scroll;
      return;
    }
    default:return;
  }
  render();
});
function remember(snapshot,baseline=null){
  if(archive)return;
  const previous=read('schedule',null)??(baseline?.version===1?trackSchedule(null,baseline,now):null);
  schedule=trackSchedule(previous,{...snapshot,games:agendaGames(snapshot)},now);
  save('schedule',schedule);
}
function apply(snapshot) {
  ids=orderedTeams(snapshot.teams);
  const current=monday(now);
  const automatic=games&&location.hash==='#agenda'&&!day&&!group&&!place&&!fav&&!calendar&&
    !weekGames(current).length&&week===homeSchedule(games,now).week;
  games=orderedGames(agendaGames(snapshot),ids);
  if(automatic&&weekGames(current).length)week=current;
  data={...snapshot,games};
  lf=ids.find(id=>id.startsWith('smartlog-lf2'))||ids[0];
  eligible=coverage(data);
  rivalCrest=crestIndex(data.stages);
  pilot=ids.find(id=>team(id).pilot&&eligible.has(id))||ids.find(id=>eligible.has(id));
  if((board||loadingReports)&&!modal.open)resetBoard();
  stars=new Set([...stars].filter(id=>ids.includes(id)));
  if(!ids.includes(leader))leader=lf;
}
async function json(url) {
  const r=url==='/api/agenda'?await clubRequest(url):await fetch(url,{cache:'no-store'});
  if(!r.ok)throw Error('HTTP '+r.status);
  return r.json();
}
let checking=false;
async function refresh(explicit=false) {
  if(archive){if(explicit)location.reload();return;}
  if(checking||!data)return;
  // Otra pestaña puede haber descargado ya una versión más reciente.
  const copy=read('public',null);
  if(!modal.open&&copy?.season===currentSeason&&copy.version===1&&newerAgenda(copy,data)){
    remember(copy);apply(copy);render();
  }
  if(!explicit&&!shouldCheck(read('checked-v2',null),data.updated))return;
  checking=true;
  try {
    const response=await clubRequest('/api/agenda',undefined,explicit);
    if(!response.ok)throw Error();
    const reserve=response.headers.get('X-Ointxe-Agenda')==='reserva';
    const snapshot=await response.json();
    if(snapshot.season!==currentSeason||snapshot.version!==1||!snapshot.games?.length||!Number.isFinite(Date.parse(snapshot.updated)))throw Error();
    if(newerAgenda(snapshot,data)){
      remember(snapshot,copy);
      save('public',snapshot);
      if(!modal.open||selectedGame){
        apply(snapshot);render();
        if(!reserve)notify(t('Agenda actualizada','Agenda eguneratuta'));
      }
    } else if(explicit&&!reserve)notify(t('Estás viendo la última actualización','Azken bertsioa ikusten ari zara'));
    if(reserve){
      notify(t('Sin conexión con la agenda. Mostramos la última copia disponible.','Ezin da agenda eguneratu. Eskuragarri dagoen azken kopia erakusten dugu.'));
      return;
    }
    if(!schedule)remember(data);
    save('checked-v2',{version:snapshot.updated,at:Date.now()});
  }catch{if(explicit)notify(t('Usando la última copia de la agenda','Agendaren azken kopia erabiltzen'));}
  finally {checking=false;}
}
async function boot() {
  const saved=archive?null:read('public',null);
  const copy=saved?.season===currentSeason?saved:null;
  const snapshot=archive?await json('/api/agenda/'+seasonSlug(archive)):await json('/temporada.json').catch(()=>copy||json('/api/agenda'));
  if(snapshot.season!==(archive||currentSeason))throw Error('Temporada');
  apply(copy?.version===1&&newerAgenda(copy,snapshot)?copy:snapshot);
  // Una copia incluida en el paquete no es evidencia de una visita anterior.
  if(!archive&&(copy?.version===1||read('schedule',null)))remember(data,copy);
  if(now<games[0].day||now>add(games.at(-1).day,28))week=monday(data.updated.slice(0,10));
  render();
  if(__OINTXE_PORTAL__)attachLogin({t,render,notify});
  if(!__OINTXE_DEMO__)json('/api/perfil').then(value=>{
    session=value;
    editor=value.editor===true;
    publisher=value.publisher===true||editor;
    canPosters=value.posters===true||publisher;
    if(lastPage==='estadisticas'&&['actas','jugadoras','demo'].includes(routes()[1])&&editor)statsTab='actas';
    if(canPosters||session.admin||['admin','acceso','estadisticas'].includes(lastPage))render();
    refreshNews();
  }).catch(()=>{publisher=false;if(['admin','acceso','estadisticas'].includes(lastPage))render();});
  if(__OINTXE_PORTAL__){
    const recheck=async()=>{
      if(!canPosters&&!session.admin)return;
      const p=await json('/api/perfil').catch(()=>null);
      if(p&&JSON.stringify(p)!==JSON.stringify(session)){
        panel?.reset();
        main.replaceChildren();
        location.reload();
      }
    };
    window.addEventListener('pageshow',e=>{if(e.persisted)recheck();});
    window.addEventListener('focus',recheck);
    if(typeof setInterval==='function')setInterval(()=>{if(!document.hidden)recheck();},300000);
  }
  refresh();
  document.addEventListener('visibilitychange',()=>{
    if(!document.hidden&&!modal.open){
      const today=madrid();
      if(today!==now){
        if(week===monday(now)&&!day)week=monday(today);
        now=today;
        if(!archive)remember(data);
        if(['inicio','actualidad','noticia','agenda','club','favoritos','equipo'].includes(lastPage))render();
      }
      refresh();
      refreshNews();
      if(board&&lastPage==='estadisticas'&&Date.now()-board.fetched>30*60*1000){
        resetBoard();render();
      }
    }
  });
  window.addEventListener('online',()=>{refresh();refreshNews(true);});
  if('serviceWorker' in navigator&&location.protocol==='https:')navigator.serviceWorker.register('/sw.js').catch(()=>{});
}
boot().catch(err=>{
  console.error(err);
  main.innerHTML=`<div class="empty">${t('No se pudo abrir la agenda.','Ezin izan da agenda ireki.')}<a class="btn" href="/">${t('Reintentar','Saiatu berriro')}</a></div>`;
});
function actaMeter(r){
  if(!r.total)return '';
  const n=r.included-r.partial;
  return `<span class="actaMeter">
    <i aria-hidden="true"><i style="width:${100*n/r.total}%"></i><i style="width:${100*r.partial/r.total}%"></i></i>
    <span>${t('Actas','Aktak')} ${r.included}/${r.total}${r.partial?' · '+r.partial+' '+t(r.partial===1?'parcial':'parciales','partzial'):''}</span>
  </span>`;
}
function teamHistory(rows,sheets,counts){
  const best=topGames(sheets),labels=statTitles();
  const cups=rows.filter(r=>stage(r.g)?.kind==='cup');
  const label=t('Actas del equipo','Taldearen aktak');
  return `<details class="teamHistory">
    <summary>${label} · ${counts.included-counts.partial} ${t('completas','oso')} · ${counts.partial} ${t('parciales','partzial')} · ${counts.total-counts.included} ${t('pendientes','falta dira')}</summary>
    ${cups.length&&cups.length<rows.length?`<div>${t('Liga y fases','Liga eta faseak')} ${actaMeter(breakdown(rows.filter(r=>stage(r.g)?.kind!=='cup')))}</div>
      <div>${t('Copa','Kopa')} ${actaMeter(breakdown(cups))}</div>`:actaMeter(counts)}
    ${best.length?`<h3>${t('Máxima anotación registrada · equipo y temporada','Taldeko puntu gehien partida batean · denboraldia')}</h3>${best.map(r=>{
      const g=rows.find(x=>x.g.id===r.id)?.g;
      return g?`<button class="textlink" data-a="edit" data-id="${esc(g.id)}">${esc(r.name)} · ${r.points} ${labels.points} · ${simple(g.day)} · ${esc(title(g.homeId===sheetChoice?g.away:g.home))}</button>`:'';
    }).join('')}`:''}
  </details>`;
}
function trajectory(person){
  if(!person?.stages?.length)return '';
  const rows=person.stages,labels=statTitles();
  const {total,best,years}=summarize(rows);
  const max=Math.max(1,...years.map(y=>y.points/y.games));
  const stats=r=>`<span class="careerStats"><span>${r.games} ${labels.pj}</span><span>${r.games?r.points:'–'} ${labels.points}</span><strong>${mean(r)} ${labels.avg}</strong></span>`;
  return `<section class="trajectory">
    <div class="historyHead"><h3>${t('Trayectoria en Ointxe','Ointxen egindako ibilbidea')}</h3>${stats(total)}</div>
    ${total.incomplete?`<p>${t('Datos parciales. La media incluye los partidos jugados que constan en las actas, también los de cero puntos.','Datu partzialak. Aktetan jokatutako partida gisa jasotakoak erabili dira batezbestekoan, baita punturik gabekoak ere.')}</p>`:''}
    ${rows.map(r=>{
      const split=splitStage(r);
      return `<div class="careerRow"><a href="${sportsUrl(r.season,'estadisticas/actas/'+esc(r.team))}">
        <b>${esc(r.season)}</b><span class="careerTeam">${esc(title(r.label))}<small>${esc(tr(r.category))}</small></span>
        ${actaMeter(r)}${stats(r)}</a>
        ${split.length?`<details><summary>${t('Liga y copa','Liga eta kopa')}</summary>${split.map((s,i)=>`<div><span>${i?t('Copa','Kopa'):t('Liga y fases','Liga eta faseak')}</span>${actaMeter(s)}${stats(s)}</div>`).join('')}</details>`:''}
      </div>`;
    }).join('')}
    ${best||years.length>1?`<details class="evolution"><summary>${t('Evolución y mejor partido','Bilakaera eta partidarik onena')}</summary>
      ${years.length>1?`<h4>${t('Puntos por partido y temporada','Puntuak partidako eta denboraldiko')}</h4>${years.map(y=>`<div><b>${esc(y.season)}</b>
        <span aria-hidden="true"><i style="width:${100*y.points/y.games/max}%"></i></span>
        <strong>${mean(y)} ${labels.avg}${y.incomplete?'*':''}</strong><small>${y.games} ${labels.pj}</small></div>`).join('')}
        ${total.incomplete?`<small>* ${t('Temporada con actas pendientes o parciales','Akta batzuk falta dira edo partzialak dira')}</small>`:''}`:''}
      ${best?`<p><b>${t('Máximo registrado','Jasotako gehienekoa')} · ${best.high} ${labels.points}</b> · ${esc(title(best.label))} – ${esc(title(best.opponent))} · ${esc(fmt(best.day,{year:'numeric',month:'short',day:'numeric'}))}</p>`:''}
    </details>`:''}
  </section>`;
}
function profile(id) {
  if(!board||(!__OINTXE_DEMO__&&!editor))return;
  const sheets=__OINTXE_DEMO__?board.rows.filter(r=>r.report).map(r=>r.report):rosterView(board,rowsFor(data,board),false).valid;
  const p=playerStats(sheets).find(row=>norm(row.name)===id);
  if(!p)return;
  const person=board.careers?.find(r=>r.names.includes(id));
  const lines=teamGames(sheetChoice).map(g=>{
    const report=sheets.find(r=>r.id===g.id);
    return {g,line:report?.players.find(row=>norm(row.name)===id)};
  }).filter(({line})=>line);
  const chart=lines.map(({g,line})=>`<button class="statBar" data-a="${gameAction}" data-id="${esc(g.id)}" title="${simple(g.day)} · ${esc(title(g.homeId===sheetChoice?g.away:g.home))}"><span>${line.played===false?'–':line.points}</span><i style="height:${Math.max(3,Math.round(line.points/Math.max(1,p.max)*115))}px"></i><small>${simple(g.day)}</small></button>`).join('');
  modal.className=__OINTXE_DEMO__?'wideModal league':'wideModal';
  modal.innerHTML=`<div class="bar"><span class="tag">${__OINTXE_DEMO__?'FEB ·':I(LockKeyhole,15)} ${esc(label(sheetChoice))}</span>${iconBtn('close',X,t('Cerrar','Itxi'))}</div>
    <h2>${esc(person?.name||p.name)}</h2>
    ${trajectory(person)}
    <div class="summaryLine">${p.pj} ${statTitles().pj} <em>·</em> ${p.points} ${statTitles().points} <em>·</em> ${mean({points:p.points,games:p.pj})} ${statTitles().avg} <em>·</em> ${t('Máximo','Gehienez')} ${p.max}</div>
    <div class="statBars">${chart}</div>
    <p>${__OINTXE_DEMO__?t('Toca una barra para ver las estadísticas del partido.','Sakatu barra bat partidako estatistikak ikusteko.'):t('Toca una barra para abrir el acta. Los dorsales pueden cambiar de un partido a otro.','Sakatu barra bat akta irekitzeko. Dortsalak aldatu egin daitezke partiden artean.')}</p>
    ${febDetail(lines)}
    <div class="scroll"><table class="roster"><thead><tr><th>${t('Rival','Aurkaria')}</th><th>#</th>${statHead('points free_throws twos threes fouls started')}</tr></thead>
    <tbody>${lines.reverse().map(({g,line})=>`<tr><td><button class="textlink" data-a="${gameAction}" data-id="${esc(g.id)}">${simple(g.day)} · ${esc(title(g.homeId===sheetChoice?g.away:g.home))}</button></td><td>${esc(line.number)}</td><td>${line.points}</td><td>${line.free_throws??'–'}</td><td>${line.twos??'–'}</td><td>${line.threes??'–'}</td><td>${line.fouls??'–'}</td><td>${line.started===null?'–':line.started?t('Sí','Bai'):t('No','Ez')}</td></tr>`).join('')}</tbody></table></div>`;
  if(__OINTXE_DEMO__)showLeagueDialog();else modal.showModal();
}
function compareLF2() {
  const league=team(lf).entries.find(e=>e.stage.endsWith('-feb-lf2-b'));
  const all=league?stage(league).table.filter(r=>r.totals?.games):[];
  const club=all.find(r=>r.club===lf),opts=all.filter(r=>r.club!==lf);
  const next=teamGames(lf).find(g=>upcoming(g)&&g.stage===league?.stage);
  const rival=opts.find(r=>r.name===opponent)||opts.find(r=>[next?.home,next?.away].includes(r.name))||opts[0];
  const source=link('https://baloncestoenvivo.feb.es/estadisticas.aspx?g=9&t=2026&nm=lf2',t('Estadísticas FEB','FEB estatistikak'));
  if(!club||!rival)return empt(t('La FEB aún no ofrece datos comparables para esta jornada.','FEBek oraindik ez dauka jardunaldi honetako datu alderagarririk.'),source);
  const labels={points:t('Puntos','Puntuak'),rebounds:t('Rebotes','Erreboteak'),assists:t('Asistencias','Asistentziak'),steals:t('Recuperaciones','Berreskuratzeak'),turnovers:t('Pérdidas','Galdutako baloiak'),blocks:t('Tapones','Txapelak'),rating:t('Valoración','Balorazioa'),two:t('Tiros de dos','Biko jaurtiketak'),three:t('Triples','Hirukoak'),free:t('Tiros libres','Jaurtiketa libreak')};
  function value(row,key){
    const v=row.totals[key];
    return Array.isArray(v)?(v[1]?100*v[0]/v[1]:null):v/row.totals.games;
  }
  const format=(row,key)=>{
    const v=value(row,key),raw=row.totals[key];
    return v===null?'–':v.toFixed(1).replace('.',',')+(Array.isArray(raw)?'%<small>'+raw.join('/')+'</small>':'');
  };
  const crest=row=>`<div>${badge(row.name,row.club,61,league.stage)}<b>${esc(title(row.name))}</b><small>${row.position}${t("º",".")} · ${row.won}–${row.lost}</small></div>`;
  return `<div class="columns"><section class="panel comparison">
    <div class="tableHead"><h2>${tr('Liga Femenina 2')} · B</h2>${source}</div>
    <label class="picker wide">${I(Users,17)}<select id="opponent" aria-label="${t('Elegir rival','Aukeratu aurkaria')}">${opts.map(row=>`<option value="${esc(row.name)}" ${rival===row?'selected':''}>${esc(title(row.name))}</option>`).join('')}</select>${I(ChevronDown,15)}</label>
    <div class="faceoff">${crest(club)}<div class="v"><small>${t('Por partido','Partidako')}</small></div>${crest(rival)}</div>
    ${Object.keys(labels).map(key=>{
      const a=value(club,key),b=value(rival,key);
      const width=n=>Math.max(0,100*n/Math.max(a,b,1));
      return `<div class="versusStat"><b>${format(club,key)}</b><div class="meter"><i style="width:${width(a)}%"></i></div><span>${labels[key]}</span><div class="meter"><i style="width:${width(b)}%"></i></div><b>${format(rival,key)}</b></div>`;
    }).join('')}
    <p>${club.played} ${t('partidos de Smartlog y','Smartlogen partida eta')} ${rival.played} ${t('del rival. Los tiros muestran el porcentaje y los aciertos sobre intentos acumulados.','aurkariarenak. Jaurtiketetan ehunekoa eta guztizko saiakeretatik sartutakoak agertzen dira.')}</p>
  </section><aside>${miniTable(lf)}${featured(next)}</aside></div>`;
}
