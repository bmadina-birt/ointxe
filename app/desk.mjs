import {RefreshCw,LockKeyhole} from 'lucide';
import {initialNews,matchArticle} from './home.mjs';
import {articlePhotos,manualNewsId,picture,uploaded,newArticle,newCampusEdition,checkArticle,currentText,madridTime,publishedFeed,showDate,statusOf} from './news.mjs';
import {dashboard,editorView,errorText,photoFields,photoInfo,previewView,publishName,rowsView,writingView} from './desk-view.mjs';
import {attachComposer,uploadPhoto} from './desk-tools.mjs';
import {clubRequest} from './requests.mjs';

async function request(command){
  const res=await clubRequest('/api/edicion',command?JSON.stringify(command):undefined);
  if(res.status===403)throw Error('auth');
  if(res.status===409)throw Error('conflict');
  if(res.status===422)throw Error((await res.json()).error);
  if(!res.ok)throw Error(command?'save':'load');
  return res.json();
}
async function requestPhotos(id){
  const res=await fetch(id?picture(id):'/api/fotos',{method:id?'DELETE':'GET',cache:'no-store',redirect:'error',
    headers:{'X-Club-Request':'1',...(id?{'Content-Type':'application/json'}:{})}});
  if(res.status===403)throw Error('auth');
  if(res.status===409)throw Error('inUse');
  if(!res.ok)throw Error(id?'photoDelete':'load');
  const data=await res.json();
  if(id?data.deleted!==id:!Array.isArray(data))throw Error(id?'photoDelete':'load');
  return id?data:data.filter(file=>uploaded(file.id));
}
export function createDesk(onFeed){
  let root,ctx,s,version=0;
  const $=selector=>root?.querySelector(selector);
  const t=(es,eu)=>ctx.t(es,eu);
  const list=()=>{$('.deskRows').innerHTML=rowsView(s,ctx);};
  function showError(reason){
    const text=errorText(reason,t);
    const box=$('.deskAlertBox');
    if(box){box.textContent=text;box.hidden=false;}
    ctx.notify(text);
  }
  function mark(){
    s.dirty=true;
    const label=$('.deskSaved');
    if(label)label.textContent=t('Cambios sin guardar','Gorde gabeko aldaketak');
    $('.deskAlertBox').hidden=true;
  }
  function busy(value){
    s.busy=value;
    root.setAttribute('aria-busy',String(value));
    $('.deskWork').inert=value;
    if($('.deskSaved'))$('.deskSaved').textContent=value?t('Guardando…','Gordetzen…'):s.dirty?t('Cambios sin guardar','Gorde gabeko aldaketak'):'';
  }
  function bindText(){
    attachComposer(root,s.article[s.lang],ctx.esc,mark);
  }
  function refreshPhotos(){
    $('.deskPhotos').innerHTML=photoFields(s.article,ctx);
    mark();
  }
  function draw(){
    const html=s.article?editorView(s,ctx):dashboard(s,ctx);
    root.innerHTML=`<div role="alert" class="deskAlert deskAlertBox" hidden></div><div class="deskWork">${html}</div><dialog class="deskDialog" aria-label="${t('Noticias','Albisteak')}"></dialog>`;
    if(s.article)bindText();
  }
  function begin(){
    const [,id,game,slot]=s.hash.split('/');
    const row=s.rows.find(r=>r.id===id);
    if(id==='edicion'){
      const source=s.rows.find(r=>r.id===game);
      const previous=source?.draft||source?.live;
      if(previous?.category==='campus'){
        s.reference=previous;
        s.article=newCampusEdition('n-'+crypto.randomUUID());
      }
    }else if(id==='nueva'){
      const key='n-'+crypto.randomUUID();
      s.article=game&&game!=='pos'?matchArticle(key,ctx.data,ctx.now,game):newArticle(key);
    }else if(row&&!row.archived){
      s.row=row;
      s.article=structuredClone(row.draft||row.live);
    }
    if(s.article&&!s.reference&&slot&&['1','2','3'].includes(slot))s.article.slot=Number(slot);
    if(!s.article&&!['','cronicas','portada','fotos'].includes(s.tab)){
      location.replace('#admin');
      return;
    }
    draw();
    if(slot||game&&id==='nueva')mark();
  }
  async function load(){
    const run=++version;
    root.innerHTML=`<div class="loading">${t('Cargando noticias…','Albisteak kargatzen…')}</div>`;
    try{
      const [rows,photos]=await Promise.all([request(),s.tab==='fotos'?requestPhotos():null]);
      if(version!==run)return;
      s.photos=photos;
      s.rows=[...rows,...initialNews().filter(a=>!rows.some(r=>r.id===a.id))];
      ctx.data.news=publishedFeed(rows);
      onFeed(ctx.data.news);
      begin();
    }catch(e){
      if(version!==run)return;
      root.innerHTML=`<div class="empty deskEmpty">${errorText(e.message==='auth'?'auth':'load',t)}
        <button data-op="reload" class="btn">${ctx.I(RefreshCw)}${t('Reintentar','Saiatu berriro')}</button></div>`;
    }
  }
  function dialog(content,preview=false){
    const node=$('.deskDialog');
    node.classList.toggle('isPreview',preview);
    node.innerHTML=content;
    if(!node.open)node.showModal();
    node.scrollTop=0;
  }
  function question(action,row){
    const a=action==='publish'?s.article:row.draft||row.live;
    const {esc,eu}=ctx;
    const label=action==='archive'?t('Archivar','Artxibatu'):action==='restore'?t('Recuperar borrador','Berreskuratu zirriborroa'):publishName(a,t);
    const scheduled=a.start>madridTime();
    const lines=[];
    if(action==='publish'){
      lines.push(scheduled?t('Disponible desde ','Noiztik ikusgai ')+showDate(a.start):t('Será visible al confirmar.','Berretsitakoan ikusgai egongo da.'));
      if(scheduled&&row?.live)lines.push(t('La versión anterior se retirará al programar esta.','Aurreko bertsioa kenduko da hau programatzean.'));
      if(a.category==='campus'&&!a.end)lines.push(t('Este campus quedará visible sin fecha de retirada.','Kanpus hau ikusgai geratuko da, amaiera-datarik gabe.'));
      if(a.end)lines.push(t('Retirada ','Amaiera ')+showDate(a.end));
      if(!a.eu.title.trim()||!a.es.title.trim())lines.push(t('Hay un solo idioma. Se mostrará ese texto en ambas versiones.','Hizkuntza bakarra dago. Bi bertsioetan testu hori agertuko da.'));
      if(a.slot)lines.push(t('Posición en portada ','Azaleko kokapena ')+a.slot+'. '+t('Sustituirá al destacado de esa posición mientras esté fijada.','Leku horretako albistea ordezkatuko du finkatuta dagoen bitartean.'));
    }else lines.push(action==='archive'?t('Se retirará de la web. Podrás recuperarla como borrador.','Webgunetik kenduko da. Zirriborro gisa berreskuratu ahal izango duzu.'):t('Podrás editarla antes de volver a publicarla.','Berriro argitaratu aurretik editatu ahal izango duzu.'));
    s.pending={action,row};
    dialog(`<h2>${label}</h2><h3>${esc(currentText(a,eu).title)}</h3>${lines.map(line=>`<p>${esc(line)}</p>`).join('')}
      <div class="actions"><button class="outline" data-op="cancel">${t('Cancelar','Utzi')}</button>
      <button class="btn" data-op="accept">${label}</button></div>`);
  }
  function confirmDelete(row,photo){
    const {t,esc,eu}=ctx;
    let title,detail;
    if(photo){
      title=t('¿Eliminar esta foto?','Argazki hau ezabatu?');
      detail=`${photo.pending?'':`<img class="deskRemovePreview" src="${picture(photo.id)}" alt="">`}
        <p>${photoInfo(photo)}</p><p>${t('Se eliminará el archivo del club. Esta acción no se puede deshacer.',
          'Fitxategia klubaren biltegitik ezabatuko da. Ezin da ekintza hau desegin.')}</p>`;
    }else{
      if(!row||!manualNewsId(row.id))return;
      title=t('¿Eliminar esta noticia?','Albiste hau ezabatu?');
      const status=statusOf(row),saved=row.draft||row.live;
      const lines=[];
      if(status==='published')lines.push(t('La noticia se retirará de la web.','Albistea webgunetik kenduko da.'));
      if(status==='scheduled')lines.push(t('Se cancelará la publicación programada.','Programatutako argitalpena bertan behera geratuko da.'));
      if(row.draft&&row.live)lines.push(t('Se eliminarán las dos versiones, incluido el borrador.','Bi bertsioak ezabatuko dira, zirriborroa barne.'));
      if(s.dirty)lines.push(t('También se perderán los cambios sin guardar.','Gorde gabeko aldaketak ere galduko dira.'));
      if(articlePhotos(saved).length||articlePhotos(row.live).length)lines.push(t('Las fotos se conservarán. Puedes eliminarlas en Fotos.','Argazkiak gordeko dira. Argazkiak atalean ezaba ditzakezu.'));
      lines.push(row.archived?t('No podrás recuperarla.','Ezin izango duzu berreskuratu.'):
        t('Esta acción no se puede deshacer. Si quieres conservar la noticia, archívala.','Ezin da ekintza hau desegin. Albistea gorde nahi baduzu, artxibatu.'));
      detail=`<h3>${esc(currentText(saved,eu).title)}</h3>${lines.map(line=>`<p>${esc(line)}</p>`).join('')}`;
    }
    s.pending={action:photo?'deletePhoto':'delete',row,photo};
    dialog(`<h2>${title}</h2>${detail}
      <div class="actions"><button type="button" class="outline" data-op="cancel" autofocus>${t('Cancelar','Utzi')}</button>
      <button type="button" class="btn deskConfirmDelete" data-op="accept">${t('Eliminar','Ezabatu')}</button></div>`);
  }
  async function removePhoto(photo){
    busy(true);
    try{
      await requestPhotos(photo.id);
      s.photos=s.photos.filter(p=>p.id!==photo.id);
      draw();
      ctx.notify(t('Foto eliminada','Argazkia ezabatuta'));
    }catch(e){showError(['auth','inUse'].includes(e.message)?e.message:'photoDelete');}
    finally{busy(false);}
  }
  function chooseSlot(n){
    const rows=s.rows.filter(r=>statusOf(r)==='published');
    dialog(`<h2>${t('Destacado','Nabarmendua')} ${n}</h2><p>${t('Abre una noticia y confirma su publicación en esta posición.','Ireki albiste bat eta berretsi toki honetan argitaratzeko.')}</p>
      ${rows.map(r=>`<a class="deskAssign" href="#admin/${r.id}/pos/${n}">${ctx.esc(currentText(r.live,ctx.eu).title)}</a>`).join('')}
      <div class="actions"><button data-op="cancel" class="outline">${t('Cerrar','Itxi')}</button>
      <a class="btn" href="#admin/nueva/pos/${n}">${t('Nueva noticia','Albiste berria')}</a></div>`);
  }
  async function send(action,row){
    const deleting=action==='delete';
    const article=deleting?{id:row.id}:s.article||row.draft||row.live;
    const revision=row?.revision||0;
    busy(true);
    try{
      const {row:updated,deleted}=await request({action,revision,article});
      if(deleting&&deleted!==row.id)throw Error('delete');
      s.rows=s.rows.filter(r=>r.id!==article.id);
      if(!deleting)s.rows.unshift(updated);
      s.dirty=false;
      s.busy=false;
      ctx.data.news=publishedFeed(s.rows.filter(r=>r.revision>0));
      onFeed(ctx.data.news);
      if(deleting){
        ctx.notify(t('Noticia eliminada','Albistea ezabatuta'));
        if(s.article){location.replace('#admin/noticias');return;}
        busy(false);
        list();
        return;
      }
      const message=action==='draft'?t('Borrador guardado','Zirriborroa gordeta'):
        action==='archive'?t('Noticia archivada','Albistea artxibatuta'):
        action==='restore'?t('Borrador recuperado','Zirriborroa berreskuratuta'):
        statusOf(updated)==='scheduled'?t('Noticia programada','Albistea programatuta'):t('Noticia publicada','Albistea argitaratuta');
      ctx.notify(message);
      if(action==='publish'){location.hash='admin';return;}
      if(action==='draft'){
        s.row=updated;
        const remove=$('[data-op="delete"]');
        if(remove)remove.hidden=false;
        s.hash='#admin/'+updated.id;
        history.replaceState(null,'',s.hash);
        s.article=structuredClone(updated.draft);
        busy(false);
        $('.deskSaved').textContent=message;
        return;
      }
      busy(false);
      list();
    }catch(e){
      busy(false);
      showError(!deleting||e.message==='auth'?e.message:e.message==='conflict'?'deleteConflict':'delete');
    }
  }
  function preview(op){
    if(op==='preview'){
      s.previewEU=s.lang==='eu';
      s.cover=false;
    }
    if(op==='preview-cover'||op==='preview-article')s.cover=op==='preview-cover';
    if(op==='preview-eu'||op==='preview-es')s.previewEU=op==='preview-eu';
    dialog(previewView(s,ctx,s.previewEU,s.cover),true);
  }
  function click(e){
    if(s.busy){e.preventDefault();return;}
    if(e.target.closest('.previewPage a')){e.preventDefault();return;}
    const b=e.target.closest('[data-op]');
    if(!b)return;
    const {op,key,index,slot}=b.dataset;
    const row=s.rows?.find(r=>r.id===b.closest('[data-row]')?.dataset.row);
    const a=s.article;
    if(op.startsWith('preview')){preview(op);return;}
    switch(op){
      case 'reload':load();break;
      case 'more':s.limit+=24;list();break;
      case 'assign':chooseSlot(slot);break;
      case 'lang':
        if(s.lang===key)break;
        s.lang=key;
        $('.deskWriting').innerHTML=writingView(s,ctx);
        bindText();break;
      case 'photo':
        if(a.photo===key)break;
        a.gallery=a.gallery.filter(id=>id!==key);
        a.photo=key;
        refreshPhotos();break;
      case 'remove':a.gallery.splice(+index,1);refreshPhotos();break;
      case 'upload':case 'gallery':
        s.gallery=op==='gallery';
        $('#newsFile').multiple=s.gallery;
        $('#newsFile').click();break;
      case 'unlink':
        a.game='';mark();$('.deskMatch').remove();break;
      case 'draft':case 'publish':{
        const error=checkArticle(a,op==='publish')||(['es','eu'].some(l=>a[l].body.length>14000)?'invalid':'');
        if(error){showError(error);return;}
        if(op==='draft')send(op,s.row);else question(op,s.row);
        break;
      }
      case 'archive':case 'restore':question(op,row);break;
      case 'delete':confirmDelete(row||s.row);break;
      case 'deletePhoto':{
        const photo=s.photos.find(p=>p.id===key);
        if(photo)confirmDelete(null,photo);
        break;
      }
      case 'accept':{
        if(!s.pending||!$('.deskDialog').open)break;
        const {action,row,photo}=s.pending;
        s.pending=null;
        $('.deskDialog').close();
        if(action==='deletePhoto')removePhoto(photo);else send(action,row);
        break;
      }
      case 'cancel':s.pending=null;$('.deskDialog').close();break;
    }
  }
  async function files(input){
    const values=[...input.files];
    if(!values.length)return;
    busy(true);
    try{
      for(const file of values.slice(0,s.gallery?6-s.article.gallery.length:1)){
        const key=await uploadPhoto(file);
        if(s.gallery)s.article.gallery.push(key);
        else s.article.photo=key;
        refreshPhotos();
      }
    }catch(e){showError(['auth','upload'].includes(e.message)?e.message:'photo');}
    finally{busy(false);input.value='';}
  }
  function update(e){
    const {name,value,id}=e.target;
    if(!name||id==='newsFile')return;
    if(!s.article){
      if(['find','filter','team'].includes(name)){s[name]=value;s.limit=24;list();}
      return;
    }
    const a=s.article;
    if(['title','intro','body','url','action'].includes(name))a[s.lang][name]=value;
    else if(['category','slot','team','start','end','credit'].includes(name)){
      a[name]=name==='slot'?Number(value):value;
      if(name==='start')$('[data-op="publish"] span').textContent=publishName(a,t);
      if(name==='team'&&a.game){
        const g=ctx.data.games.find(g=>g.id===a.game);
        if(!value||![g?.homeId,g?.awayId].includes(value)){a.game='';$('.deskMatch')?.remove();}
      }
    }else return;
    mark();
  }
  return {
    leave(hash){
      if(!s||s.hash===hash)return true;
      if(s.busy||s.dirty&&!window.confirm(t('¿Salir sin guardar los cambios?','Aldaketak gorde gabe irten nahi duzu?'))){
        history.replaceState(null,'',s.hash);
        return false;
      }
      version++;s=null;root=null;
      return true;
    },
    dirty:()=>s?.dirty||s?.busy,
    mount(node,tools,publisher){
      ctx=tools;root=node;
      if(publisher===null){root.innerHTML=`<div class="loading">${t('Comprobando acceso…','Sarbidea egiaztatzen…')}</div>`;return;}
      if(!publisher){root.innerHTML=`<div class="empty">${ctx.I(LockKeyhole,28)}<p>${errorText('auth',t)}</p><a class="btn" href="#inicio">${t('Inicio','Hasiera')}</a></div>`;return;}
      root.onclick=click;root.oninput=update;root.onchange=e=>{if(e.target.id==='newsFile')files(e.target);};
      if(s&&s.hash===location.hash){
        if(s.rows){draw();busy(!!s.busy);}
        else load();
        return;
      }
      s={hash:location.hash,tab:location.hash.split('/')[1]||'',find:'',team:'',filter:'',lang:ctx.eu?'eu':'es',limit:24};
      if(s.tab==='noticias')s.tab='';
      load();
    }
  };
}
