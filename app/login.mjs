let email='',busy=false,lastRequest='',retryAt=0;
const call=(path,data={})=>fetch('/api/'+path,{method:'POST',headers:{'X-Club-Request':'1','Content-Type':'application/json'},
  body:JSON.stringify(data),credentials:'same-origin',cache:'no-store',redirect:'error'});

export function accessView(t,esc,{editor,publisher,canPosters,admin}){
  if(publisher===null)return `<div class="loading">${t('Comprobando el acceso…','Sarbidea egiaztatzen…')}</div>`;
  const content=canPosters||admin?`
    <h2>${t('Mi cuenta','Nire kontua')}</h2>
    ${admin?`<a class="btn" href="#admin">${t('Administración del club','Klubaren administrazioa')}</a>`:''}
    ${editor?`<a class="btn" href="#estadisticas/actas">${t('Jugadores y actas','Jokalariak eta aktak')}</a>`:''}
    ${publisher?`<a class="outline" href="#admin/noticias">${t('Noticias y portada','Albisteak eta hasiera')}</a>`:''}
    ${canPosters?`<a class="outline" href="#carteles">${t('Crear cartel','Sortu kartela')}</a>`:''}
    <button class="textlink" data-a="logout">${t('Cerrar sesión','Amaitu saioa')}</button>`:`
    <h2>${email?t('Revisa tu correo','Begiratu posta'):t('Acceso del club','Klubeko sarbidea')}</h2>
    <p>${email?t('Si el club te ha dado acceso, recibirás un código de seis cifras en','Klubak sarbidea eman badizu, sei zifrako kodea jasoko duzu helbide honetan')+' <b>'+esc(email)+'</b>.':
      t('Usa el correo que el club ha autorizado. Te enviaremos un código para entrar.','Erabili klubak baimendutako helbidea. Sartzeko kode bat bidaliko dizugu.')}</p>
    ${email?`<p>${t('Busca el mensaje de Neon Auth también en spam. Si no llega en un minuto, revisa la dirección o pide otro código.',
      'Begiratu Neon Auth-en mezua spam karpetan ere. Minutu batean iristen ez bada, egiaztatu helbidea edo eskatu beste kode bat.')}</p>`:''}
    <form id="clubLogin" method="post">
      ${email?`<label>${t('Código de acceso','Sarbide kodea')}<input name="code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="one-time-code" required></label>`:
        `<label>${t('Correo electrónico','Helbide elektronikoa')}<input name="email" type="email" maxlength="254" autocomplete="email" required></label>`}
      <button type="submit" class="btn">${email?t('Entrar','Sartu'):t('Recibir código','Jaso kodea')}</button>
      ${email?`<button type="button" class="textlink" data-a="newEmail">${t('Cambiar correo o pedir otro código','Aldatu helbidea edo eskatu beste kode bat')}</button>`:''}
    </form>`;
  return `<section class="accountPanel"><div class="accountCover"><img src="/img/home/harrobia.webp" alt=""><b>OINTXE<span>SASKIBALOIA</span></b></div>
    <div class="accountBody">${content}<div id="loginStatus" role="alert"></div></div></section>`;
}
export function attachLogin({t,render,notify}){
  const alert=msg=>{
    const box=document.querySelector('#loginStatus');
    if(box)box.textContent=msg;else notify(msg);
  };
  document.addEventListener('submit',async e=>{
    if(e.target.id!=='clubLogin')return;
    e.preventDefault();
    if(busy)return;
    const form=e.target,button=form.querySelector('button[type="submit"]');
    const data=new FormData(form),address=email||String(data.get('email')).trim().toLowerCase();
    // El servidor limita los envíos por dirección sin revelar a quién autoriza el club.
    const seconds=Math.ceil((retryAt-Date.now())/1000);
    if(!email&&address===lastRequest&&seconds>0){
      alert(t(`Espera ${seconds} s para pedir otro código.`,`Itxaron ${seconds} s beste kode bat eskatzeko.`));
      return;
    }
    busy=button.disabled=true;
    alert(t('Un momento…','Itxaron pixka bat…'));
    try{
      const response=await call(email?'entrar':'codigo',{email:address,code:data.get('code')});
      if(!email){lastRequest=address;retryAt=Date.now()+60000;}
      if(!response.ok){
        if(!email)alert(t('No se ha podido solicitar el código. Vuelve a intentarlo en un minuto.','Ezin izan da kodea eskatu. Saiatu berriro minutu bat barru.'));
        else alert(response.status===403?t('Código incorrecto o caducado.','Kodea okerra da edo iraungi da.'):
          t('No se ha podido comprobar el código. Inténtalo de nuevo.','Ezin izan da kodea egiaztatu. Saiatu berriro.'));
        return;
      }
      if(!email){email=address;render();document.querySelector('#clubLogin input')?.focus();return;}
      const profile=await (await fetch('/api/perfil',{cache:'no-store'})).json();
      if(!profile.posters&&!profile.admin){email='';render();alert(t('No se pudo abrir la sesión.','Ezin izan da saioa hasi.'));return;}
      email='';
      const origin=location.hash.match(/^#estadisticas\/actas\/[a-z0-9-]+\/partido\/([a-z0-9-]+)$/);
      if(origin&&profile.editor)history.replaceState(null,'','#partido/'+origin[1]);
      else if(location.hash==='#acceso')history.replaceState(null,'',profile.admin?'#admin':profile.editor?'#estadisticas/actas':'#carteles');
      location.reload();
    }catch{alert(t('Comprueba la conexión e inténtalo de nuevo.','Egiaztatu konexioa eta saiatu berriro.'));}
    finally{button.disabled=busy=false;}
  });
  document.addEventListener('click',async e=>{
    const action=e.target.closest('[data-a]')?.dataset.a;
    if(action==='newEmail'&&!busy){email='';render();}
    if(action==='logout'&&!busy){
      busy=true;
      try{
        const r=await call('salir');
        if(!r.ok)throw Error();
        history.replaceState(null,'','#inicio');
        location.reload();
      }catch{alert(t('No se pudo cerrar la sesión. Vuelve a intentarlo.','Ezin izan da saioa amaitu. Saiatu berriro.'));}
      finally{busy=false;}
    }
  });
}
