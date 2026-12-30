import {involves,norm,points,title} from './domain.mjs';

// El orden de importación no es cronológico. Un amistoso no sustituye a la liga.
// Conservar la tabla de origen durante los cruces sin clasificación propia.
const friendly=s=>/amistoso|lagunarteko/.test(norm(s?.name));
const usable=g=>!g.friendly&&!g.archived&&!['cancelled','suspended','postponed'].includes(g.status);
const chronological=(a,b)=>a.day.localeCompare(b.day)||(a.hour||'').localeCompare(b.hour||'');
export function activeEntry(data,id,today){
  const entries=data.teams[id]?.entries||[],stages=data.stages;
  const league=entries.filter(e=>!friendly(stages[e.stage]));
  const pool=league.length?league:entries;
  const tabs=pool.filter(e=>stages[e.stage]?.table?.length);
  const games=data.games.filter(g=>involves(g,id)&&usable(g)&&pool.some(e=>e.stage===g.stage)).sort(chronological);
  const next=games.find(g=>!g.score&&g.day>=today);
  const last=games.at(-1);
  const current=next||last;
  const main=pool.find(e=>e.stage===current?.stage);
  if(!tabs.length||tabs.includes(main))return main||pool[0];
  if(main&&!tabs.some(e=>rules.get(e.stage)?.access===main.stage)&&
    stages[main.stage]?.kind!=='cup')return main;
  const parent=tabs.filter(e=>stages[e.stage].competition===stages[current?.stage]?.competition);
  const candidates=parent.length?parent:tabs;
  const latest=games.findLast(g=>candidates.some(e=>e.stage===g.stage));
  return candidates.find(e=>e.stage===latest?.stage)||candidates[0];
}

const gip='gis-29-618-',lf='2026-feb-lf2-b';
const rules=new Map();
function competition(keys,page,size,total,type,access){
  for(const key of keys.split(' '))rules.set(key.includes('gis-')||key===lf?key:gip+key,{page,size,total,type,access:access&&gip+access});
}
competition('8-1',16,8,14,'gold');
competition('3-1',9,8,14,'gold');
competition('168-1 168-2',19,9,8,'participation','168-5');
competition('168-3 168-4',19,10,9,'participation','168-5');
competition('4-1',11,6,10,'junior','4-4');
competition('167-4',18,8,7,'cup','167-8');
competition('174-1',3,8,14,'senior2');
competition('175-1',4,10,9,'senior3');
competition('2-1',5,12,22,'seniorF');
competition('237-1',7,9,8,'veterans');
competition('171-1',20,7,12,'infantil');
competition('172-1',22,7,12,'infantil');
competition('9-3',24,5,8,'groups');
competition('12-1',27,6,10,'groups');
competition('10-1 10-2',26,4,6,'haundi');
competition('10-8',26,6,10,'nextB');
competition('245-4',29,6,5,'miniF');
competition('246-2',28,6,5,'groups');
// El grupo A-2 mini femenino tiene descansos. Nueve jornadas no equivalen a nueve partidos.
competition('245-9',29,11,null,'mini');
competition('246-6',28,6,10,'mini');
competition(lf,15,14,26,'lf');
competition('gis-29-620-23-1',null,14,26,'basque');
competition('gis-29-620-24-2 gis-29-620-154-1',null,8,14,'basque');

