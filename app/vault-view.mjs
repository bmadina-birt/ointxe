import {seasonList,currentSeason,seasonSlug,sportsUrl} from './seasons.mjs';
import {classify,inspectZip} from './vault-zip.mjs';
import {isGame} from './originals.mjs';
import {sheetTeams} from './api/report.mjs';

export async function archiveDesk(root,ctx,request,busy){
  const {t,esc}=ctx;
  let season=currentSeason,files={},usage,limits,games=[],rows=[],sequence=0;
  const $=q=>root.querySelector(q);
  const label=g=>g.day.split('-').reverse().join('/')+' · '+g.home+' '+g.score.join('–')+' '+g.away;
  const path=()=>'/api/archivo/'+seasonSlug(season);
  const status={
    invalid:t('Formato no admitido','Formatua ez da onartzen'),other:t('Fuera de esta temporada','Beste denboraldi batekoa'),
    ready:t('Lista','Prest'),repeat:t('Repetida en el lote','Sortan errepikatuta'),choose:t('Elige el partido','Aukeratu partida'),
    exists:t('Ya archivada','Gordeta'),skip:t('Omitida','Baztertuta'),conflict:t('Hay otra versión','Beste bertsio bat dago'),
    saved:t('Guardada','Gordeta')
  };
  const msg={
    zip:t('No se puede leer ese ZIP. Comprueba los límites, el formato y que no lleve contraseña.','Ezin da ZIP hori irakurri. Egiaztatu mugak eta formatua, eta ez erabili pasahitzik.'),
    quota:t('Se ha alcanzado el límite de conservación. Se han pausado las altas.','Biltegiratzeko mugara iritsi gara. Igoerak eten dira.'),
    access:t('Revisa la sesión y los permisos para gestionar actas.','Egiaztatu saioa eta aktak kudeatzeko baimenak.'),
    conflict:t('Ese partido o documento ya tiene otra asociación. Se ha conservado el original.','Partida edo agiri hori beste batekin lotuta dago. Jatorrizkoa gorde da.'),
    stop:t('Carga interrumpida. Puedes volver a seleccionar el ZIP sin duplicar actas.','Igoera eten da. ZIP bera berriz aukeratuta ere, aktak ez dira bikoiztuko.')
  };
  root.innerHTML=`<a class="back panelBack" href="#admin">← ${t('Administración','Administrazioa')}</a>
    <div class="cpHero"><img src="/img/headers/equipos.webp" alt=""><div>
      <span class="leadKicker"><i></i> ${t('Acceso restringido','Sarbide mugatua')}</span>
      <h1>${t('Archivo de actas','Akten artxiboa')}</h1></div>
      <select aria-label="${t('Temporada','Denboraldia')}" data-season>${seasonList.map(s=>`<option>${s}</option>`).join('')}</select>
    </div><div class="vaultGrid"><div class="cpBox"><h3>${t('Guardado automático','Gordetze automatikoa')}</h3>
      <p>${t('Con cada actualización de la jornada, el club conserva las actas disponibles. El archivo empieza en 2025/26 y crece cada temporada.','Jardunaldia eguneratzen den bakoitzean, klubak eskuragarri dauden aktak gordetzen ditu. Artxiboa 2025/26 denboraldian hasten da eta urtez urte haziko da.')}</p>
      <p>${t('Las familias pueden consultar el enlace oficial mientras la federación lo mantenga. Solo las personas autorizadas pueden descargar la copia del club.','Familiek esteka ofiziala kontsulta dezakete federazioak eskuragarri duen bitartean. Baimendutako pertsonek soilik deskarga dezakete klubeko kopia.')}</p>
      <details class="vaultOptional"><summary>${t('Añadir copias del club desde un ZIP','Gehitu klubeko kopiak ZIP batetik')}</summary>
      <p>${t('Elige la temporada y un ZIP con hasta 100 actas en PDF, JPG o PNG. Usamos el número del partido para asociarlas.','Aukeratu denboraldia eta gehienez 100 akta dituen ZIP bat, PDF, JPG edo PNG formatuan. Partida zenbakiaren bidez lotuko ditugu.')}</p>
      <p><b>L3278104.jpg</b> · <b>gisaski-3278104.pdf</b></p>
      <label class="vaultFile">${t('Revisar archivos en este dispositivo','Aztertu fitxategiak gailu honetan')}
        <span class="btn">${t('Seleccionar ZIP','Aukeratu ZIP fitxategia')}</span>
        <input type="file" accept=".zip,application/zip" aria-label="${t('Seleccionar ZIP','Aukeratu ZIP fitxategia')}" disabled data-zip>
        <small>40 MiB ZIP · 64 MiB ${t('descomprimidos','deskonprimatuta')} · 8 MiB ${t('por acta','aktako')}</small></label>
      <p>${t('Solo se guardan las actas confirmadas. La copia es privada y no cambia las estadísticas ni publica enlaces.','Baieztatutako aktak soilik gordetzen dira. Kopia pribatua da, estatistikak ez dira aldatzen eta ez da estekarik argitaratzen.')}</p></details></div>
    <aside class="cpBox" data-space></aside></div>
    <div role="status" aria-live="polite" data-progress></div><div data-preview></div><div data-stock></div>`;
  const tell=(text,error=false)=>{
    $('[data-progress]').className=text?error?'vaultAlert':'cpAdvice':'';
    $('[data-progress]').textContent=text;
  };
  function inventory(){
    const saved=games.filter(g=>files[g.id]?.ready);
    const mb=n=>(n/1e6).toLocaleString('es-ES',{maximumFractionDigits:1,useGrouping:false});
    $('[data-space]').innerHTML=`<h3>${t('Custodia privada','Biltegiratze pribatua')}</h3>
      <strong class="vaultCount">${saved.length} <small>${t('originales de','jatorrizko akta ·')} ${season}</small></strong>
      <p>${t('Todas las temporadas','Denboraldi guztiak')}</p>
      <progress value="${usage.bytes}" max="${limits.bytes}" aria-label="${t('Almacenamiento','Biltegiratzea')}"></progress>
      <b>${mb(usage.bytes)} / ${mb(limits.bytes)} MB</b>
      <p>${usage.monthly} / ${limits.monthly} ${t('altas este mes','igoera hilabete honetan')}</p>
      <p>${t('Al alcanzar el límite se detienen las cargas. Se mantienen los partidos y las consultas.','Mugara iristean, igoerak geldituko dira. Partidak eta kontsultak eskuragarri egongo dira.')}</p>`;
    $('[data-stock]').innerHTML=saved.length?`<details class="cpBox"><summary>${t('Originales guardados','Gordetako jatorrizko aktak')} · ${season} (${saved.length})</summary>
      ${saved.map(g=>`<div class="vaultRow"><div>${esc(label(g))}<small>${g.id} · ${files[g.id].source==='zip'?'ZIP':t('Federación','Federazioa')}</small></div>
      <a class="outline" href="${path()}/${g.id}" download>${t('Descargar','Deskargatu')}</a>
      <a class="outline" href="${esc(sportsUrl(season,'estadisticas/actas/'+(g.homeId||g.awayId)+'/partido/'+g.id))}">${t('Abrir ficha','Ireki fitxa')}</a></div>`).join('')}</details>`:'';
  }
  function preview(){
    const states=classify(rows,files),num=states.filter(v=>v==='ready').length;
    const match=new Map(games.map(g=>[g.id,g]));
    $('[data-preview]').innerHTML=!rows.length?'':`<div class="cpBox">
      <div class="cpTitle"><h2>${t('Revisar lote','Berrikusi sorta')}</h2><b>${num} / ${rows.length} ${t('listas','prest')}</b></div>
      ${rows.map((r,i)=>{
        const state=states[i],game=match.get(r.id),can=['ready','repeat','skip'].includes(state);
        return `<div class="vaultRow"><input type="checkbox" aria-label="${esc(r.name)}" data-include="${i}" ${can?'':'disabled'} ${can&&r.selected?'checked':''}>
          <div><b>${esc(r.name)}</b>${game?`<small>${esc(label(game))}</small>`:''}
          ${!r.invalid&&!r.fixed&&!r.saved?`<button type="button" class="textlink" data-pair="${i}">${game?t('Cambiar partido','Aldatu partida'):t('Asignar partido','Lotu partida')}</button>`:''}</div>
          <span class="cpPill ${state==='ready'?'queued':state==='saved'?'':'pending'}">${status[state]}</span></div>`;
      }).join('')}
      <div class="cpActions"><button type="button" class="outline" data-clear>${t('Quitar lote','Kendu sorta')}</button>
      <button type="button" class="btn" data-save ${num?'':'disabled'}>${t('Guardar en privado','Gorde pribatuan')} (${num})</button></div></div>`;
  }
  async function load(){
    const n=++sequence,slug=seasonSlug(season);
    rows=[];preview();tell(t('Comprobando archivo…','Artxiboa egiaztatzen…'));
    $('[data-stock]').replaceChildren();$('[data-space]').replaceChildren();
    $('[data-zip]').disabled=true;
    try{
      const [data,plan]=await Promise.all([request(season===currentSeason?'agenda':'agenda/'+slug),request('archivo/'+slug)]);
      if(n!==sequence||!root.isConnected)return;
      if(data.season!==season)throw Error();
      games=data.games.filter(g=>g.score&&isGame(g.id)&&!g.archived&&sheetTeams(g,data).length).sort((a,b)=>b.day.localeCompare(a.day));
      ({files,usage,limits}=plan);
      inventory();tell('');$('[data-zip]').disabled=false;
    }catch{if(n===sequence)tell(msg.access,true);}
  }
  async function send(){
    const states=classify(rows,files),queue=rows.filter((_,i)=>states[i]==='ready');
    if(!queue.length)return;
    let done=0,conflicts=0;
    busy(true);
    try{
      for(const row of queue){
        if(!root.isConnected)break;
        tell(t('Guardando actas','Aktak gordetzen')+' · '+(done+conflicts+1)+' / '+queue.length);
        let result;
        for(let i=0;i<3;i++){
          result=await fetch(path()+'/'+row.id,{method:'PUT',cache:'no-store',redirect:'error',
            headers:{'X-Club-Request':'1','Content-Type':'application/octet-stream'},body:row.bytes,signal:AbortSignal.timeout(60000)});
          if(![423,429,503].includes(result.status)||i===2)break;
          await new Promise(resolve=>setTimeout(resolve,1200*(i+1)));
        }
        if(result.status===409){conflicts++;continue;}
        if(!result.ok)throw Error(result.status===507?'quota':result.status===403?'access':'stop');
        row.saved=true;done++;
      }
      tell(t('Actas guardadas','Gordetako aktak')+' · '+done+(conflicts?' · '+conflicts+' '+msg.conflict:''),!!conflicts);
    }catch(e){tell(msg[e.message]||msg.stop,true);}
    finally{
      try{({files,usage,limits}=await request('archivo/'+seasonSlug(season)));inventory();}catch{tell(msg.stop,true);}
      preview();busy(false);
    }
  }
  root.addEventListener('change',async e=>{
    const f=e.target,d=f.dataset;
    if(f.matches('[data-season]')){season=f.value;return load();}
    if(f.matches('[data-zip]')&&f.files.length){
      busy(true);tell(t('Verificando documentos…','Agiriak egiaztatzen…'));
      try{rows=await inspectZip(f.files[0],games);tell('');}
      catch{rows=[];tell(msg.zip,true);}
      finally{f.value='';preview();busy(false);}
    }else if(d.include!==undefined){rows[d.include].selected=f.checked;preview();}
    else if(d.manual!==undefined){const row=rows[d.manual];row.id=f.value;row.selected=!!f.value;preview();}
  });
  root.addEventListener('click',e=>{
    const el=e.target.closest('button');
    if(!el)return;
    if(el.matches('[data-clear]')){rows=[];preview();tell('');}
    if(el.matches('[data-save]'))void send();
    if(el.matches('[data-pair]')){
      const index=el.dataset.pair;
      const select=document.createElement('select');
      select.dataset.manual=index;select.setAttribute('aria-label',status.choose);
      select.innerHTML=`<option value="">${status.choose}</option>`+games.map(g=>`<option value="${g.id}">${esc(label(g))} · ${g.id}</option>`).join('');
      select.value=rows[index].id;el.replaceWith(select);select.focus();
    }
  });
  await load();
}
