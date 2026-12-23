import {playerStats} from '../domain.mjs';

// Plantilla, rivales y lanzamientos inventados. No se combinan con el calendario del club.
const names=['Izar','Olaia','Haizea','Ane','Leire','June','Maialen','Nora','Alaia','Irati'];
const rivals=['Iparra','Haritz','Ekaitz','Mendia','Itsaso','Hegoa'];
const scores=[
  [12,8,7,5,4,8,2,6,0,3],
  [16,9,13,7,8,0,5,2,4,2],
  [9,15,4,10,6,6,3,2,0,8],
  [18,13,10,6,2,5,4,3,2,2],
  [13,6,16,5,8,5,0,9,2,4],
  [21,11,6,8,4,3,6,4,3,2]
];
export function sampleGames(){
  return scores.map((line,i)=>({
    id:i,opponent:rivals[i],against:[49,58,66,59,72,61][i],total:line.reduce((a,b)=>a+b),
    players:line.map((points,j)=>{
      const threes=Math.min(Math.floor(points/3),(i+2*j)%3);
      const twos=Math.floor((points-3*threes)/2);
      return {name:names[j],number:j+4,played:true,started:(j+i)%10<5,
        points,threes,twos,free_throws:points-2*twos-3*threes,fouls:(i+3*j)%5};
    })
  }));
}
const decimal=n=>n.toFixed(1).replace('.',',');
const stamp=t=>`<span class="tag sampleTag">${t('Datos ficticios','Fikziozko datuak')}</span>`;
const round=(t,g)=>t('Jornada '+(g.id+1),(g.id+1)+'. jardunaldia');
const keys=['points','free_throws','twos','threes','fouls','started'];
const columns=titles=>keys.map(k=>`<th scope="col">${titles[k]}</th>`).join('');
const cells=(p,t)=>keys.map(k=>`<td>${k==='started'?(p.started?t('Sí','Bai'):t('No','Ez')):p[k]}</td>`).join('');
const player=p=>`<button class="textlink" data-a="samplePlayer" data-id="${p.number}"><span>#${p.number}</span> ${p.name}</button>`;

export function sampleBoard(t,titles,sort){
  const games=sampleGames(),rows=playerStats(games);
  const by=Object.hasOwn(titles,sort)?sort:'points';
  const roster=rows.sort((a,b)=>b[by]-a[by]).map(p=>`<tr>
    <td>${player(games[0].players.find(row=>row.name===p.name))}</td>
    ${Object.keys(titles).map(k=>`<td class="${by===k?'accent':''}">${k==='avg'?decimal(p[k]):p[k]}</td>`).join('')}</tr>`).join('');
  return `<div class="sample">
    <section class="panel tableBox sheetRoster"><div class="tableHead">
      <h2>${t('Plantilla de ejemplo','Adibideko taldea')}</h2>${stamp(t)}</div>
      <p>${t('Elige una jugadora para ver su evolución en seis jornadas. Los nombres, los equipos y los resultados de esta pestaña son inventados.',
        'Aukeratu jokalari bat sei jardunalditan izan duen bilakaera ikusteko. Fitxa honetako izenak, taldeak eta emaitzak asmatuak dira.')}</p>
      <div class="scroll"><table class="roster"><thead><tr><th>${t('Jugadora','Jokalaria')}</th>
      ${Object.entries(titles).map(([k,label])=>`<th scope="col" aria-sort="${by===k?'descending':'none'}"><button data-a="sort" data-id="${k}" class="${by===k?'accent':''}">${label}${by===k?' ↓':''}</button></th>`).join('')}</tr></thead>
      <tbody>${roster}</tbody></table></div>
      <p>${t('TL, T2 y T3 cuentan los tiros anotados. FP son las faltas cometidas y 5i, las titularidades.',
        'JL, 2ko eta 3ko zutabeetan sartutako jaurtiketak agertzen dira. F zutabean egindako faltak eta 5ekoan hasierako bostekoan jokatutako partidak.')}</p>
    </section>
    <section class="panel tableBox"><div class="tableHead"><h2>${t('Actas de ejemplo','Adibideko aktak')}</h2>${stamp(t)}</div>
      <div class="sampleGames">${games.reverse().map(g=>`<button data-a="sampleGame" data-id="${g.id}"><small>${round(t,g)}</small>
        <span>Morea · ${g.opponent}</span><b>${g.total} – ${g.against}</b></button>`).join('')}</div>
    </section>
  </div>`;
}

function profile(games,number,t,titles){
  const lines=games.map(g=>g.players.find(p=>p.number===number));
  const p=playerStats(games).find(row=>row.name===lines[0]?.name);
  if(!p)return '';
  return `<h2>#${number} · ${p.name}</h2>
    <div class="summaryLine">${p.pj} ${titles.pj} <em>·</em> ${p.points} ${titles.points} <em>·</em> ${decimal(p.avg)} ${titles.avg} <em>·</em> ${titles.max} ${p.max}</div>
    <div class="statBars">${games.map(g=>`<button class="statBar" data-a="sampleGame" data-id="${g.id}" aria-label="${round(t,g)} · ${g.opponent} · ${lines[g.id].points} ${titles.points}">
      <span>${lines[g.id].points}</span><i style="height:${Math.max(3,Math.round(lines[g.id].points/p.max*115))}px"></i><small>${t('J'+(g.id+1),(g.id+1)+'. J')}</small></button>`).join('')}</div>
    <p>${t('Toca una barra para abrir el acta de ejemplo.','Sakatu barra bat adibideko akta irekitzeko.')}</p>
    <div class="scroll"><table class="roster"><thead><tr><th>${t('Rival','Aurkaria')}</th>${columns(titles)}</tr></thead>
      <tbody>${games.map(g=>`<tr><td><button class="textlink" data-a="sampleGame" data-id="${g.id}">${g.opponent}</button></td>${cells(lines[g.id],t)}</tr>`).join('')}</tbody></table></div>`;
}

function sheet(g,t,titles){
  if(!g)return '';
  return `<h2>${t('Acta de ejemplo','Adibideko akta')} · ${round(t,g)}</h2>
    <div class="sampleScore">Morea <b>${g.total} – ${g.against}</b> ${g.opponent}</div>
    <div class="scroll"><table class="roster"><thead><tr><th>${t('Jugadora','Jokalaria')}</th>${columns(titles)}</tr></thead>
      <tbody>${g.players.map(p=>`<tr><td>${player(p)}</td>${cells(p,t)}</tr>`).join('')}</tbody></table></div>`;
}

export function sampleDetail(modal,action,id,t,titles,close){
  const games=sampleGames();
  const body=action==='samplePlayer'?profile(games,+id,t,titles):sheet(games.find(g=>g.id===+id),t,titles);
  if(!body)return;
  modal.className='wideModal sample';
  modal.innerHTML=`<div class="bar">${stamp(t)}${close}</div>${body}`;
  if(!modal.open)modal.showModal();
  modal.scrollTop=0;
  modal.querySelector('[data-a="close"]').focus({preventScroll:true});
}