// Las segundas fases solo se interpretan si coincide también el grupo publicado.
const cadetPhases=new Map([
  [gip+'8-3',{name:'Liga regular · FA LV',page:16,type:'goldPlayoff'}],
  [gip+'167-9',{name:'Segunda fase · A-1',page:18,type:'cadetA1',size:8,total:14}],
  [gip+'168-8',{name:'Segunda fase · A-2',page:19,type:'cadetA2',size:8,total:14}]
]);
function ruleFor(data,key){
  const phase=cadetPhases.get(key);
  return phase&&data.stages[key]?.name===phase.name?phase:rules.get(key);
}
function phaseDescription(type,t){
  switch(type){
    case 'goldPlayoff':return t('Las ganadoras de las semifinales se juegan en la final una plaza en Liga Vasca.',
      'Finalerdietako irabazleek Euskal Ligara igotzeko plaza jokatuko dute finalean.');
    case 'cadetA1':return t('Los ocho equipos juegan a ida y vuelta. Los dos primeros de A-1 disputan la final del campeonato.',
      'Zortzi taldeek bi itzuliko liga jokatuko dute. A-1eko lehen biek txapelketako finala jokatuko dute.');
    case 'cadetA2':return t('En A-2 cada equipo juega 14 partidos, siete en casa y siete fuera. La final del campeonato la disputan las dos primeras de A-1.',
      'A-2ko talde bakoitzak 14 partida jokatuko ditu, zazpi etxean eta zazpi kanpoan. A-1eko lehen biek jokatuko dute txapelketako finala.');
    default:return '';
  }
}
export function ruleSource(data,stage){
  const fallback=data.competitions?.[data.stages[stage]?.competition]?.url;
  if(data.season!=='2026/27')return fallback;
  if(stage===lf)return 'https://www.feb.es/Documentos/Enlaces/%5B6548%5DBBCC%20Liga%20Femenina%202%2026-27%20-%20Versi%C3%B3n%20Web.pdf#page=15';
  const page=ruleFor(data,stage)?.page;
  if(page)return 'https://www.gisaski.eus/site/contenido/media/sistemas-de-juego-2026-2027-5.pdf#page='+page;
  return fallback?.replace('sistemas-de-juego-2026-2027-4.pdf','sistemas-de-juego-2026-2027-5.pdf');
}
const ineligible=r=>/\b(segle|siglo) xxi\b/.test(norm(r.name));
const seed=(r,rows)=>r.position-rows.filter(x=>x.position<r.position&&ineligible(x)).length;
function zonesFor(type,stage,rows,t){
  const up=t('Liga Vasca','Euskal Liga'),silver=t('Plata','Zilarra');
  function band(row){
    const p=row.position;
    switch(type){
      case 'cadetA1':return p<=2?t('Final','Finala'):'';
      case 'gold':return p===1?up:p<=5?t('Fase de ascenso','Igoera fasea'):p===6?t('Cto. de Gipuzkoa','Gipuzkoako Txapelketa'):silver;
      case 'participation':return p<=2?t('Acceso a Plata','Zilarrera igotzeko kanporaketa'):'A-'+(p===3?1:p<=5?2:p<=7?3:4);
      case 'junior':return p<=2?t('Fase de ascenso','Igoera fasea'):t('Acceso a A-1','A-1erako kanporaketa');
      case 'senior2':return p<=4?'A-1':'A-2';
      case 'senior3':return p<=5?'A-1':'A-2';
      case 'seniorF':return p<=2?t('Semifinales','Finalerdiak'):p<=6?'Play-in':'';
      case 'veterans':return p<=4?t('Final a cuatro','Lauko finala'):'';
      case 'infantil':return p<=4?t('Oro','Urrea'):p<=6?t('Promoción','Sustapena'):silver;
      case 'groups':return 'A-'+Math.ceil(p/2);
      case 'haundi':return 'A-'+(stage.endsWith('-1')?p:p%2?p+1:p-1);
      case 'nextB':return 'B-'+p;
      case 'miniF':return p<=2?'A-1':p===3?t('Según otros grupos','Beste multzoen arabera'):'A-2';
      case 'lf':
        if(p>11)return t('Descenso','Jaitsiera');
        if(ineligible(row))return t('Sin opción de ascenso','Ezin da igo');
        return seed(row,rows)===1?t('Cruce de líderes','Lehenen arteko kanporaketa'):seed(row,rows)<=4?t('Fase de ascenso','Igoera fasea'):'';
      default:return '';
    }
  }
  const groups=new Map();
  for(const row of rows){
    const label=band(row);
    if(!label)continue;
    if(!groups.has(label))groups.set(label,{label,positions:[],color:groups.size+1});
    groups.get(label).positions.push(row.position);
  }
  return [...groups.values()];
}

