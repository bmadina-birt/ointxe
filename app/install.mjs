// La invitación nativa es de un solo uso. Al descartarla queda disponible la ayuda manual.
export function installation(win,onChange){
  const display=win.matchMedia?.('(display-mode: standalone), (display-mode: fullscreen), (display-mode: minimal-ui)');
  const mobile=win.matchMedia?.('(max-width: 790px), (pointer: coarse)');
  let offer=null,installed=false,busy=false;
  const visible=()=>!installed&&!display?.matches&&!win.navigator?.standalone;
  const change=()=>onChange({visible:visible(),ready:!!offer});
  win.addEventListener('beforeinstallprompt',event=>{
    if(!visible()||!mobile?.matches||typeof event.prompt!=='function')return;
    event.preventDefault();
    offer=event;
    change();
  });
  const done=()=>{installed=true;offer=null;change();};
  win.addEventListener('appinstalled',done);
  display?.addEventListener?.('change',change);
  async function request(){
    if(!visible()||busy)return;
    if(!offer)return 'help';
    const current=offer;
    offer=null;
    busy=true;
    try{
      // prompt() necesita el gesto original. No hacer operaciones asíncronas antes.
      const result=await current.prompt()??await current.userChoice;
      if(result?.outcome==='accepted')done();
    }catch{
      if(visible())return 'help';
    }finally{
      busy=false;
    }
  }
  return {visible,request,ready:()=>!!offer};
}

export function installSteps(nav,t){
  const apple=/iPhone|iPad|iPod/.test(nav.userAgent)||(/Mac/.test(nav.platform)&&nav.maxTouchPoints>1);
  if(apple)return [
    t('Abre esta página en Safari y toca Compartir. Si no lo ves, abre el menú de la página.','Ireki orri hau Safarin eta sakatu Partekatu. Aukera hori ikusten ez baduzu, ireki orriaren menua.'),
    t('Elige «Añadir a pantalla de inicio». Si no aparece, busca «Editar acciones».','Aukeratu «Gehitu hasierako pantailan». Agertzen ez bada, bilatu «Editatu ekintzak».'),
    t('Activa «Abrir como app web» si aparece y toca «Añadir».','«Ireki web-aplikazio gisa» agertzen bada, aktibatu eta sakatu «Gehitu».')
  ];
  if(/Android/i.test(nav.userAgent)||nav.userAgentData?.platform==='Android')return [
    t('Abre esta página en Chrome y toca el menú ⋮ junto a la dirección.','Ireki orri hau Chromen eta sakatu helbidearen ondoko ⋮ menua.'),
    t('Elige «Instalar y crear acceso directo» o «Añadir a pantalla de inicio».','Aukeratu «Instalatu eta sortu lasterbidea» edo «Gehitu hasierako pantailan».'),
    t('Pulsa «Instalar» o «Añadir» para confirmar.','Berresteko, sakatu «Instalatu» edo «Gehitu».')
  ];
  return [
    t('Abre esta página en el navegador de tu dispositivo.','Ireki orri hau zure gailuko nabigatzailean.'),
    t('Busca «Instalar aplicación» o «Añadir a pantalla de inicio» en su menú y confirma.','Bilatu «Instalatu aplikazioa» edo «Gehitu hasierako pantailan» menuan eta berretsi.'),
    t('En iPhone o iPad, usa la opción Compartir de Safari. En Android, abre el menú ⋮ de Chrome.','iPhonean edo iPadean, erabili Safariko Partekatu aukera. Androiden, ireki Chrome-ko ⋮ menua.')
  ];
}
