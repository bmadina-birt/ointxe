import {ArrowUpRight,Download} from 'lucide';
import {orderedTeams} from './team-order.mjs';
import {media,photo,gallery} from './club-archive.mjs';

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
  const {page,local}=ctx;
  return `<h3>${t('La temporada','Denboraldia')} · ${esc(data.season)}</h3>
    <dl class="clubFigures" aria-label="${esc(data.season)}">${stats.map(([value,name])=>
      `<div><dt>${name}</dt><dd>${value}</dd></div>`).join('')}</dl>
    <div class="clubPillars" data-album>${page.pillars.map(p=>`<section>
      ${photo(ctx,p.image,t(...p.title))}<div><h4>${local(p.title)}</h4><p>${local(p.body)}</p></div></section>`).join('')}</div>
    <details class="clubRecord"><summary>${t('El club en cifras · Archivo','Kluba zenbakitan · Artxiboa')}</summary>
      <p>${local(page.figures)}</p></details>
    <h3>${t('Historia de Ointxe','Ointxeren historia')}</h3>
    <ol class="clubHistory">${page.timeline.map(p=>`<li><strong>${esc(p.year)}</strong><p>${local(p.body)}</p></li>`).join('')}</ol>`;
}
export function school(ctx){
  const {t,page,local}=ctx;
  return `<h3>${t('Lo que aprendemos en equipo','Taldean ikasten duguna')}</h3>
    ${themes(ctx,page.values.map(v=>[local(v.title),local(v.body)]))}
    ${gallery(ctx,page.photos.map(p=>[p.image,t(...p.title)]))}`;
}

export function documents(ctx){
  const {data,t,I,tr,esc,page,local}=ctx;
  const ids=ctx.ids||orderedTeams(data.teams);
  const isCup=k=>Number(data.competitions[k]?.cup==='included');
  const byTeam=ids.flatMap(id=>data.teams[id].entries.map(x=>data.stages[x.stage]?.competition)
    .sort((a,b)=>isCup(a)-isCup(b)));
  const rules=[...new Set([...byTeam,...Object.keys(data.competitions)])]
    .map(key=>data.competitions[key]).filter(c=>/^https:\/\//.test(c?.url));
  return `<div class="clubPapers">${page.files.map(({file,title,approval,body,pages:n})=>{
    const pdf=media(file);
    return `<section><h3>${local(title)}</h3><strong>${local(approval)}</strong><p>${local(body)}</p>
      <div class="clubActions"><a class="btn" target="_blank" rel="noopener noreferrer" href="${pdf}">${t('Ver PDF','Ikusi PDFa')}${n?' · '+esc(n)+' '+t('págs.','or.'):''} ${I(ArrowUpRight,17)}</a>
      <a class="outline" download href="${pdf}">${I(Download,17)} ${t('Descargar','Deskargatu')}</a></div></section>`;
  }).join('')}</div>
  <h3>${t('Bases de competición','Lehiaketa arauak')}</h3>
  <p>${t('Consulta las bases oficiales de cada competición. En Clasificaciones encontrarás las fases y los cruces de cada equipo.',
        'Kontsultatu lehiaketa bakoitzeko arau ofizialak. Sailkapenetan, talde bakoitzaren faseak eta kanporaketak aurkituko dituzu.')}</p>
  <div class="clubDocs">${rules.map(c=>`<a href="${esc(c.url)}" target="_blank" rel="noopener noreferrer">
      <span>${esc(tr(c.name))}</span><small>${esc(c.organizer)}</small>${I(ArrowUpRight,18)}</a>`).join('')}</div>
  <div class="clubActions"><a class="outline" href="#clasificaciones">${t('Clasificaciones y fases','Sailkapenak eta faseak')}</a></div>
  ${gallery(ctx,[4,5,6,7,8].map(n=>['kluba/'+n+'.webp',t('La vida del club','Klubeko egunerokoa')+' · '+(n-3)]))}`;
}
