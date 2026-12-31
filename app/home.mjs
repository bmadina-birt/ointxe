import {add,involves,monday,norm,ours,points,record,title} from './domain.mjs';
import {formatDate,localize} from './language.mjs';
import {asStory,newArticle,latestCampus} from './news.mjs';
import {teamLevel,byTime} from './team-order.mjs';

export const clubPages={club:'club',archive:'archivo',partners:'patrocinadores',docs:'documentos',school:'saskieskola',campus:'campus',members:'socios',shop:'tienda'};
export const official=key=>'#club/'+clubPages[key];
export {teamLevel,youthLevels} from './team-order.mjs';
const off=g=>g.archived||['postponed','suspended','cancelled'].includes(g.status);
const scored=g=>!off(g)&&g.score?.length===2&&g.score.every(Number.isInteger);
// Los amistosos aparecen en los últimos resultados, sin generar crónicas de liga.
const competitionResult=g=>!g.friendly&&scored(g);
const dayText=(d,eu)=>formatDate(d,{weekday:'long',day:'numeric',month:'long'},eu);

export function homeSchedule(games,today,filter=()=>true) {
  const list=games.filter(filter).sort(byTime);
  const next=list.filter(g=>!g.score&&!off(g)&&g.day>=today);
  const last=list.filter(g=>scored(g)&&g.day<=today).sort((a,b)=>byTime(b,a));
  const week=next.length?monday(next[0].day):'';
  const previous=last.length?monday(last[0].day):'';
  return {week,previous,fixtures:next.filter(g=>g.day<=add(week,6)),finals:last.filter(g=>g.day>=previous)};
}

function consecutiveWins(games,id){
  let wins=0;
  for(let i=games.length-1;i>=0;i--){
    const [us,them]=points(games[i],id);
    if(us<=them||!them)break;
    wins++;
  }
  return wins;
}

const hallName=g=>g.venue?.match(/^pol\.\s+([^()]+)$/i)?.[1];

