import {bindShop} from './shop.mjs';
import {archiveDesk} from './vault-view.mjs';
import {fields,blank,checkPage,emailPattern,filePattern} from './club-fields.mjs';
import {bindAlerts} from './direction-watch.mjs';
import {seed} from './club-seed.mjs';
import {madridTime,showDate,validTime} from './news.mjs';
import {bindGallery} from './club-archive.mjs';
import {uploadPhoto} from './desk-tools.mjs';
import {dashboard,permissionView,teamView,editPage,preview,roles,schedule,stateText,core} from './panel-view.mjs';

const messages={
  auth:['Tu sesión ha caducado o no tienes permiso. Vuelve a entrar desde Mi cuenta.','Saioa iraungi da edo ez duzu baimenik. Sartu berriz Nire kontutik.'],
  conflict:['Otra persona ha hecho cambios. Conserva tu texto y vuelve a abrir la ficha antes de guardar.','Beste norbaitek aldaketak egin ditu. Kopiatu zure testua eta ireki berriro fitxa gorde aurretik.'],
  required:['Completa el campo indicado en ambos idiomas cuando corresponda.','Bete adierazitako eremua, bi hizkuntzetan hala dagokionean.'],
  invalid:['Revisa los datos. Utiliza enlaces completos que empiecen por https://.','Berrikusi datuak. Erabili https:// hasiera duten esteka osoak.'],
  upload:['No se ha podido subir el archivo. Revisa el formato y el tamaño.','Ezin izan da fitxategia igo. Berrikusi formatua eta tamaina.'],
  limit:['El contenido supera el límite. Reduce su tamaño.','Edukiak muga gainditu du. Murriztu tamaina.'],
  logos:['Se admiten hasta 12 patrocinadores principales activos.','Gehienez 12 babesle nagusi aktibo egon daitezke.'],
  max:['Se ha alcanzado el límite de elementos.','Elementu kopuruaren mugara iritsi zara.'],
  date:['Elige una fecha futura válida en horario de Madrid o déjala vacía.','Aukeratu etorkizuneko data baliozko bat Madrilgo orduan edo utzi hutsik.'],
  fixed:['Esta cuenta está protegida y no se puede modificar aquí.','Kontu hau babestuta dago eta ezin da hemen aldatu.'],
  file:['Ese archivo no pertenece a esta página. Vuelve a subirlo.','Fitxategi hori ez da orrialde honetakoa. Igo berriro.'],
  fail:['No se ha podido completar la operación. Comprueba la conexión e inténtalo otra vez.','Ezin izan da eragiketa burutu. Egiaztatu konexioa eta saiatu berriro.']
};
async function request(path,body,isPdf=false){
  const res=await fetch('/api/'+path,{
    method:isPdf?'POST':body?'PUT':'GET',cache:'no-store',redirect:'error',credentials:'same-origin',
    headers:body?{'X-Club-Request':'1','Content-Type':isPdf?'application/pdf':'application/json'}:{},
    body:isPdf?body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(isPdf?70000:24000)
  });
  const result=await res.json().catch(()=>null);
  if(!res.ok||!result)throw Error(result?.error==='fixed'?'fixed':res.status===403?'auth':res.status===409?'conflict':
    res.status===413?'limit':res.status===415?'upload':result?.reason||result?.error||'fail');
  return result;
}
const newGrant=()=>({account:'',role:'',teams:[],revision:0});
const pathValue=(obj,path)=>path.split('.').reduce((value,k)=>value[k],obj);

