import {add,involves,monday,norm,ours,points,record,title} from './domain.mjs';
import {formatDate,localize} from './language.mjs';
import {asStory,newArticle} from './news.mjs';

export const clubPages={
  club:['/es/club/','/kluba/'],school:['/es/saskieskola-es/','/saskieskola/'],
  members:['/es/hazte-socio/','/egin-zaitez-bazkide/'],shop:['/es/tienda/','/denda/'],
  campus:['/es/campus-de-navidad/','/gabonetako-kanpusa/'],
  partners:['/es/patrocinadores/','/babesleak/'],docs:['/es/documentos/','/dokumentuak/']
};
export const official=(key,eu)=>'https://ointxe.eus'+clubPages[key][eu?1:0];
export const youthLevels=['Júnior','Cadete','Infantil','Mini','Benjamín'];
export function teamLevel(category) {
  const name=norm(category);
  return youthLevels.find(v=>name.includes(norm(v)))||'Sénior';
}
const off=g=>g.archived||['postponed','suspended','cancelled'].includes(g.status);
const scored=g=>!off(g)&&g.score?.length===2&&g.score.every(Number.isInteger);
const stamp=g=>g.day+(g.hour||'99');
const order=(a,b)=>stamp(a).localeCompare(stamp(b));
const dayText=(d,eu)=>formatDate(d,{weekday:'long',day:'numeric',month:'long'},eu);

export function homeSchedule(games,today,filter=()=>true) {
  const list=games.filter(filter).sort(order);
  const next=list.filter(g=>!g.score&&!off(g)&&g.day>=today);
  const last=list.filter(g=>scored(g)&&g.day<=today).reverse();
  const week=next.length?monday(next[0].day):'';
  const previous=last.length?monday(last[0].day):'';
  return {week,previous,fixtures:next.filter(g=>g.day<=add(week,6)),finals:last.filter(g=>g.day>=previous)};
}

// Los titulares se calculan solo con el marcador federativo y la tabla de la fase correspondiente.
function gameStory(data,g,all,today,eu) {
  const t=(es,eus)=>eu?eus:es;
  const id=ours(g),team=data.teams[id];
  const lf=g.id.startsWith('feb-'),youth=teamLevel(team.category)!=='Sénior';
  const isOndoan=norm(team.name)==='ondoan ointxe';
  const name=title(team.name),rival=title(g.homeId?g.away:g.home);
  const [a,b]=points(g,id),delta=a-b;
  const stage=data.stages[g.stage],stats=stage?.table?.find(r=>r.club===id);
  const played=all.filter(x=>x.stage===g.stage&&involves(x,id)&&scored(x)&&x.day<=g.day);
  const form=record(played,id);
  const label=lf?localize(team.category,eu):youth?t('Cantera','Harrobia'):localize(team.category,eu);
  const photo=lf?'smartlog':isOndoan?'ondoan':youth?'harrobia':'eskola';
  const when=dayText(g.day,eu);
  const location=[g.venue?.replace(/^pol\.\s*/i,'').replace(/ \([^)]+\)$/,''),g.town].filter(Boolean).map(title).join(' · ');
  const round=localize(g.round,eu);
  const more=all.find(x=>involves(x,id)&&x.day>g.day&&x.day>=today&&!x.score&&!off(x));
  const balance=t(
    `En esta fase, ${name} ha ganado ${form.won} de ${form.n} partidos. Suma ${form.pf} puntos a favor y ${form.pa} en contra.`,
    `Fase honetan ${form.n} partidatik ${form.won} irabazi ditu taldeak. ${form.pf} puntu sartu ditu eta ${form.pa} jaso.`
  );
  const details=[t(`El resultado oficial del ${when} fue ${title(g.home)} ${g.score.join('–')} ${title(g.away)}.`,
    `${title(g.home)} eta ${title(g.away)} taldeen arteko partidaren emaitza ofiziala ${g.score.join('–')} izan zen.`),balance];
  const meta=[round,location].filter(Boolean).join(' · ');
  const result=t(delta>0?'Victoria':delta===0?'Empate':'Derrota',delta>0?'Garaipena':delta===0?'Berdinketa':'Porrota');
  let headline=`${title(g.home)} ${g.score.join('–')} ${title(g.away)}`;
  if(delta===1)headline=t(`${name} gana por un punto${g.town?' en '+title(g.town):''}`,`Puntu bakarreko garaipena ${name} taldearentzat`);
  if(delta>1&&g.homeId)headline=t(`${name} se impone en casa por ${a}–${b}`,`${name} nagusi etxean, ${a}–${b}`);
  let lines=delta>0?t(['Victoria de',name],[name,'irabazle']):t(['La jornada de',name],[name,'jardunaldiz jardunaldi']);
  let intro=[localize(team.category,eu),result+' · '+g.score.join('–')].join('   /   ');
  if(delta===1&&youth) {
    lines=t(['Victoria por','un punto'],['Puntu bakarraz','irabazi dugu']);
    intro=t(`${name} supera a ${rival} por ${a}–${b}.`,`${name} taldeak ${a}–${b} irabazi dio ${rival} taldeari.`);
  }
  if(lf) {
    const group=localize(stage?.name||'',eu).split(' · ').find(s=>/grupo|multzoa/i.test(s));
    const home=record(played.filter(x=>x.homeId===id),id);
    const away=record(played.filter(x=>x.awayId===id),id);
    if(home.n&&away.n){
      details[1]=t(
        `El balance en casa es de ${home.won} victorias en ${home.n} partidos. A domicilio, ${name} ha ganado ${away.won} de ${away.n} encuentros.`,
        `Etxean ${home.n} partidatik ${home.won} irabazi ditu taldeak, eta etxetik kanpo, ${away.n} partidatik ${away.won}.`
      );
      details.push(t(
        `Con ${form.pf} puntos anotados y ${form.pa} recibidos, la diferencia de puntos en liga es de ${form.pf-form.pa>0?'+':''}${form.pf-form.pa}.`,
        `Ligan ${form.pf} puntu sartu ditu taldeak eta ${form.pa} jaso. Aldea ${form.pf-form.pa>0?'+':''}${form.pf-form.pa} puntukoa da.`
      ));
    }
    const first=stats?.position===1&&stats.played===form.n&&stats.won===form.won&&form.n>0;
    const december=g.day.slice(0,7)===today.slice(0,7)&&today.slice(5,7)==='12'&&
      more&&more.day.slice(0,4)>today.slice(0,4)&&!all.some(x=>involves(x,id)&&x.day>g.day&&x.day.slice(0,4)===today.slice(0,4)&&!off(x));
    if(first) {
      lines=december?t(['Cerramos el año','como líderes'],['Urtea lider','amaitu dugu']):t([name,'en lo más alto'],[name,'sailkapenburu']);
      headline=lines.join(' ');
      intro=t(`${name} lidera ${group?'el '+group.replace(/^Grupo/,'grupo'):'la clasificación'} con ${form.won} victorias en ${form.n} partidos.`,
        `${name} ${group?group.replace(/multzoa$/i,'multzoko'):'sailkapeneko'} liderra da, ${form.n} partidatik ${form.won} irabazita.`);
    }else{
      intro=`${title(g.home)} ${g.score.join('–')} ${title(g.away)}. ${round} · ${label}`;
    }
  }
  return {key:g.id,day:g.day,label,photo,headline,lines,intro,meta,details,game:g,more,team:id};
}

