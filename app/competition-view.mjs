import {ArrowRight,ArrowUpRight,CalendarDays,GitBranch,Trophy,Clock3} from 'lucide';
import {title} from './domain.mjs';
import {situation} from './competition.mjs';

export function zoneMarker(zones,r,esc){
  const z=zones.find(z=>z.positions.includes(r.position));
  return z?`<span class="oiBand band${z.color}" title="${esc(z.label)}">${r.position}<span class="oiReader"> · ${esc(z.label)}</span></span>`:r.position;
}
export function legend(zones,esc){
  return !zones.length?'':`<div class="oiLegend">${zones.map(z=>{
    const pp=z.positions,last=pp.at(-1),range=pp.length>1&&last-pp[0]+1===pp.length?pp[0]+'–'+last:pp.join(', ');
    return `<span><b class="oiBand band${z.color}">${range}</b> ${esc(z.label)}</span>`;
  }).join('')}</div>`;
}
function bracket(pairs,id,{t,I,esc,now}){
  const dates=now<='2027-01-09';
  return `<div class="oiBracket">
    <div><small>${t('Posibles cruces','Balizko kanporaketak')}${dates?t(' · 9 ene',' · urt. 9'):''}</small>
    ${pairs.map(pair=>`<div class="oiPair">${pair.map(r=>`<span class="${id===r.club?'oiUs':''}"><b>${r.position}</b>${esc(title(r.name))}</span>`).join('')}</div>`).join('')}</div>
    <div class="oiFinal">${I(Trophy,21)}<b>${t('Final','Finala')}${dates?t(' · 10 ene',' · urt. 10'):''}</b>
      <span>${t('Los dos ganadores, en la pista del mejor clasificado.','Bi irabazleak, sailkapenean aurretik dagoenaren kantxan.')}</span>
    </div></div>`;
}
function caveat(t){
  return `<small class="oiCaveat">${t('Las renuncias y las vacantes pueden cambiar las plazas y los cruces. La federación tiene la última palabra.','Uko egiteek eta hutsik geratutako lekuek igoerak eta kanporaketak alda ditzakete. Federazioak du azken hitza.')}</small>`;
}

function fixtures(s,{esc,t,tr,data,shortDay,I}){
  const result=s.access.filter(g=>g.score);
  const g=s.next;
  return (result.length?`<div class="oiProof"><small>${esc(tr(data.stages[result[0].stage]?.name||''))} · ${t('Resultados publicados','Argitaratutako emaitzak')}</small>
    ${result.map(g=>`<a href="#partido/${esc(g.id)}"><span>${esc(title(g.home))}</span><b>${g.score.join('–')}</b><span>${esc(title(g.away))}</span>${I(ArrowRight,15)}</a>`).join('')}</div>`:'')+
    (g?`<a class="oiNextStep" href="#partido/${esc(g.id)}">${I(CalendarDays,17)}<span>${t('En agenda','Agendan')} · ${esc(shortDay(g.day))} · ${esc(title(g.homeId?g.away:g.home))}</span>${I(ArrowRight,16)}</a>`:
    `<div class="oiNextStep waiting">${I(Clock3,17)}<span>${s.waiting?t('Pendiente del calendario de la siguiente fase','Hurrengo faseko egutegiaren zain'):t('Próxima cita pendiente de publicación','Hurrengo partida argitaratzeko zain')}</span></div>`);
}

const qualifier=(s,t)=>s.finished?t('Previsión según las bases','Araudiaren araberako aurreikuspena'):t('Si acabara hoy','Gaur amaituko balitz');
export function outlook(id,s,ctx,link=false){
  if(!s)return '';
  const {esc,I,t,tr}=ctx;
  const {row,projection:p,total}=s;
  const heading=s.school?t('Jornadas de escuela','Eskola jardunaldiak'):(p||s.phaseNote)?t('¿Qué se juega el equipo?','Zer du jokoan taldeak?'):t('Fase actual','Uneko fasea');
  const played=row?.played||0;
  const position=s.valid&&played?`<b>${row.position}${t('.º','.')}</b><i>·</i>`:'';
  const fallback=s.school?t('Seguimos las jornadas y las sedes que publica la federación.','Federazioak argitaratutako jardunaldiak eta egoitzak bildu ditugu.'):
    s.valid&&!played?t('Ya hay calendario. La clasificación se mostrará cuando haya resultados.','Egutegia argitaratu da. Emaitzak daudenean erakutsiko da sailkapena.'):
    t('Mostramos los datos publicados. Los cruces de esta fase están por verificar.','Argitaratutako datuak erakusten ditugu. Fase honetako kanporaketak egiaztatzeke daude.');
  return `<section class="oiPath panel">
    <header>${I(GitBranch,19)}<h2>${heading}</h2></header>
    <div class="oiState"><span>${position}${esc(tr(s.stage.name))}</span>
      ${total?`<span>${played} / ${total} ${t('partidos','partida')}</span>`:''}</div>
    ${total?`<progress value="${played}" max="${total}" aria-label="${t('Partidos jugados','Jokatutako partidak')}"></progress>`:''}
    ${p?`<div class="oiGoal"><small>${qualifier(s,t)}</small><h3>${esc(p.goal)}</h3></div><p>${esc(p.detail)}</p>`:`<p>${esc(s.phaseNote||fallback)}</p>`}
    ${p?.bracket?bracket(p.bracket,id,ctx):''}
    ${s.conditional?caveat(t):''}
    ${fixtures(s,ctx)}
    ${s.previous.map(e=>`<a class="oiEarlier" href="#clasificaciones/${esc(id)}/${esc(e.key)}">${t('Fase anterior','Aurreko fasea')} · ${esc(tr(e.name))}${e.row?.played?' · '+esc(e.row.position)+t('.º','.'):''} ${I(ArrowRight,14)}</a>`).join('')}
    <div class="oiRefs">
      ${link&&!s.school?`<a href="#clasificaciones/${esc(id)}">${t('Ver clasificación y fases','Ikusi sailkapena eta faseak')} ${I(ArrowRight,15)}</a>`:''}
      ${s.page?`<a href="${esc(s.source)}" target="_blank" rel="noopener noreferrer">${t('Bases · pág. '+s.page,'Araudia · '+s.page+'. or.')} ${I(ArrowUpRight,14)}</a>`:''}
    </div></section>`;
}

export function personalOutlook(id,ctx){
  const {data,t,now,esc,I}=ctx;
  const s=situation(data,id,now,t);
  if(!s?.projection)return '';
  return `<a class="oiForecast" href="#clasificaciones/${esc(id)}"><span><small>${qualifier(s,t)}</small>
    <b>${esc(s.projection.goal)}</b></span>${I(ArrowRight,16)}</a>`;
}