export function createPanel(){
  let root,ctx,s,serial=0;
  const $=sel=>root.querySelector(sel);
  const t=(a,b)=>ctx.t(a,b);
  const home=()=>location.replace('#admin');
  const top=()=>window.scrollTo({top:0,behavior:'instant'});
  const conflict=()=>s?.dirty&&!window.confirm(t('¿Descartar los cambios sin guardar?','Gorde gabeko aldaketak baztertu nahi dituzu?'));
  function message(code){
    const value=t(...(Object.hasOwn(messages,code)?messages[code]:messages.fail));
    const box=$('[data-alert]');
    if(box){box.textContent=value;box.hidden=false;}
    ctx.notify(value);
  }
  function mark(){
    s.dirty=true;
    if($('[data-state]'))$('[data-state]').textContent=stateText(s,t);
    if($('[data-alert]'))$('[data-alert]').hidden=true;
  }
  function busy(value){
    s.busy=value;
    root.inert=value;
    root.setAttribute('aria-busy',String(value));
    if($('[data-state]'))$('[data-state]').textContent=value?t('Guardando…','Gordetzen…'):stateText(s,t);
  }
  function draw(){
    const view=s.view==='page'?s.preview?preview:editPage:s.view==='access'?permissionView:s.view==='team'?teamView:dashboard;
    root.innerHTML=`<div role="alert" data-alert hidden></div>${view(s,ctx)}`;
    if(ctx.session.manage&&s.view==='home')void bindAlerts(root,ctx,s.operations,request);
    if(s.preview){
      bindGallery(root);
      if(s.key==='shop')bindShop(root,{...ctx,t:(a,b)=>s.lang?b:a},s.page,true);
    }
    busy(!!s.busy);
  }
  function adopt(row){
    s.page=row.page||structuredClone(seed[s.key]);
    s.revision=row.revision;s.versions=row.versions;s.dirty=false;s.starts='';
  }
  async function load(){
    const run=++serial;
    const [,area,key]=s.hash.split('/');
    const p=ctx.session;
    if(area==='archivo'){
      if(!p.manage||!p.editor)return home();
      root.onclick=root.onchange=root.oninput=null;
      return archiveDesk(root,ctx,request,value=>{if(run===serial)busy(value);});
    }
    s.key=key;
    s.view=area==='permisos'?'access':area==='equipo'?'team':area==='pagina'?'page':'home';
    if(s.view==='page'&&!p.sections.includes(key)||s.view==='access'&&!p.manage||
      s.view==='team'&&(!p.teams.includes(key)||!ctx.data.teams[key]))return home();
    const path=s.view==='page'?'gestion/'+key:s.view==='team'?'equipo/'+key:s.view==='access'?'permisos':'gestion';
    root.innerHTML=`<div class="loading">${t('Cargando panel…','Panela kargatzen…')}</div>`;
    try{
      const [payload,operations]=await Promise.all([request(path),
        p.manage&&s.view==='home'?request('operaciones').catch(()=>null):null]);
      if(run!==serial)return;
      s.operations=operations;
      if(s.view==='page')adopt(payload);
      else if(s.view==='team')s.stats=payload;
      else s.rows=payload;
      s.ready=true;
      draw();
    }catch(error){
      if(run!==serial)return;
      s.ready=false;
      root.innerHTML=`<div class="cpBox"><div role="alert" data-alert></div>
        <div class="cpActions"><a class="outline" href="#acceso">${t('Mi cuenta','Nire kontua')}</a>
        <button data-cmd="reload" class="btn">${t('Reintentar','Saiatu berriro')}</button></div></div>`;
      message(error.message);
    }
  }
  function setField(path,value){
    const names=path.split('.'),key=names.pop();
    const row=names.length?pathValue(s.page,names.join('.')):s.page;
    if(Array.isArray(row[key]))row[key][s.lang]=value;
    else row[key]=value;
    mark();
  }
  function update(e){
    if(s.busy||!s.ready)return;
    const el=e.target;
    if(el.hasAttribute('data-tab')){s.tab=el.value;draw();top();return;}
    if(el.dataset.path)setField(el.dataset.path,el.type==='checkbox'?el.checked:el.value);
    else if(el.hasAttribute('data-schedule')){
      s.starts=el.value;
      $('[data-cmd="publish"] span').textContent=s.starts>madridTime()?t('Programar','Programatu'):t('Publicar','Argitaratu');
    }else if(s.view==='access'){
      if(el.name==='account')s.grant.account=el.value.trim().toLowerCase();
      else if(el.name==='role'){
        s.grant.role=el.value;
        if(el.value!=='coach')s.grant.teams=[];
        draw();
      }else if(el.name==='team'){
        const ids=new Set(s.grant.teams);
        if(el.checked)ids.add(el.value);else ids.delete(el.value);
        s.grant.teams=ctx.ids.filter(id=>ids.has(id));
      }else return;
      mark();
    }
  }
  function focusIssue(error){
    const {field,reason,lang}=error;
    const [key,index]=field.split('.');
    if(lang!==undefined)s.lang=lang;
    s.tab=core.includes(key)?'main':fields[s.key][key]?.fields?key:'info';
    if(index!==undefined)s.expanded.add(key+'.'+index);
    draw();
    const input=$('[data-path="'+field+'"],[data-upload="'+field+'"]');
    input?.setAttribute('aria-invalid','true');
    input?.focus({preventScroll:true});
    input?.closest('label')?.scrollIntoView({block:'center'});
    message(reason);
  }
  async function save(action){
    const publish=action==='publish';
    const {error}=checkPage(s.key,s.page,publish);
    if(error)return focusIssue(error);
    const starts=publish?s.starts:'';
    if(starts&&(!validTime(starts)||starts<madridTime())){message('date');$('[data-schedule]').focus();return;}
    if(publish){
      const when=starts?t('Programar para el ','Programatu ')+showDate(starts):t('Publicar ahora','Argitaratu orain');
      const replace=schedule(s)?t(' Se sustituirá la programación anterior.',' Aurreko programazioa ordeztuko da.'):'';
      if(!window.confirm(when+' · '+t(...seed[s.key].title)+t(' en ambos idiomas.',' bi hizkuntzetan.')+replace))return;
    }
    if(action==='cancel'&&!window.confirm(t('¿Cancelar la publicación programada y conservar el contenido como borrador?',
      'Programatutako argitalpena bertan behera utzi eta edukia zirriborro gisa gorde?')))return;
    const planned=s.starts;
    busy(true);
    const saved=await request('gestion/'+s.key,{page:s.page,revision:s.revision,starts,action});
    adopt(saved);
    if(action==='draft')s.starts=planned;
    draw();
    ctx.notify(publish?starts?t('Publicación programada','Argitalpena programatuta'):t('Página publicada','Orrialdea argitaratuta'):t('Borrador guardado','Zirriborroa gordeta'));
    if(action!=='draft')await ctx.refresh();
  }
  async function permission(remove){
    const grant={...s.grant};
    if(!grant.role||!emailPattern.test(grant.account)||grant.role==='coach'&&!grant.teams.length&&!remove)return message('invalid');
    if(remove){grant.role='none';grant.teams=[];}
    const current=s.rows.find(row=>row.account===grant.account);
    if(!grant.revision&&current){
      if(current.role!=='none'){message('conflict');return;}
      grant.revision=current.revision;
    }
    const question=(remove?t('Retirar el acceso','Kendu sarbidea'):t('Asignar','Esleitu')+' · '+t(...roles[grant.role]))+
      '\n'+grant.account+'\n'+grant.teams.map(ctx.label).join('\n');
    if(!window.confirm(question))return;
    s.rows=await request('permisos',grant);
    s.grant=newGrant();s.dirty=false;
    draw();top();
    ctx.notify(t('Permisos actualizados','Baimenak eguneratuta'));
  }
  function alter(cmd,key){
    const [field,num]=key.split('.'),rows=s.page[field];
    const def=fields[s.key][field];
    let index=Number(num);
    if(cmd==='add'){
      if(rows.length>=def.max)return message('max');
      index=rows.length;
      rows.push(blank(def.fields));
    }else if(cmd==='remove'){
      if(!window.confirm(t('¿Quitar este elemento? Las versiones anteriores se conservarán.','Elementua kendu? Aurreko bertsioak gorde egingo dira.')))return;
      rows.splice(index,1);
    }else{
      const next=index+(cmd==='up'?-1:1);
      if(next<0||next>=rows.length)return;
      [rows[index],rows[next]]=[rows[next],rows[index]];
      index=next;
    }
    s.expanded.clear();
    const path=field+'.'+index;
    if(cmd!=='remove')s.expanded.add(path);
    mark();draw();
    $('[data-row="'+path+'"]')?.scrollIntoView({block:'start'});
  }
  async function upload(e){
    const input=e.target,path=input.dataset.upload,file=input.files?.[0];
    if(!path||!file||s.busy)return;
    const run=serial;
    busy(true);
    try{
      let id;
      if(path.endsWith('.file')){
        if(file.type!=='application/pdf'||file.size>8388608)throw Error('upload');
        const result=await request('gestion/'+s.key+'/archivo',file,true);
        id=result.id;
        if(!filePattern.test(id))throw Error('upload');
      }else id=await uploadPhoto(file,s.key);
      if(run!==serial)return;
      setField(path,id);
      if(path.endsWith('.file'))setField(path.slice(0,-4)+'pages','');
      draw();
      ctx.notify(t('Archivo preparado. Guarda o publica los cambios.','Fitxategia prest. Gorde edo argitaratu aldaketak.'));
    }catch(e){if(run===serial)message(e.message==='auth'?'auth':'upload');}
    finally{if(run===serial){busy(false);input.value='';}}
  }
  async function click(e){
    const button=e.target.closest('[data-cmd]');
    if(!button){
      if(s.preview&&e.target.closest('a:not([data-photo])')&&!e.target.closest('.clubZoom'))e.preventDefault();
      return;
    }
    e.preventDefault();
    if(s.busy)return;
    const {cmd,key}=button.dataset;
    const run=serial;
    try{
      switch(cmd){
        case 'reload':return load();
        case 'tab':s.tab=key;draw();top();return;
        case 'language':s.lang=Number(key);draw();return;
        case 'preview':{
          const {error}=checkPage(s.key,s.page);
          if(error)return focusIssue(error);
          s.scroll=window.scrollY;s.preview=true;draw();top();return;
        }
        case 'edit':s.preview=false;draw();window.scrollTo({top:s.scroll||0});return;
        case 'up':case 'down':case 'remove':case 'add':return alter(cmd,key);
        case 'clear':setField(key,'');draw();return;
        case 'newPerson':case 'person':
          if(conflict())return;
          s.grant=cmd==='newPerson'?newGrant():structuredClone(s.rows[Number(key)]);
          s.dirty=false;draw();
          $('[data-grant]').scrollIntoView({block:'start'});$('[name=account]').focus({preventScroll:true});return;
        case 'grant':case 'revoke':busy(true);await permission(cmd==='revoke');return;
        case 'restore':
          if(conflict())return;
          busy(true);
          s.page=Number(key)?(await request('gestion/'+s.key+'/'+key)).page:structuredClone(seed[s.key]);
          s.starts='';s.expanded.clear();s.tab='main';mark();draw();top();
          ctx.notify(t('Versión recuperada para editar. Aún no se ha publicado.','Bertsioa berreskuratuta. Oraindik ez da argitaratu.'));return;
        case 'draft':case 'publish':case 'cancel':await save(cmd);return;
      }
    }catch(error){if(run===serial)message(error.message);}
    finally{if(run===serial&&s?.busy)busy(false);}
  }
  function reset(){serial++;s=null;root=null;}
  return {
    reset,
    leave(hash){
      if(!s||s.hash===hash)return true;
      if(s.busy||conflict()){history.replaceState(null,'',s.hash);return false;}
      reset();return true;
    },
    dirty:()=>s?.busy||s?.dirty,
    mount(node,tools){
      root=node;ctx=tools;
      node.onclick=click;node.oninput=update;node.onchange=upload;
      node.addEventListener('toggle',e=>{
        if(!s||root!==node||!node.contains(e.target))return;
        const id=e.target.dataset.row;
        if(id){if(e.target.open)s.expanded.add(id);else s.expanded.delete(id);}
      },true);
      if(s?.hash===location.hash&&s.ready){draw();return;}
      s={hash:location.hash,lang:Number(ctx.eu),tab:'main',expanded:new Set(),grant:newGrant()};
      load();
    }
  };
}
