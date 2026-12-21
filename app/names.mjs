import {mapping,proposals,consolidate,changeLinks} from './identity.mjs';
import {selectedReports} from './sheets.mjs';
import {clubRequest} from './requests.mjs';
import {reportMessage} from './language.mjs';

export function rosterView(board,rows,onlyReviewed){
  const all=selectedReports(rows,false);
  const links=board.identity?.links||[];
  const state=mapping(all,links);
  const valid=consolidate(onlyReviewed?selectedReports(rows,true):all,state);
  return {all,links,state,valid};
}

export function linkControl({state,links},t){
  if(!links.length&&state.roots.size<2)return '';
  const count=proposals(state).length;
  return `<div class="nameTools"><button class="textlink" data-a="names">${t('Unificar nombres','Izenak bateratu')}</button>
    ${state.paused.size?`<span role="alert">${t('Hay uniones en pausa','Lotura batzuk etenda daude')}</span>`:
    count?`<span>${t('Posibles coincidencias','Balizko bat-etortzeak')} · ${count}</span>`:''}</div>`;
}

export function namesPanel({modal,board,rows,t,eu,esc,heading,dates,refresh}){
  const {all,links,state}=rosterView(board,rows,false);
  const possible=proposals(state);
  const entries=[...state.roots.values()].sort((a,b)=>a.name.localeCompare(b.name));
  const options=`<option value="">${t('Elige un nombre','Aukeratu izena')}</option>`+
    entries.map(p=>`<option value="${esc(p.key)}">${esc(p.name)} · ${p.games.size}</option>`).join('');
  const describe=p=>`<span class="variant"><strong>${esc(p.name)}</strong>
    <small>${p.games.size} ${t('actas','akta')} · ${[...p.shirts].map(n=>'#'+esc(n)).join(' · ')}</small></span>`;
  modal.className='wideModal namesPanel';
  modal.innerHTML=`${heading}
    <p>${t('Compara las jornadas de este equipo y elige qué nombre mostrar. La unión se aplica también a las próximas actas. Los originales se conservan y la unión se puede deshacer.',
    'Alderatu talde honen jardunaldiak eta aukeratu zer izen erakutsi. Lotura hurrengo aktetan ere aplikatuko da. Jatorrizko datuak gorde egingo dira eta lotura desegin daiteke.')}</p>
    ${possible.length?`<h3>${t('Posibles coincidencias','Balizko bat-etortzeak')}</h3>
      ${possible.map(([a,b],i)=>`<button type="button" class="pair" data-pair="${i}">${describe(a)}${describe(b)}<b>${t('Comparar','Alderatu')}</b></button>`).join('')}`:''}
    <form id="linkForm">
      <div class="pairFields">
      ${['from','to'].map((key,i)=>`<label>${i?t('Nombre que se mostrará','Erakutsiko den izena'):t('Otra grafía','Bestelako idazkera')}
      <select name="${key}" required>${options}</select><small data-dates="${key}"></small></label>`).join('')}</div>
      <p role="alert" id="linkError"></p>
      <button type="submit" class="btn" disabled>${t('Confirmar unión','Lotura baieztatu')}</button>
    </form>
    ${links.length?`<h3>${t('Nombres unificados','Izen bateratuak')}</h3>${links.map(([a,b],i)=>`<div class="pair">
      <strong>${esc(state.people.get(a)?.name||a)}</strong><span>${esc(state.people.get(b)?.name||b)}
      ${state.paused.has(a)?`<small>${t('En pausa. Coinciden en un acta o falta una variante.','Etenda. Akta berean ageri dira edo aldaera bat falta da.')}</small>`:''}</span>
      <button type="button" class="textlink" data-unlink="${i}">${t('Deshacer','Desegin')}</button></div>`).join('')}`:''}`;
  if(!modal.open)modal.showModal();
  modal.scrollTop=0;
  const form=modal.querySelector('#linkForm'),error=form.querySelector('#linkError'),submit=form.querySelector('button');
  const source=form.elements.from,target=form.elements.to;
  let saving=false;
  function compare(){
    error.textContent='';
    submit.disabled=true;
    for(const select of [source,target]){
      const p=state.roots.get(select.value);
      form.querySelector('[data-dates='+select.name+']').textContent=p?
        [...p.shirts].map(n=>'#'+n).join(' · ')+'  |  '+[...p.games].map(dates).join(' · '):'';
    }
    if(!source.value||!target.value)return;
    try{changeLinks(all,links,source.value,target.value);submit.disabled=false;}
    catch(e){error.textContent=reportMessage(e.message,eu);}
  }
  async function save(from,to){
    if(saving)return;
    saving=true;
    for(const item of modal.querySelectorAll('button:not([data-a]),select'))item.disabled=true;
    try{
      const payload={action:'identity',team:board.team,revision:board.identity?.revision||0,from,to};
      const response=await clubRequest('/api/actas',JSON.stringify(payload));
      const result=await response.json();
      if(!response.ok||!Array.isArray(result.links))throw Error(result.error);
      board.identity=result;
      refresh();
    }catch(e){
      saving=false;
      for(const item of form.parentElement?.querySelectorAll('button:not([data-a]),select')||[])item.disabled=false;
      error.textContent=reportMessage(e.message,eu);
      submit.disabled=!source.value||!target.value;
    }
  }
  form.addEventListener('change',compare);
  form.addEventListener('submit',e=>{e.preventDefault();if(!submit.disabled)save(source.value,target.value);});
  for(const node of modal.querySelectorAll('[data-pair]'))node.onclick=()=>{
    const [a,b]=possible[Number(node.dataset.pair)];
    source.value=a.key;target.value=b.key;compare();
    form.scrollIntoView({block:'nearest'});
  };
  for(const node of modal.querySelectorAll('[data-unlink]'))node.onclick=()=>save(links[Number(node.dataset.unlink)][0],null);
}