// Solo se resuelve un cruce si están todos los marcadores federativos.
// Cada parcial del global está orientado desde el equipo elegido.
function knockout(type,played,id,t){
  if(!played.length||played.some(g=>!g.score||!usable(g)))return null;
  const scores=played.map(g=>points(g,id));
  const [ours,theirs]=scores.reduce(([a,b],[x,y])=>[a+x,b+y],[0,0]);
  if(type==='participation'&&played.length===1&&ours!==theirs){
    return {goal:ours>theirs?t('Rendimiento Plata','Zilarrezko Errendimendua'):'A-1',
      detail:ours>theirs?t('Tras ganar el cruce, le corresponde una plaza en uno de los dos grupos de seis. La liga será a doble vuelta.','Kanporaketa irabazita, seina taldeko bi multzoetako batean jokatzea dagokio. Liga bi itzulikoa izango da.'):
        t('Los equipos que pierden el cruce se unen a los terceros de grupo.','Kanporaketa galtzen dutenak multzo bakoitzeko hirugarrenekin elkartuko dira.')};
  }
  if(type==='junior'&&played.length===2&&ours!==theirs&&played[0].homeId!==played[1].homeId&&
    norm(played[0].home)===norm(played[1].away)&&norm(played[0].away)===norm(played[1].home)){
    return {goal:ours>theirs?'A-1':'A-2',detail:t('Global de la eliminatoria','Kanporaketako emaitza orokorra')+' · '+ours+'–'+theirs+' '+t('(Ointxe primero).','(Ointxe lehenengo).')};
  }
  if(type==='cup'&&scores.length===3&&new Set(played.map(g=>g.id)).size===3&&scores.every(([a,b])=>a!==b)){
    const wins=scores.map(([a,b])=>a>b);
    const place=1+(wins[0]?0:4)+(wins[1]?0:2)+(wins[2]?0:1);
    return {goal:place===1?t('Rendimiento Plata','Zilarrezko Errendimendua'):place<=3?'A-1':place<=5?'A-2':'A-3',
      detail:t(`Puesto ${place} en el cuadro de Copa según los tres resultados publicados.`,`Argitaratutako hiru emaitzen arabera, ${place}. postua Kopako koadroan.`)};
  }
  return null;
}
function explain(type,row,rows,zone,done,access,id,t){
  const p=row.position;
  const resolved=done&&knockout(type,access,id,t);
  if(resolved)return resolved;
  const goal=zone?.label||t('Fuera de los cruces','Kanporaketetatik kanpo');
  switch(type){
    case 'gold':{
      if(p===1)return {goal,detail:t('El primer puesto da el ascenso directo. La otra plaza se decide en la fase final.','Lehen postuak zuzenean igotzeko aukera ematen du. Beste plaza azken fasean erabakiko da.')};
      if(p>5)return {goal,detail:p===6?t('El sexto se une a los tres equipos que no suban en los cruces y a dos de Plata.','Seigarrena kanporaketetan igotzen ez diren hiru taldeekin eta Zilarreko birekin elkartuko da.'):
        t('Los dos últimos pasan a la segunda fase de Rendimiento Plata.','Azken biak Zilarrezko Errendimenduko bigarren fasera igaroko dira.')};
      const bracket=[[2,5],[3,4]].map(pair=>pair.map(n=>rows[n-1]));
      const rival=title(rows[6-p].name).replace(/\.$/,'');
      return {goal,bracket,detail:t(`El equipo jugaría ${p<4?'en casa':'fuera de casa'} contra ${rival}. Para subir a Liga Vasca hay que ganar el cruce y la final. Sin ascenso, el equipo jugaría el Campeonato de Gipuzkoa.`,
        `Aurkaria ${rival} izango litzateke, ${p<4?'etxean':'etxetik kanpo'}. Euskal Ligara igotzeko, kanporaketa eta finala irabazi behar dira. Bestela, taldeak Gipuzkoako Txapelketa jokatuko luke.`)};
    }
    case 'participation':
      return {goal,detail:p<=2?t('El ganador del cruce pasa a Rendimiento Plata. El otro equipo jugará en A-1.','Kanporaketako irabazlea Zilarrezko Errendimendura igaroko da. Besteak A-1ean jokatuko du.'):
        p===3?t('Los terceros se unen a los cuatro equipos que pierdan el cruce de acceso a Plata.','Hirugarrenak Zilarrera igotzeko kanporaketa galtzen duten lau taldeekin elkartuko dira.'):
        p>=8?t('Los equipos del octavo puesto en adelante forman la A-4.','Zortzigarrenetik aurrerako taldeek A-4 multzoa osatuko dute.'):
        t(`Los puestos ${p<=5?'4 y 5':'6 y 7'} de cada grupo forman una liga de ocho equipos, con 14 partidos a doble vuelta.`,
          `Multzo bakoitzeko ${p<=5?'4. eta 5.':'6. eta 7.'} postuetako taldeek zortzi taldeko liga osatuko dute, bi itzulitan eta 14 partidarekin.`)};
    case 'junior':return {goal,detail:p<=2?t('Los dos primeros de cada grupo se juegan dos plazas en Liga Vasca.','Multzo bakoitzeko lehen biek Euskal Ligako bi plaza izango dituzte jokoan.'):
      t('Cruce de ida y vuelta. Quien gane el global irá a A-1 y el otro equipo a A-2.','Joan-etorriko kanporaketa. Irabazlea A-1era igaroko da eta beste taldea A-2ra.')};
    case 'cup':return {goal:t('Copa de acceso a Plata','Zilarrera igotzeko Kopa'),detail:t('Cada campeón de cuadro sube a Plata. Los puestos segundo y tercero dan acceso a A-1.','Koadro bakoitzeko irabazlea Zilarrera igoko da. Bigarrena eta hirugarrena A-1era igaroko dira.')};
    case 'senior2':return {goal,detail:t('Los cuatro primeros pasan a A-1. Se conservan los resultados ante quienes pasen al mismo grupo.','Lehen laurak A-1era igaroko dira. Multzo berean jarraituko duten taldeen arteko emaitzak gordeko dira.')};
    case 'senior3':return {goal,detail:t('Los cinco primeros de cada grupo pasan a A-1 para disputar las plazas de ascenso.','Multzo bakoitzeko lehen bostak A-1era igaroko dira igoera jokatzeko.')};
    case 'seniorF':return {goal,detail:t('Las dos primeras van a semifinales. Del tercer al sexto puesto se disputan las otras dos plazas. El título da el ascenso.','Lehen biak finalerdietara igaroko dira. Hirugarrenetik seigarrenera bitartekoek beste bi plazak jokatuko dituzte. Txapelduna igo egingo da.')};
    case 'veterans':return {goal,detail:t('Las cuatro primeras pasan a semifinales. La primera juega contra la cuarta y la segunda contra la tercera.','Lehen laurak finalerdietara igaroko dira. Lehenak laugarrenaren aurka jokatuko du eta bigarrenak hirugarrenaren aurka.')};
    case 'infantil':return {goal,detail:p===5||p===6?t(`Por seguir en Oro, jugaría en la pista del ${p===5?'segundo':'primero'} de Plata. Los cuatro primeros evitan la promoción.`,
      `Urrean jarraitzeko, Zilarreko ${p===5?'bigarrenaren':'lehenaren'} kantxan jokatuko luke. Lehen laurek ez dute kanporaketarik jokatu beharko.`):
      t('Los cuatro primeros siguen en Oro. El quinto y el sexto juegan la promoción y el séptimo pasa a Plata.','Lehen laurek Urrean jarraituko dute. Bosgarrenak eta seigarrenak kanporaketa jokatuko dute eta zazpigarrena Zilarrera igaroko da.')};
    case 'groups':return {goal,detail:t('Los dos primeros pasan a A-1, el tercero y el cuarto a A-2 y el resto a A-3.','Lehen biak A-1era igaroko dira, hirugarrena eta laugarrena A-2ra eta gainerakoak A-3ra.')};
    case 'haundi':return {goal,detail:t('El destino depende del puesto y de si el número del grupo es par o impar.','Hurrengo multzoa postuaren eta multzoaren zenbaki bikoiti edo bakoitiaren araberakoa da.')};
    case 'nextB':return {goal,detail:t('La tercera fase reúne en una liga de seis partidos a los cuatro equipos que acaben en el mismo puesto.','Hirugarren fasean postu berean amaitzen duten lau taldeek sei partidako liga jokatuko dute.')};
    case 'miniF':return {goal,detail:t('Pasan a A-1 los dos primeros de cada grupo y los dos mejores terceros.','Multzo bakoitzeko lehen biak eta bi hirugarren onenak A-1era igaroko dira.')};
    case 'lf':{
      const k=seed(row,rows);
      return {goal,detail:(k===1?t('Se jugaría el ascenso a doble partido frente al líder del grupo A. En caso de derrota habría otra oportunidad.','A multzoko lehenengoaren aurka jokatuko luke igoera, bi partidatan. Galduz gero beste aukera bat izango luke.'):
        k<=4?t(`El cruce sería a doble partido frente al ${6-k}.º clasificado con derecho a ascenso del grupo A.`,`A multzoan igotzeko eskubidea duen ${6-k}. taldearen aurka jokatuko luke, bi partidatan.`):
        t('Los cuatro primeros con derecho a ascenso disputan los cruces. Los tres últimos descienden.','Igotzeko eskubidea duten lehen laurek kanporaketak jokatuko dituzte. Azken hirurak jaitsiko dira.'))+
        (rows.some(ineligible)?t(' El Segle XXI no opta al ascenso.',' Segle XXI ezin da igo.'):'')};
    }
    default:return null;
  }
}