// Los titulares se calculan solo con el marcador federativo y la tabla de la fase correspondiente.
function gameStory(data,g,all,today,eu) {
  const t=(es,eus)=>eu?eus:es;
  const id=ours(g),team=data.teams[id];
  const lf=g.id.startsWith('feb-'),youth=teamLevel(team.category)!=='Sénior';
  const isOndoan=norm(team.name)==='ondoan ointxe';
  const name=title(team.name),rival=title(g.homeId?g.away:g.home);
  const [a,b]=points(g,id),delta=a-b;
  const number=n=>t(['','','dos','tres','cuatro','cinco','seis','siete','ocho','nueve','diez'],
    ['','','bi','hiru','lau','bost','sei','zazpi','zortzi','bederatzi','hamar'])[n]||String(n);
  const who=/ointxe$/i.test(name)?name+'k':name+' taldeak';
  const stage=data.stages[g.stage],stats=stage?.table?.find(r=>r.club===id);
  const phase=all.filter(x=>x.stage===g.stage&&involves(x,id)&&!x.archived&&x.status!=='cancelled');
  const results=phase.filter(scored);
  const played=results.filter(x=>byTime(x,g)<0||x.id===g.id);
  const form=record(played,id);
  // Solo afirmar rachas y primeras victorias cuando conocemos el historial hasta el partido.
  const complete=(!stats||(stats.played===results.length&&stats.won===record(results,id).won))&&
    !phase.some(x=>byTime(x,g)<=0&&!scored(x));
  const label=lf?localize(team.category,eu):youth?t('Cantera','Harrobia'):localize(team.category,eu);
  const photo=lf?'smartlog':isOndoan?'ondoan':youth?'harrobia':'eskola';
  const location=[g.venue?.replace(/^pol\.\s*/i,'').replace(/ \([^)]+\)$/,''),g.town].filter(Boolean).map(title).join(' · ');
  const round=localize(g.round,eu);
  const more=all.find(x=>involves(x,id)&&x.day>g.day&&x.day>=today&&!x.score&&!off(x));
  const meta=[round,location].filter(Boolean).join(' · ');
  const home=g.homeId===id;
  const score=g.score.join('–');
  const side=t(home?'en casa':'a domicilio',home?'etxean':'etxetik kanpo');
  const junior=/^junior /.test(norm(team.category));
  const girls=/\bfem/.test(norm(team.category));
  const juniorName=t(girls?'El júnior femenino':'El júnior masculino',girls?'Junior neskek':'Junior mutilek');
  const subject=junior?juniorName:name;
  const when=dayText(g.day,eu);
  const localName=title(g.home),visitor=title(g.away);
  const official=t(`El resultado oficial del ${when} fue ${localName} ${score} ${visitor}.`,
    `${localName} eta ${visitor} taldeen arteko partidaren emaitza ofiziala ${score} izan zen.`);
  const neutral=!a||!b||delta===0;
  let headline=`${localName} ${score} ${visitor}`;
  let lines=delta>0?t(['Victoria de',name],[name,'irabazle']):t(['La jornada de',name],[name,'asteburuan']);
  let intro=localize(team.category,eu);
  const details=[];
  if(neutral){
    // No deducir cómo se disputó un encuentro a partir de un 20–0.
    details.push(official);
    lines=t(['El resultado','de la jornada'],['Jardunaldiko','emaitza']);
  }else{
    const rivalName=rival.replace(/\b(De|Del|La|Las|Los|Y)\b/g,(word,i)=>i?word.toLowerCase():word);
    const venue=hallName(g);
    const hall=venue?' en '+title(venue):'';
    const result=delta>0?
      t(`${name} se impuso a ${rivalName}${hall} (${score}).`,
        `${who} ${rivalName} hartu du mendean (${score}).`):
      t(`${name} cayó ante ${rivalName}${hall} (${score}).`,
        `${rivalName} nagusitu da ${name} taldearen aurka (${score}).`);
    const previous=played.filter(x=>x.id!==g.id);
    const wins=consecutiveWins(previous,id);
    const sameCourt=previous.filter(x=>(x.homeId===id)===home);
    const last=sameCourt.at(-1);
    const homeOrAwayWins=consecutiveWins(sameCourt,id);
    const firstWin=complete&&delta>0&&form.won===1&&form.n>1;
    headline=delta>0?t(`${name} gana ${side}`,`${name} nagusi ${side}`):
      t(`${name} cae ante ${rivalName}`,`${rivalName} nagusi ${name} taldearen aurka`);
    intro=[localize(team.category,eu),round].filter(Boolean).join(' · ');
    if(Math.abs(delta)===1){
      headline=delta>0?t(`${subject} gana por la mínima${g.town?' en '+title(g.town):''}`,
        junior?`${juniorName} puntu bakarraz irabazi dute`:`Puntu bateko garaipena ${name} taldearentzat`):
        t(`${subject} cae por un punto`,`Puntu batez galdu du ${who}`);
      if(delta>0)lines=t(['Victoria por','un punto'],['Puntu bakarraz','irabazi dugu']);
    }
    details.push(result);
    if(firstWin){
      const rematch=previous.filter(x=>norm(x.homeId===id?x.away:x.home)===norm(rival)).at(-1);
      intro=t(`${name} logró ${side} su primera victoria de la fase.`,
        `${who} ${side} lortu du fase honetako lehen garaipena.`);
      if(rematch&&rematch.score.every(n=>n>0)&&points(rematch,id)[0]<points(rematch,id)[1]){
        const month=formatDate(rematch.day,{month:'long'},eu);
        const place=hallName(rematch);
        const away=place?' en '+title(place):'';
        const court=place?' '+title(place)+' kiroldegian':'';
        const then=month[0].toUpperCase()+month.slice(1)+'n';
        intro=t(`${name} logró su primera victoria de la fase${hall||' '+side} (${score}).`,
          `${who} fase honetako lehen garaipena lortu du ${venue?title(venue)+' kiroldegian':side} (${score}).`);
        details[0]=t(`En ${month}, ${rivalName} se había impuesto${away}. Esta vez, ${home?'el triunfo se quedó en casa':'la victoria viajó a Arrasate'}.`,
          `${then}, ${rivalName} nagusitu zen${court}. Oraingoan, berriz, ${home?'garaipena etxean geratu da':'gureek etxera ekarri dute garaipena'}.`);
      }
    }else if(complete&&delta>0&&wins>=2){
      intro=t(`${name} encadena ${number(wins+1)} victorias en esta fase.`,
        `${who} azken ${number(wins+1)} partidak irabazi ditu jarraian.`);
    }else if(complete&&delta>0&&homeOrAwayWins>0){
      const other=title(home?last.away:last.home);
      if(delta>1){
        headline=t(`${name} vuelve a ganar ${side}`,`${name} berriro nagusi ${side}`);
        lines=t(['Otra victoria',side],['Berriro nagusi',side]);
      }
      intro=t(`${name} se impuso a ${rivalName}${hall} (${score}).`,
        home?`${who} ${score} irabazi dio ${rivalName} taldeari.`:result);
      const date=formatDate(last.day,{day:'numeric',month:'long'},false);
      const [us,them]=points(last,id);
      const sameMargin=delta>1&&us-them===delta;
      const lastScore=last.score.join('–');
      details[0]=t(`El equipo lleva ${number(homeOrAwayWins+1)} victorias seguidas ${side}. El ${date} ya había superado a ${other}${sameMargin?' por el mismo margen':''} (${lastScore}).`,
        `${home?'Etxean':'Etxetik kanpo'} jokatutako azken ${number(homeOrAwayWins+1)} partidak irabazi ditu taldeak. `+
        (sameMargin?`Aurrekoan ere ${number(delta)} puntuko aldea atera zion ${other} taldeari (${lastScore}).`:
          `Aurrekoan ${other} menderatu zuen (${lastScore}).`));
    }else if(complete&&delta<0&&wins>=3){
      details[0]=t(`${rivalName} puso fin a la racha de ${number(wins)} victorias de ${name} (${score}).`,
        `${who} ${number(wins)} garaipen zeramatzan jarraian, baina oraingoan ${rivalName} nagusitu da (${score}).`);
    }
  }
  if(lf&&!neutral) {
    const group=localize(stage?.name||'',eu).split(' · ').find(s=>/grupo|multzoa/i.test(s));
    const atHome=record(played.filter(x=>x.homeId===id),id);
    if(complete&&atHome.n>=3&&atHome.won===atHome.n&&stats?.played===form.n){
      details.push(t(`En casa, ${name} ha ganado los ${number(atHome.n)} partidos que ha disputado hasta ahora en liga.`,
        `Etxean, berriz, ligako ${number(atHome.n)} partidak irabazi ditu taldeak.`));
    }
    const first=stats?.position===1&&stats.played===form.n&&stats.won===form.won&&form.n>0;
    const december=g.day.slice(0,7)===today.slice(0,7)&&today.slice(5,7)==='12'&&
      more&&more.day.slice(0,4)>today.slice(0,4)&&!all.some(x=>involves(x,id)&&x.day>g.day&&x.day.slice(0,4)===today.slice(0,4)&&!off(x));
    if(first) {
      lines=december?t(['Cerramos el año','como líderes'],['Urtea lider','amaitu dugu']):t([name,'en lo más alto'],[name,'sailkapenburu']);
      headline=lines.join(' ');
      intro=t(`${name} lidera ${group?'el '+group.replace(/^Grupo/,'grupo'):'la clasificación'} con ${form.won} victorias en ${form.n} partidos.`,
        `${name} ${group?group.replace(/multzoa$/i,'multzoko'):'sailkapeneko'} liderra da, ${form.n} partidatik ${form.won} irabazita.`);
    }
  }
  return {key:g.id,day:g.day,label,photo,headline,lines,intro,meta,details,game:g,more,team:id};
}

