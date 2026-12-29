// Solo se importa en el panel autorizado. No se guarda la suscripción en localStorage.
export function watchView(control,t,esc,time){
  if(!control)return '';
  const {watch:w,season:s,devices:n}=control;
  const target=s?.target;
  const labels={provincial:['Provincial','Gipuzkoa'],schools:['Escuelas','Eskolak'],
    region:['Liga vasca','Euskal liga'],state:['Estatal','Estatukoa'],local:['Alto Deba','Debagoiena']};
  const link=v=>`https://www.gisaski.eus/es/competicion/calendario/?temporada=${encodeURIComponent(v)}`;
  const candidate=s?.candidate;
  const preview=control.preview;
  const pending=candidate&&Object.keys(labels).filter(k=>!candidate.refs[k]);
  const first=preview?.entries[0]?.first;
  return `<div class="oiWatch">
    <div class="oiPush" data-push>
      <div><b>${t('Avisos en este dispositivo','Abisuak gailu honetan')}</b>
      <p role="status">${t('Comprobando disponibilidad…','Erabilgarritasuna egiaztatzen…')}</p></div>
      <button type="button" class="outline" data-toggle hidden></button>
    </div>
    <details><summary>${t('Supervisión y dispositivos','Gainbegiratzea eta gailuak')}</summary>
      <p>${t('Control independiente en Cloudflare','Cloudflareko kontrol independentea')} · ${time(w?.checked)}</p>
      <p>${t('El segundo turno comprueba la última publicación 90 minutos después de la hora prevista.','Bigarren txandak aurreikusitako ordutik 90 minutura egiaztatzen du azken argitalpena.')}</p>
      <p>${t('Programación de GitHub','GitHubeko programazioa')} · ${!w?.workflow||w.workflow.state==='unknown'?t('Sin confirmar','Baieztatu gabe'):w.workflow.state==='active'?t('Activa','Aktibo'):t('Detenida','Geldituta')}</p>
      ${w?.unconfirmedSince?`<p>${t('No se han podido comprobar todas las ejecuciones desde','Ezin izan dira exekuzio guztiak egiaztatu data honetatik aurrera')} · ${time(w.unconfirmedSince)}. ${t('Se sigue comprobando la fecha de la agenda.','Agendaren data egiaztatzen jarraitzen dugu.')}</p>`:''}
      ${['disabled','inactive'].includes(w?.workflow?.state)&&!w.automatic?`<p>${t('Una persona con permisos de GitHub debe reactivar el flujo y ejecutarlo en main.','GitHubeko baimenak dituen norbaitek fluxua berraktibatu eta main adarrean exekutatu behar du.')}</p>`:''}
      <p>${t('Se comprueba cada media hora. Se avisa tras dos controles seguidos con la misma incidencia, entre las 8 y las 21 h. Solo se muestra un aviso genérico. Las suscripciones siguen activas al cerrar sesión y caducan a los 180 días.',
        'Ordu erdiro egiaztatzen da. Bi kontroletan jarraian arazo bera badago, abisu orokor bat bidaltzen da 08:00etatik 21:00etara. Harpidetzek aktibo jarraitzen dute saioa itxitakoan eta 180 egunera iraungitzen dira.')}</p>
      <p>${t('Dispositivos de Dirección','Zuzendaritzako gailuak')} · <span data-device-count>${Number(n)||0}</span></p>
      <button type="button" data-reset-push class="textlink" ${n?'':'hidden'}>${t('Dar de baja todos los dispositivos','Gailu guztien harpidetza eten')}</button>
    </details>
    ${target?`<details ${candidate?'open':''}><summary>${t('Próxima temporada','Hurrengo denboraldia')} · ${esc(target)}</summary>
      <p>${w?.archived?t('Agenda archivada','Agenda artxibatuta')+' · '+time(w.archived):t('Copia de temporada pendiente','Denboraldiko kopiaren zain')}</p>
      <p>${candidate?t('Gisaski ya publica la nueva temporada. Confirma los grupos del club y las inscripciones de FEB y Basketbasko antes de cambiar de campaña.',
        'Gisaskik denboraldi berria argitaratu du. Egiaztatu klubaren multzoak eta FEBeko eta Basketbaskoko izen-emateak denboraldia aldatu aurretik.'):
        s.failedSince?t('No se pudo leer el catálogo. Se volverá a comprobar.','Ezin izan da katalogoa irakurri. Berriro egiaztatuko da.'):
          t('Se comprueba a diario. Cuando Gisaski publique la nueva temporada, aquí aparecerán sus competiciones.','Egunero egiaztatzen da. Gisaskik denboraldi berria argitaratzean, hemen agertuko dira lehiaketak.')}</p>
      ${candidate?`<p><b>${s.failedSince?t('Catálogo pendiente de verificar','Katalogoa egiaztatzeke'):
        preview?.discrepancy?t('Hay cambios de equipos o grupos por revisar','Talde edo multzo aldaketak berrikusteko daude'):
        pending.length?t('Faltan competiciones','Lehiaketak falta dira')+' · '+pending.map(k=>t(...labels[k])).join(', '):
        !preview?.games?t('A la espera de los calendarios','Egutegien zain'):t('Primer partido detectado','Aurkitutako lehen partida')+' · '+esc(first)}</b></p>
        ${preview?.discrepancy?`<p>${t('Se conserva el último inventario válido. Comprueba en la federación si ha cambiado una inscripción, una plaza de ascenso o el calendario.',
          'Azken zerrenda baliozkoa gorde dugu. Egiaztatu federazioan izen-emateren bat, igotzeko plazaren bat edo egutegia aldatu den.')} · ${time(preview.discrepancy)}</p>`:''}
        <ul>${Object.entries(labels).map(([k,label])=>`<li>${candidate.refs[k]?`<a rel="noopener noreferrer" target="_blank" href="${link(candidate.id)}&amp;referencia=${encodeURIComponent(candidate.refs[k])}">${t(...label)} ↗</a>`:t(...label)+' · '+t('Pendiente','Zain')}</li>`).join('')}</ul>
        ${preview?`<details><summary>${preview.teams} ${t('equipos','talde')} · ${preview.games} ${t('partidos detectados','partida aurkituta')}</summary>
          <p>Gisaski · ${time(preview.checked)}</p>
          ${preview.entries.map(item=>`<p><b>${esc(item.name)}</b> · ${esc(item.category)} · ${esc(item.first)}</p>`).join('')}</details>`:
          `<p>${t('A la espera del primer inventario de equipos con calendario.','Egutegia duten taldeen lehen zerrendaren zain.')}</p>`}
        <p>${t('La web conserva la temporada actual y no traslada permisos de entrenadores.','Webguneak oraingo denboraldia gordetzen du eta ez ditu entrenatzaileen baimenak lekualdatzen.')}</p>
        <a href="#admin/permisos">${t('Revisar permisos','Baimenak berrikusi')}</a>`:''}
    </details>`:''}
  </div>`;
}
export async function bindAlerts(root,{t,eu},ops,request){
  const area=root.querySelector('[data-push]');
  if(!area)return;
  const toggle=area.querySelector('[data-toggle]'),reset=root.querySelector('[data-reset-push]');
  const info=area.querySelector('p'),count=root.querySelector('[data-device-count]');
  const fail=()=>{info.textContent=t('No se pudo cambiar el aviso. Vuelve a abrir el panel.','Ezin izan da abisua aldatu. Ireki panela berriro.');};
  const draw=enabled=>{
    toggle.hidden=false;
    toggle.textContent=enabled?t('Desactivar avisos','Abisuak desgaitu'):t('Activar avisos','Abisuak gaitu');
    toggle.setAttribute('aria-pressed',String(enabled));
    info.textContent=enabled?t('Activos. Recibirás un aviso cuando haga falta intervenir.','Aktibatuta. Esku hartu behar denean abisua jasoko duzu.'):
      t('Solo para incidencias que requieren atención.','Esku hartu behar denean soilik.');
  };
  const quantity=n=>{count.textContent=String(n);reset.hidden=n===0;};
  let registration,sub,active=false;
  reset.onclick=async()=>{
    if(!window.confirm(t('¿Retirar los avisos de todos los dispositivos de Dirección?','Zuzendaritzako gailu guztietako abisuak kendu?')))return;
    reset.disabled=toggle.disabled=true;
    try{
      await request('avisos',{action:'reset'});
      quantity(0);active=false;
      if(registration)draw(false);
    }catch{fail();}finally{reset.disabled=toggle.disabled=false;}
  };
  if(!ops?.key||!globalThis.navigator?.serviceWorker||!globalThis.PushManager||!globalThis.Notification){
    info.textContent=t('En iPhone o iPad, añade la web a la pantalla de inicio y ábrela desde allí. En otros dispositivos usa un navegador compatible.','iPhone edo iPad batean, gehitu webgunea hasierako pantailan eta ireki handik. Beste gailuetan erabili nabigatzaile bateragarria.');
    return;
  }
  const denied=()=>{info.textContent=t('Habilita las notificaciones de Ointxe en los ajustes de tu navegador.','Gaitu Ointxeren jakinarazpenak nabigatzailearen ezarpenetan.');};
  try{
    registration=await navigator.serviceWorker.getRegistration();
    if(!registration?.pushManager){info.textContent=t('Vuelve a entrar cuando se instale la aplicación.','Sartu berriro aplikazioa instalatutakoan.');return;}
    sub=await registration.pushManager.getSubscription();
    if(sub)active=(await request('avisos',{action:'status',subscription:sub.toJSON()})).enabled;
    draw(active);
    if(!active&&Notification.permission==='denied')denied();
  }catch{fail();return;}
  toggle.onclick=async()=>{
    toggle.disabled=reset.disabled=true;
    try{
      if(active){
        await request('avisos',{action:'disable',subscription:sub.toJSON()});
        await sub.unsubscribe().catch(()=>{});
        sub=null;active=false;quantity(Math.max(+count.textContent-1,0));
      }else{
        const permission=Notification.permission==='granted'?'granted':await Notification.requestPermission();
        if(permission!=='granted'){denied();return;}
        const key=ops.key.replace(/-/g,'+').replace(/_/g,'/');
        const applicationServerKey=Uint8Array.from(atob(key),ch=>ch.charCodeAt(0));
        sub=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey});
        const resp=await request('avisos',{action:'enable',subscription:sub.toJSON(),lang:eu?'eu':'es'});
        active=resp.enabled;
        if(active)quantity(+count.textContent+1);
      }
      draw(active);
    }catch(e){
      if(e.message==='limit')info.textContent=t('Ya hay seis dispositivos registrados.','Sei gailu daude erregistratuta.');
      else fail();
    }finally{toggle.disabled=reset.disabled=false;}
  };
}