// La proyección es una vista derivada. Nunca escribe partidos en la agenda.
export function situation(data,id,today,t){
  const entry=activeEntry(data,id,today);
  if(!entry||data.season!=='2026/27')return null;
  const key=entry.stage,stage=data.stages[key];
  const rule=ruleFor(data,key);
  const games=data.games.filter(g=>involves(g,id)&&usable(g)&&!friendly(data.stages[g.stage])).sort(chronological);
  const next=games.find(g=>!g.score&&g.day>=today);
  const rows=[...(stage?.table||[])].sort((a,b)=>a.position-b.position);
  const row=rows.find(r=>r.club===id);
  const school=key.startsWith('gis-29-619-');
  const valid=!!rule&&!!row&&rows.filter(r=>r.club===id).length===1&&rule.size===rows.length&&rows.every((r,i)=>r.position===i+1&&
    Number.isInteger(r.played)&&r.played>=0&&(!rule.total||r.played<=rule.total));
  const finished=valid&&!!rule.total&&rows.every(r=>r.played===rule.total);
  const ranked=valid&&row.played>0;
  const zones=ranked?zonesFor(rule.type,key,rows,t):[];
  const band=zones.find(z=>z.positions.includes(row.position));
  const access=rule?.access?games.filter(g=>g.stage===rule.access):[];
  const previous=data.teams[id].entries.filter(e=>e.stage!==key&&data.stages[e.stage]?.table?.length&&
    games.some(g=>g.stage===e.stage&&g.score)&&!friendly(data.stages[e.stage]))
    .map(e=>({key:e.stage,name:data.stages[e.stage].name,row:data.stages[e.stage].table.find(r=>r.club===id)}));
  const newer=games.findLast(g=>g.stage!==key&&g.stage!==rule?.access&&
    g.day>(games.findLast(x=>x.stage===key)?.day||'')&&!/kopa|copa/.test(norm(data.stages[g.stage]?.name)));
  let projection=ranked&&!newer&&(!next||next.stage===key||next.stage===rule.access)?
    explain(rule.type,row,rows,band,finished,access,id,t):null;
  const waiting=finished&&!next&&!newer;
  if(projection?.bracket&&today>'2027-01-10')projection=null;
  // La inscripción publicada prevalece aunque no siga el puesto teórico
  // (renuncia, vacante o equipo sin derecho a ascenso).
  if(ranked&&next&&next.stage===rule.access&&access.some(g=>!g.score))projection=null;
  const phaseNote=!newer&&(valid||!rows.length)?phaseDescription(rule?.type,t):'';
  const conditional=(!!phaseNote&&rule.type==='goldPlayoff')||
    (!!projection&&(finished||['gold','participation','junior','cup','senior3','seniorF','infantil','lf'].includes(rule.type)));
  return {key,stage,school,row,valid,finished,zones,projection,phaseNote,conditional,access,next,waiting,previous,total:valid?rule.total:null,
    source:ruleSource(data,key),page:rule?.page};
}