function editorial(today,eu,archive=false) {
  const t=(es,eus)=>eu?eus:es;
  const items=[];
  if(today>='2026-12-01'&&(archive||today<='2026-12-30'))items.push({
    key:'kanpusa-2026',day:'2026-12-21',label:t('Saskieskola','Saskieskola'),photo:'campus',
    headline:t('El Campus de Navidad vuelve a Musakola','Gabonetako kanpusa Musakolan'),
    lines:t(['Navidad en','Musakola'],['Gabonak','Musakolan']),
    intro:t('Seis jornadas de tecnificación en Arrasate del 21 al 30 de diciembre.','Sei teknifikazio jardunaldi Arrasaten, abenduaren 21etik 30era.'),
    meta:'Musakola · Arrasate',
    details:[
      t('El polideportivo de Musakola acoge el campus los días 21, 23, 24, 28, 29 y 30 de diciembre. Las sesiones están dirigidas a quienes nacieron entre 2009 y 2018.','Musakola kiroldegian izango da kanpusa, abenduaren 21ean, 23an, 24an, 28an, 29an eta 30ean. 2009tik 2018ra bitartean jaiotakoentzat da.'),
      t('Los grupos trabajan el control del balón, las finalizaciones, el tiro y la toma de decisiones en el uno contra uno.','Taldeek baloiaren kontrola, amaierak, jaurtiketa eta buruz buruko egoeretan erabakiak hartzea landuko dituzte.')
    ],url:official('campus',eu),action:t('Consultar el programa','Ikusi egitaraua')
  });
  if(today>='2026-10-21')items.push({
    key:'ointxapeldunak',day:'2026-10-21',label:t('Baloncesto inclusivo','Saskibaloi inklusiboa'),photo:'ointxapeldunak',
    headline:t('Ointxapeldunak abre la cancha a nuevas incorporaciones','Ointxapeldunak taldeak ateak zabalik ditu'),
    lines:['Ointxapeldunak',t('en la cancha','kantxan')],
    intro:t('El equipo de baloncesto inclusivo de Ointxe invita a participar a jugadores, jugadoras y voluntariado.','Ointxeko saskibaloi inklusiboko taldeak jokalariak eta boluntarioak gonbidatu ditu parte hartzera.'),
    details:[t('Smartlog Ointxapeldunak ha empezado la temporada con caras nuevas y reencuentros. Para jugar o colaborar con el equipo, escribe al club a ointxe@ointxe.eus.','Aurpegi berriekin eta aspaldiko lagunekin hasi du denboraldia Smartlog Ointxapeldunak taldeak. Jokatu edo lagundu nahi baduzu, idatzi klubari ointxe@ointxe.eus helbidera.')],
    url:'https://es.linkedin.com/posts/ointxe-arrasate-saskibaloi-taldea_smartlog-group-ointxapeldunak-berriro-activity-7518559647386042369-IcSA',
    action:t('Publicación del club','Klubaren argitalpena')
  });
  return items;
}