function editorial(today,eu,archive=false) {
  const t=(es,eus)=>eu?eus:es;
  const items=[];
  if(today>='2026-12-01'&&(archive||today<='2026-12-30'))items.push({
    key:'kanpusa-2026',category:'campus',day:'2026-12-21',label:t('Saskieskola','Saskieskola'),photo:'campus',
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
  const g=data.games.find(g=>g.id===gameId&&competitionResult(g)&&g.day<=today);
  if(!g)return null;
  const base=newArticle(id);
  const all=[...data.games].sort(byTime);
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
  const all=[...data.games].sort(byTime),current=all.filter(g=>g.day<=today&&competitionResult(g)).sort((a,b)=>byTime(b,a));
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
  const currentCampus=latestCampus(data.news?.items)?.id||'kanpusa-2026';
  const frontStories=stories.filter(s=>s.category!=='campus'||s.key===currentCampus);
  const slots=[1,2,3].map(n=>frontStories.filter(s=>s.slot===n).sort((a,b)=>b.rank-a.rank)[0]);
  const choices=[primary,...frontStories.filter(s=>s!==primary)].filter(Boolean);
  for(let i=0;i<slots.length;i++){
    if(!slots[i])slots[i]=choices.find(s=>!slots.includes(s)&&!slots.some(x=>x?.photo===s.photo))||choices.find(s=>!slots.includes(s));
  }
  const slides=slots.filter(Boolean);
  const others=frontStories.filter(s=>s!==slides[0]);
  if(!slides.length)slides.push({
    key:'club',photo:'eskola',label:'Arrasate',headline:'Ointxe Saskibaloia',lines:['Ointxe','Saskibaloia'],
    intro:eu?'Ezagutu gure taldeak eta haien egutegia.':'Conoce a nuestros equipos y consulta su calendario.',
    target:'#equipos'
  });
  const schedule=homeSchedule(all,today);
  return {slides,stories,front:others.slice(0,3),featured:next||latest||schedule.fixtures[0]||schedule.finals[0],schedule};
}

export function readStory(data,today,eu,key) {
  const game=data.games.find(g=>g.id===key&&g.day<=today&&competitionResult(g));
  if(game)return gameStory(data,game,[...data.games].sort(byTime),today,eu);
  return manualNews(data,today,eu,true).find(s=>s.key===key);
}
