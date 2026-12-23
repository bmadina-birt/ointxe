import {norm,title} from '../domain.mjs';
import {displayStat,aggregate} from '../advanced.mjs';
import {leagueTeam} from '../lf2.mjs';

export function leagueFixtures(rows,{t,tr,esc,simple}){
  const games=rows.filter(r=>r.report);
  if(!games.length)return '';
  return `<section class="panel tableBox leagueFixtures">
    <div class="tableHead"><h2>${t('Estadísticas por partido','Partidaz partidako estatistikak')}</h2></div>
    <div class="leagueGames">${games.map(({g})=>{
      const home=g.homeId===leagueTeam;
      return `<button data-a="febGame" data-id="${esc(g.id)}">
        <small>${esc(tr(g.round))} · ${simple(g.day)} · ${home?t('En casa','Etxean'):t('Fuera','Kanpoan')}</small>
        <span>${esc(title(home?g.away:g.home))}</span><b>${g.score.join(' – ')}</b></button>`;
    }).join('')}</div>
  </section>`;
}

// Solo información publicada por la FEB. Los puntos y el resultado se muestran
// siempre en orden local/visitante, con independencia de dónde jugara Ointxe.
export function leagueDetail({g,report},{t,tr,esc,full,statTitles,febTitles,close,link}){
  const keys=['minutes','points','rebounds','assists','rating','free_throws','twos','threes','fouls','started'];
  const labels={...statTitles(),...febTitles(),minutes:'Min'};
  return `<div class="bar"><span class="tag">LF2 · ${esc(tr(g.round))} · ${esc(full(g.day))}</span>${close}</div>
    <div class="leagueScore"><span>${esc(title(g.home))}</span><b>${g.score.join(' – ')}</b><span>${esc(title(g.away))}</span></div>
    <div class="bar"><h2>Smartlog Ointxe</h2>${link(g.source,t('Ficha oficial FEB','FEB fitxa ofiziala'))}</div>
    <div class="scroll"><table class="roster febStats"><thead><tr><th scope="col">${t('Jugadora','Jokalaria')}</th>
      ${keys.map(k=>`<th scope="col">${labels[k]}</th>`).join('')}</tr></thead>
      <tbody>${[...report.players].sort((a,b)=>b.points-a.points).map(p=>{
        const row={...p,...aggregate([p]),started:p.started==null?'–':p.started?t('Sí','Bai'):t('No','Ez')};
        return `<tr><td><button class="textlink" data-a="player" data-id="${esc(norm(p.name))}"><span>#${esc(p.number)}</span> ${esc(p.name)}</button></td>
          ${keys.map(k=>`<td class="${k==='points'?'accent':''}">${displayStat(row,k)}</td>`).join('')}</tr>`;
      }).join('')}</tbody></table></div>`;
}