// Las noticias ya existentes pasan a ser editables conservando sus enlaces.
export function initialNews(){
  const originals=editorial('2026-12-23',false),translations=editorial('2026-12-23',true);
  const fields=s=>({title:s.headline,intro:s.intro,body:s.details.join('\n'),url:s.url,action:s.action});
  return originals.map((s,i)=>({
    id:s.key,revision:0,archived:false,draft:null,
    live:{...newArticle(s.key),category:i?'inclusive':'campus',photo:s.photo,start:s.day+'T09:00',
      end:i?'':'2026-12-31T00:00',es:fields(s),eu:fields(translations[i])}
  }));
}

export function matchArticle(id,data,today,gameId){
  const g=data.games.find(g=>g.id===gameId&&scored(g)&&g.day<=today);
  if(!g)return null;
  const base=newArticle(id);
  const all=[...data.games].sort(order);
  for(const lang of ['es','eu']){
    const story=gameStory(data,g,all,today,lang==='eu');
    base[lang]={...base[lang],title:story.headline.slice(0,130),intro:story.intro,body:story.details.join('\n')};
    base.photo=story.photo;
    base.team=story.team;
  }
  return {...base,game:gameId,category:'game'};
}

function manualNews(data,today,eu,archive=false){
  const {items=[],hidden=[]}=data.news||{};
  const defaults=editorial(today,eu,archive).filter(s=>!hidden.includes(s.key));
  return [...items.map(p=>asStory(p,data,eu)),...defaults];
}

export function homeEdition(data,today,eu=false) {
  const all=[...data.games].sort(order),current=all.filter(g=>g.day<=today&&scored(g)).reverse();
  const lf=all.filter(g=>g.id.startsWith('feb-'));
  const next=lf.find(g=>!g.score&&!off(g)&&g.day>=today&&g.hour&&g.status!=='pending');
  const latest=current.find(g=>g.id.startsWith('feb-'));
  const recent=new Set(),reports=[];
  for(const g of current) {
    const team=data.teams[ours(g)];
    if(!team)continue;
    const topic=g===latest?'lf2':norm(team.name)==='ondoan ointxe'?'ondoan':teamLevel(team.category)!=='Sénior'?'youth':'';
    if(topic&&!recent.has(topic)) {
      recent.add(topic);
      reports.push(gameStory(data,g,all,today,eu));
    }
  }
  const manual=manualNews(data,today,eu);
  const hasReport=g=>manual.some(s=>s.game?.id===g.key);
  const stories=[...manual,...reports.filter(g=>!hasReport(g))].sort((a,b)=>(b.stamp||b.day).localeCompare(a.stamp||a.day));
  const main=latest&&stories.find(x=>x.key===latest.id||x.game?.id===latest.id);
  const preview=next&&(!latest||latest.day<add(today,-10))?{
    key:'previa-'+next.id,day:next.day,photo:'smartlog',label:localize(data.teams[ours(next)].category,eu),
    headline:`${title(next.home)} – ${title(next.away)}`,
    lines:eu?['Hurrengo','partida']:['Próxima','jornada'],
    intro:`${title(next.home)} – ${title(next.away)} · ${dayText(next.day,eu)}`,target:'#partido/'+next.id
  }:null;
  const primary=preview||main;
  const slots=[1,2,3].map(n=>stories.filter(s=>s.slot===n).sort((a,b)=>b.rank-a.rank)[0]);
  const choices=[primary,...stories.filter(s=>s!==primary)].filter(Boolean);
  for(let i=0;i<slots.length;i++){
    if(!slots[i])slots[i]=choices.find(s=>!slots.includes(s)&&!slots.some(x=>x?.photo===s.photo))||choices.find(s=>!slots.includes(s));
  }
  const slides=slots.filter(Boolean);
  const others=stories.filter(s=>s!==slides[0]);
  if(!slides.length)slides.push({
    key:'club',photo:'eskola',label:'Arrasate',headline:'Ointxe Saskibaloia',lines:['Ointxe','Saskibaloia'],
    intro:eu?'Ezagutu gure taldeak eta haien egutegia.':'Conoce a nuestros equipos y consulta su calendario.',
    target:'#equipos'
  });
  const schedule=homeSchedule(all,today);
  return {slides,stories,front:others.slice(0,3),featured:next||latest||schedule.fixtures[0]||schedule.finals[0],schedule};
}

export function readStory(data,today,eu,key) {
  const game=data.games.find(g=>g.id===key&&g.day<=today&&scored(g));
  if(game)return gameStory(data,game,[...data.games].sort(order),today,eu);
  return manualNews(data,today,eu,true).find(s=>s.key===key);
}
