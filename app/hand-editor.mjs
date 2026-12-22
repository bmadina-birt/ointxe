import {scoreRows,parsePlays,validBands} from './pencil.mjs';

export function handPanel(entry,goal,t){
  const {check,prepared,report}=entry;
  const plays=prepared?(check.pencil||check.guide.marks):[];
  const zoom=validBands(check?.guide?.bands)&&/\.(jpg|jpeg|png)$/i.test(check.source);
  const title=t('Tanteo por dorsal','Tanteoa dortsalaren arabera');
  if(report&&!zoom)return '';
  return `<details class="pencilPanel" ${!report&&!prepared?'open':''}>
    <summary>${title} · ${goal} ${t('puntos','puntu')}</summary>
    ${zoom?`<button type="button" class="textlink" id="seeStrips" aria-expanded="false">${t('Ampliar columnas del acta','Handitu aktako zutabeak')}</button>
      <div id="strips" tabindex="0" role="region" aria-label="${title}" hidden></div>`:''}
    ${report?'':`<p>${t('Escribe cada canasta como dorsal/tanteo acumulado. Por ejemplo, 7/2 4/5 suma dos puntos al 7 y un triple al 4. Omite los tiros fallados.',
    'Idatzi saskiratze bakoitza dortsala/tanteo metatua eran. Adibidez, 7/2 4/5 idatzita, 7ak bi puntu eta 4ak hiruko bat lortzen dituzte. Utzi kanpoan huts egindako jaurtiketak.')}</p>
    <div class="pencilTools">
      <input id="shirt" inputmode="numeric" maxlength="3" placeholder="#" aria-label="${t('Dorsal que anota','Saskiratzailea')}">
      ${[1,2,3].map(n=>`<button type="button" data-points="${n}">+${n}</button>`).join('')}
      <button type="button" id="undoPlay">${t('Deshacer','Desegin')}</button>
    </div>
    <textarea id="plays" rows="3" autocapitalize="off" autocomplete="off" spellcheck="false" aria-label="${title}">${plays.map(v=>v.join('/')).join(' ')}</textarea>
    <div class="bar"><span id="running" role="status"></span>
      <button type="button" class="btn" id="calculate">${t('Pasar a la tabla','Taulara eraman')}</button></div>`}
  </details>`;
}

function strips(root,check,t){
  const button=root.querySelector('#seeStrips');
  if(!button)return;
  const pane=root.querySelector('#strips');
  button.onclick=()=>{
    pane.hidden=!pane.hidden;
    button.setAttribute('aria-expanded',String(!pane.hidden));
    button.textContent=pane.hidden?t('Ampliar columnas del acta','Handitu aktako zutabeak'):t('Ocultar ampliación','Ezkutatu handitzea');
    if(pane.hidden||pane.childElementCount)return;
    const image=new Image();
    image.referrerPolicy='no-referrer';
    pane.textContent=t('Abriendo imagen…','Irudia irekitzen…');
    image.onerror=()=>{pane.textContent=t('Consulta el acta original. No se ha podido abrir la imagen.','Ikusi jatorrizko akta. Ezin izan da irudia ireki.');};
    image.onload=()=>{
      if(!pane.isConnected)return;
      pane.replaceChildren();
      for(const track of check.guide.bands){
        const canvas=document.createElement('canvas');
        canvas.width=136;
        canvas.height=1728;
        const ctx=canvas.getContext('2d');
        if(!ctx)return image.onerror();
        // Corregir la inclinación siguiendo los bordes de la cuadrícula.
        // El visor no lee píxeles, no guarda el archivo ni lo envía a otro servicio.
        for(let y=0;y<864;y++){
          const i=y>>5, f=(y%32)/32;
          const [a,b]=track[i].map((x,j)=>image.naturalWidth*((1-f)*x+f*track[i+1][j])/10000);
          const h=image.naturalHeight/1280;
          ctx.drawImage(image,a,(224+y)*h,b-a,h,0,2*y,136,2);
        }
        pane.append(canvas);
      }
    };
    image.src=check.source;
  };
}

export function startHandEditor({root,entry,goal,t,fill}){
  strips(root,entry.check,t);
  const field=root.querySelector('#plays');
  if(!field)return;
  const shirt=root.querySelector('#shirt'),running=root.querySelector('#running'),button=root.querySelector('#calculate');
  const get=()=>field.value.trim()?parsePlays(field.value):[];
  const error=t('Revisa la secuencia. Cada canasta debe sumar 1, 2 o 3.','Egiaztatu segida. Saskiratze bakoitzak puntu 1, 2 edo 3 gehitu behar ditu.');
  function update(){
    const plays=get(),last=plays.at(-1)?.[1]??0;
    const ok=!plays.length||last<=goal&&scoreRows(plays,last);
    button.disabled=!(ok&&last===goal&&goal>0);
    running.textContent=ok?last+' / '+goal:error;
    return ok;
  }
  function show(plays){
    field.value=plays.map(p=>p.join('/')).join(' ');
    field.scrollTop=field.scrollHeight;
    update();
    shirt.focus();
    shirt.select();
  }
  field.addEventListener('input',update);
  for(const b of root.querySelectorAll('[data-points]'))b.onclick=()=>{
    if(!update())return;
    if(!/^\d{1,3}$/.test(shirt.value)){
      running.textContent=t('Indica el dorsal.','Idatzi dortsala.');
      return shirt.focus();
    }
    const plays=get(), next=(plays.at(-1)?.[1]??0)+Number(b.dataset.points);
    if(next>goal){running.textContent=t('El tanteo supera el resultado.','Tanteoak emaitza gainditu du.');return;}
    show(plays.concat([[shirt.value,next]]));
  };
  shirt.addEventListener('keydown',e=>{if(e.key==='Enter')e.preventDefault();});
  root.querySelector('#undoPlay').onclick=()=>{
    field.value=field.value.trim().replace(/[\s,;]*[^\s,;]+$/,'');
    update();
  };
  button.onclick=()=>{
    const rows=scoreRows(get(),goal);
    if(!rows)return update();
    if(!fill(rows)){
      running.textContent=t('Ya has editado la tabla. Ajusta las filas para conservar tus cambios.',
        'Taula editatu duzu. Doitu errenkadak aldaketak gordetzeko.');
      return;
    }
    running.textContent=t('Tabla preparada. Revisa los dorsales y completa los nombres.','Taula prest dago. Egiaztatu dortsalak eta osatu izenak.');
  };
  update();
}
