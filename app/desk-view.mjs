import {Plus,Newspaper,PanelTop,Trophy,Search,SquarePen,Trash2,Archive,ArchiveRestore,Clock,CalendarDays,Eye,ImagePlus,
  Star,Check,X,Send,Save,Link2,ChevronDown,Bold,Italic,List,Heading2,Images,RefreshCw,FilePenLine,PenLine} from 'lucide';
import {norm,ours,title} from './domain.mjs';
import {homeEdition} from './home.mjs';
import {categories,photos,uploaded,manualNewsId,articlePhotos,asStory,currentText,madridTime,picture,showDate,statusOf} from './news.mjs';
import {storyPage,homeHero} from './home-view.mjs';
import {formatDate} from './language.mjs';

export const statusLabels={draft:['Borrador','Zirriborroa'],scheduled:['Programada','Programatuta'],
  published:['Publicada','Argitaratuta'],expired:['Caducada','Iraungita'],archived:['Archivada','Artxibatuta']};
export function errorText(error,t){
  const messages={
    title:['Escribe un titular.','Idatzi izenburua.'],
    url:['Comprueba que los enlaces empiecen por https://','Egiaztatu estekak https:// hasierarekin idatzi dituzula.'],
    text:['Añade una entradilla o un texto en cada idioma que tenga titular.','Izenburua duen hizkuntza bakoitzean, gehitu sarrera edo testua.'],
    date:['Revisa la fecha y la hora peninsular.','Egiaztatu data eta ordua.'],
    end:['La retirada debe ser posterior al inicio y a la hora actual.','Amaiera hasieraren eta oraingo orduaren ondoren izan behar da.'],
    invalid:['Comprueba los datos y la longitud de los textos.','Egiaztatu datuak eta testuen luzera.'],
    auth:['Tu cuenta no tiene acceso a Comunicación.','Zure kontuak ez du Komunikazioan sartzeko baimenik.'],
    conflict:['Otra persona ha editado esta noticia. Copia tus cambios y vuelve a abrirla antes de guardar.','Beste norbaitek aldatu du albistea. Kopiatu zure aldaketak eta ireki berriro gorde aurretik.'],
    inUse:['Otra noticia utiliza esta foto. Actualiza la lista para ver dónde se usa.','Beste albiste batek argazki hau erabiltzen du. Eguneratu zerrenda non erabiltzen den ikusteko.'],
    photoMissing:['Ya no está disponible una de las fotos. Sustitúyela o quítala antes de guardar.','Argazkietako bat ez dago eskuragarri. Ordeztu edo kendu gorde aurretik.'],
    photoDelete:['No se pudo confirmar el borrado. Actualiza la lista y vuelve a intentarlo.','Ezin izan da egiaztatu argazkia ezabatu den. Eguneratu zerrenda eta saiatu berriro.'],
    photo:['Elige una imagen JPG, PNG o WebP de hasta 20 MB.','Aukeratu gehienez 20 MB-ko JPG, PNG edo WebP irudi bat.'],
    upload:['No se ha podido subir la foto. Vuelve a intentarlo.','Ezin izan da argazkia igo. Saiatu berriro.'],
    load:['No se han podido cargar las noticias.','Ezin izan dira albisteak eskuratu.'],
    delete:['No se pudo confirmar la eliminación. Actualiza la lista para comprobarlo.','Ezin izan da egiaztatu albistea ezabatu den. Eguneratu zerrenda egiaztatzeko.'],
    deleteConflict:['La noticia ha cambiado o ya se ha eliminado. Actualiza la lista antes de continuar.','Albistea aldatu edo ezabatu egin da. Jarraitu aurretik, eguneratu zerrenda.'],
    save:['No se pudo confirmar el guardado. Conservamos tu texto aquí.','Ezin izan da baieztatu albistea gorde denik. Zure testua hemen dago oraindik.']
  };
  return t(...(messages[error]||messages.save));
}

const option=(value,label,current,esc)=>`<option value="${esc(value)}" ${value===current?'selected':''}>${esc(label)}</option>`;
const choose=(name,selected,items,{I,esc},attrs='')=>`<span class="deskSelect"><select name="${name}" ${attrs}>${items.map(([v,label])=>option(v,label,selected,esc)).join('')}</select>${I(ChevronDown,17)}</span>`;
const iconButton=(key,icon,caption,{I,esc},extra='')=>`<button type="button" class="deskIcon" title="${esc(caption)}" aria-label="${esc(caption)}" data-op="${key}" ${extra}>${I(icon,18)}</button>`;

export function dashboard(state,ctx){
  const {t,I,esc}=ctx;
  const tabs=[['',Newspaper,t('Noticias','Albisteak')],['portada',PanelTop,t('Portada','Azala')],['cronicas',Trophy,t('Crónicas','Kronikak')],['fotos',Images,t('Fotos','Argazkiak')]];
  const filters=Object.entries(statusLabels).map(([v,n])=>[v,t(...n)]);
  return `<header class="deskHead">
    <div><p class="deskName"><i></i>Ointxe · ${t('Comunicación','Komunikazioa')}</p><h1>${t('Noticias y portada','Albisteak eta azala')}</h1></div>
    <div class="deskHeadActions">
      <a class="outline" href="#inicio">${I(Eye,18)}${t('Ver portada','Ikusi azala')}</a>
      <a class="btn" href="#admin/nueva">${I(Plus,19)}${t('Nueva noticia','Albiste berria')}</a>
    </div>
  </header>
  <div class="deskTabs">${tabs.map(([key,icon,name])=>`<a href="#admin/${key||'noticias'}" ${state.tab===key?'aria-current="page"':''}>${I(icon,18)}${name}</a>`).join('')}</div>
  ${state.tab==='portada'?coverView(ctx):state.tab==='fotos'?libraryView(state,ctx):`<section class="deskCard deskList">
    <div class="deskFilters">
      <label>${I(Search,19)}<input type="search" name="find" aria-label="${t('Buscar','Bilatu')}" placeholder="${state.tab?t('Buscar equipo o rival','Bilatu taldea edo aurkaria'):t('Buscar noticias','Bilatu albisteak')}" value="${esc(state.find)}"></label>
      ${state.tab?teamSelect(state.team,ctx,true):choose('filter',state.filter,[['',t('Todos los estados','Egoera guztiak')],...filters],ctx,`aria-label="${t('Estado','Egoera')}"`)}
      ${iconButton('reload',RefreshCw,t('Actualizar','Eguneratu'),ctx)}
    </div>
    <div class="deskRows">${rowsView(state,ctx)}</div>
  </section>`}`;
}
function libraryView(s,ctx){
  const {t,I}=ctx;
  const filter=[['',t('Todas las fotos','Argazki guztiak')],['free',t('Sin usar','Erabili gabe')],['used',t('En uso','Erabiltzen')]];
  return `<section class="deskCard deskLibrary">
    <div class="deskFilters"><h2>${t('Fotos subidas','Igotako argazkiak')} · ${s.photos.length}</h2>
      ${choose('filter',s.filter,filter,ctx,`aria-label="${t('Uso de la foto','Argazkiaren erabilera')}"`)}
      ${iconButton('reload',RefreshCw,t('Actualizar','Eguneratu'),ctx)}
    </div>
    <p class="deskHint">${t('Solo puedes eliminar las fotos que ya no se usan. Si una foto está en una noticia, cámbiala o quítala primero. Revisa también los borradores y las noticias archivadas.',
      'Erabiltzen ez diren argazkiak bakarrik ezaba ditzakezu. Argazkia albiste batean badago, aldatu edo kendu lehenik. Begiratu zirriborroak eta artxibatutako albisteak ere.')}</p>
    <div class="deskRows">${rowsView(s,ctx)}</div>
  </section>`;
}
export function photoInfo(photo){
  const date=showDate(madridTime(new Date(photo.added)));
  return date+' · '+Math.max(1,Math.round(photo.size/1024))+' kB';
}
function libraryRows(s,{t,eu,esc,I},empty){
  const links=new Map();
  for(const row of s.rows)for(const a of [row.draft,row.live]){
    if(!a)continue;
    const state=row.archived?'archived':a===row.draft?'draft':statusOf(row);
    for(const id of articlePhotos(a)){
      if(!links.has(id))links.set(id,[]);
      const title=esc(currentText(a,eu).title);
      links.get(id).push(`<li><b>${t(...statusLabels[state])}</b> · ${row.archived?title:`<a href="#admin/${esc(row.id)}">${title}</a>`}</li>`);
    }
  }
  const photos=s.photos.filter(p=>!s.filter||links.has(p.id)===(s.filter==='used'));
  return photos.slice(0,s.limit).map(p=>{
    const uses=links.get(p.id);
    return `<article class="deskFile">
      ${p.pending?`<div class="deskPending">${I(RefreshCw,26)} ${t('Eliminación pendiente','Ezabatu gabe')}</div>`:
        `<img src="${picture(p.id)}" alt="${t('Foto subida','Igotako argazkia')} · ${photoInfo(p)}" loading="lazy">`}
      <div><small>${photoInfo(p)}</small>
        ${uses?`<ul>${uses.join('')}</ul>`:`<button type="button" class="outline" data-op="deletePhoto" data-key="${esc(p.id)}">
          ${I(Trash2,16)} ${p.pending?t('Reintentar','Saiatu berriro'):t('Eliminar foto','Ezabatu argazkia')}</button>`}
      </div></article>`;
  }).join('')+(photos.length>s.limit?`<button data-op="more" class="deskMore textlink">${t('Ver más fotos','Ikusi argazki gehiago')}</button>`:'')||empty;
}
function coverView(ctx){
  const {data,now,eu,I,t,esc}=ctx;
  const {slides}=homeEdition(data,now,eu);
  const items=slides.map((slide,i)=>{
    const editable=!slide.target;
    return `<div class="deskCover deskCard">
      <div><img src="${picture(slide.photo)}" alt=""><b>0${i+1} · ${i===0?t('Principal','Nagusia'):t('Destacado','Nabarmendua')}</b></div>
      <section><small>${esc(slide.label)}</small><h3>${esc(slide.headline)}</h3>
      <span>${slide.slot?t('Posición elegida','Aukeratutako lekua'):t('Selección automática','Hautaketa automatikoa')}</span>
      <footer>${editable?`<a class="textlink" href="#admin/${slide.game&&!slide.manual?'nueva/'+esc(slide.game.id):esc(slide.key)}">${I(SquarePen,16)}${slide.game&&!slide.manual?t('Crear crónica','Sortu kronika'):t('Editar','Editatu')}</a>`:''}
      <button type="button" class="outline" data-op="assign" data-slot="${i+1}">${t('Elegir noticia','Aukeratu albistea')}</button></footer></section>
    </div>`;
  }).join('');
  return `<div class="deskExplainer">${I(PanelTop,19)}${t('Estos son los destacados que se ven ahora. Las posiciones libres se completan automáticamente.','Hauek dira orain ikusgai dauden albiste nabarmenduak. Hutsuneak automatikoki betetzen dira.')}</div>
    <div class="deskCovers">${items}</div>`;
}

export function rowsView(s,ctx){
  const {eu,t,I,esc,cat,data,now,shortDay}=ctx;
  const matches=v=>norm(v).includes(norm(s.find));
  const empty=`<p class="deskEmpty">${t('No hay resultados para esta selección.','Ez dago emaitzarik hautapen honetarako.')}</p>`;
  if(s.tab==='fotos')return libraryRows(s,ctx,empty);
  if(s.tab==='cronicas'){
    const games=data.games.filter(g=>!g.friendly&&g.day<=now&&g.score&&!g.archived&&!['cancelled','postponed','suspended'].includes(g.status)&&
      (!s.team||[g.homeId,g.awayId].includes(s.team))&&matches([g.home,g.away,cat(ours(g))].join(' ')))
      .sort((a,b)=>(b.day+b.hour).localeCompare(a.day+a.hour));
    return games.slice(0,s.limit).map(g=>{
      const existing=s.rows.find(r=>!r.archived&&(r.draft||r.live).game===g.id);
      return `<article class="deskRow gameNote">
        <time>${esc(shortDay(g.day))}</time>
        <div><small>${esc(cat(ours(g)))}</small><h3>${esc(title(g.home))} <b>${g.score.join('–')}</b> ${esc(title(g.away))}</h3></div>
        <a class="outline" href="#admin/${existing?existing.id:'nueva/'+esc(g.id)}">${I(PenLine,17)}${existing?t('Editar crónica','Editatu kronika'):t('Crear crónica','Sortu kronika')}</a>
      </article>`;
    }).join('')+(games.length>s.limit?`<button data-op="more" class="deskMore textlink">${t('Ver más partidos','Ikusi partida gehiago')}</button>`:'')||empty;
  }
  return s.rows.map(row=>{
    const a=row.draft||row.live,copy=currentText(a,eu),status=statusOf(row);
    if((s.filter&&s.filter!==status&&!(s.filter==='draft'&&row.draft&&!row.archived))||
      !matches([a.es.title,a.eu.title,...categories[a.category]].join(' ')))return '';
    const when=row.live?.start||a.start;
    const unpublished=row.draft&&row.live&&!row.archived;
    const label=row.archived?t('Recuperar borrador','Berreskuratu zirriborroa'):t('Archivar','Artxibatu');
    const edit=`#admin/${esc(row.id)}`;
    return `<article class="deskRow" data-row="${esc(row.id)}">
      <img src="${picture(a.photo)}" alt="" loading="lazy">
      <div class="deskTitle"><small>${t(...categories[a.category])} <span>${a.es.title?'ES':''}${a.es.title&&a.eu.title?' · ':''}${a.eu.title?'EU':''}</span></small>
        <h3>${row.archived?esc(copy.title):`<a href="${edit}">${esc(copy.title)}</a>`}</h3>
        <p>${when?I(CalendarDays,14)+' '+showDate(when):t('Sin fecha','Datarik gabe')}${unpublished?' · '+t('Cambios en borrador','Aldaketak zirriborroan'):''}</p></div>
      <div class="deskStatus"><span class="statePill ${status}">${t(...statusLabels[status])}</span>
        ${row.live?.slot&&!row.archived?`<small>${I(Star,14)} ${t('Portada','Azala')} · ${row.live.slot}</small>`:''}</div>
      <div class="deskTools">${status==='published'?`<a class="deskIcon" href="#noticia/${esc(row.id)}" aria-label="${t('Ver noticia','Ikusi albistea')}" title="${t('Ver noticia','Ikusi albistea')}">${I(Eye,18)}</a>`:''}
        ${a.category==='campus'?`<a class="outline editionLink" href="#admin/edicion/${esc(row.id)}">${I(Plus,17)} ${t('Nueva edición','Edizio berria')}</a>`:''}
        ${row.archived?'':`<a class="outline" href="${edit}">${I(SquarePen,17)} ${t('Editar','Editatu')}</a>`}
        ${iconButton(row.archived?'restore':'archive',row.archived?ArchiveRestore:Archive,label,ctx)}
        ${manualNewsId(row.id)?iconButton('delete',Trash2,t('Eliminar noticia','Ezabatu albistea')+' · '+copy.title,ctx):''}</div>
    </article>`;
  }).join('')||empty;
}
function teamSelect(value,ctx,filter=false){
  const {t,ids,label}=ctx;
  return choose('team',value,[['',filter?t('Todos los equipos','Talde guztiak'):t('Todo el club','Klub osoa')],...ids.map(id=>[id,label(id)])],ctx,filter?`aria-label="${t('Equipo','Taldea')}"`:'');
}
export function attachFields(a,ctx){
  const {t,esc}=ctx;
  const g=ctx.data.games.find(g=>g.id===a.game);
  return g?`<div class="deskMatch">${esc(title(g.home))} <b>${g.score.join('–')}</b> ${esc(title(g.away))}
    <button type="button" data-op="unlink" class="textlink">${t('Desvincular partido','Kendu partidaren esteka')}</button></div>`:'';
}
export function photoFields(a,ctx){
  const {t,I,esc}=ctx;
  const images=Array.from(new Set([a.photo,...a.gallery,...photos]));
  const gallery=a.gallery.map((id,i)=>`<div><img src="${picture(id)}" alt="">${iconButton('remove',X,t('Quitar foto','Kendu argazkia')+' '+(i+1),ctx,`data-index="${i}"`)}</div>`).join('');
  const names={smartlog:'Smartlog',lf2:'LF2',eskola:'Saskieskola',harrobia:t('Cantera','Harrobia'),campus:t('Campus','Kanpusa'),ondoan:'Ondoan',ointxapeldunak:'Ointxapeldunak'};
  return `<h2>${t('Fotografía','Argazkia')}</h2>
    <div class="deskPhoto"><img src="${picture(a.photo)}" alt="${t('Foto principal','Argazki nagusia')}">
    <button type="button" data-op="upload">${I(ImagePlus,18)} ${t('Subir foto','Igo argazkia')}</button></div>
    <div class="deskThumbs">${images.map((id,i)=>`<button type="button" data-op="photo" data-key="${esc(id)}" aria-pressed="${id===a.photo}" aria-label="${names[id]||t('Foto','Argazkia')+' '+i}"><img src="${picture(id)}" alt=""></button>`).join('')}</div>
    ${uploaded(a.photo)?`<button type="button" class="textlink" data-op="photo" data-key="eskola">${I(X,16)} ${t('Volver a la foto predeterminada','Jarri berriro lehenetsitako argazkia')}</button>`:''}
    <label class="deskField">${t('Crédito de la foto','Argazkiaren egilea')}<input name="credit" maxlength="100" value="${esc(a.credit)}" placeholder="Ointxe Saskibaloia"></label>
    ${gallery?`<div class="deskGallery">${gallery}</div>`:''}
    ${a.gallery.length<6?`<button type="button" class="textlink" data-op="gallery">${I(Images,17)}${t('Añadir a la galería','Gehitu galerian')} (${a.gallery.length}/6)</button>`:''}
    <input type="file" accept="image/jpeg,image/png,image/webp" hidden id="newsFile">
    <p class="deskHint">${t('Usa fotos autorizadas. Se optimizan al subirlas.','Erabili baimendutako argazkiak. Igotzean optimizatuko dira.')}
      ${t('Puedes eliminar las fotos que ya no uses en','Erabiltzen ez dituzun argazkiak hemen ezaba ditzakezu')} <a href="#admin/fotos">${t('Fotos','Argazkiak')}</a>.</p>`;
}

export function writingView(s,ctx){
  const {t,esc,I}=ctx;
  const {article:a,lang}=s;
  const copy=a[lang];
  const toolbar=[['bold',Bold,t('Negrita','Lodia')],['italic',Italic,t('Cursiva','Etzana')],['formatBlock',Heading2,t('Subtítulo','Azpititulua')],['insertUnorderedList',List,t('Lista','Zerrenda')]];
  return `<div class="deskLanguages">${[['es','Castellano'],['eu','Euskara']].map(([key,name])=>`<button type="button" aria-pressed="${key===lang}" data-op="lang" data-key="${key}">${name}${a[key].title?I(Check,16):''}</button>`).join('')}</div>
    <div class="writingBody" lang="${lang}">
      <label class="deskField">${t('Titular','Izenburua')}
        <input class="deskHeadline" name="title" maxlength="130" value="${esc(copy.title)}" placeholder="${t('Escribe el titular','Idatzi izenburua')}"></label>
      <label class="deskField">${t('Entradilla','Sarrera')}
        <textarea name="intro" rows="3" maxlength="360" placeholder="${t('Resumen para la portada','Azaleko laburpena')}">${esc(copy.intro)}</textarea></label>
      <div class="deskField"><span id="textCaption">${t('Contenido','Edukia')}</span>
        <div class="deskPaper">
          <div class="formatBar">${toolbar.map(([key,icon,label])=>`<button type="button" title="${label}" aria-label="${label}" data-format="${key}">${I(icon,18)}</button>`).join('')}</div>
          <div class="deskProse articleText" role="textbox" aria-multiline="true" aria-labelledby="textCaption" data-prose contenteditable="true" data-empty="${t('Escribe la noticia…','Idatzi albistea…')}"></div>
        </div></div>
      <details class="deskLink" ${copy.url?'open':''}><summary>${I(Link2,17)} ${t('Enlace externo','Kanpoko esteka')}</summary>
        <label class="deskField">URL<input type="text" inputmode="url" name="url" value="${esc(copy.url)}" maxlength="900" placeholder="https://"></label>
        <label class="deskField">${t('Texto del botón','Botoiaren testua')}<input name="action" value="${esc(copy.action)}" maxlength="55" placeholder="${t('Más información','Informazio gehiago')}"></label>
      </details>
    </div>`;
}
export function publishName(a,t){
  return a.start>madridTime()?t('Programar','Programatu'):t('Publicar','Argitaratu');
}
function previousCampus(p,{t,esc}){
  return `<div class="deskExplainer editionHint">
    ${t('La edición anterior se conserva. Escribe la nueva convocatoria en ambos idiomas, revisa la foto y fija las fechas de publicación y retirada.','Aurreko edizioa gordeta geratuko da. Idatzi deialdi berria bi hizkuntzetan, egiaztatu argazkia eta zehaztu noiz argitaratu eta kendu.')}
    <details><summary>${t('Consultar la edición anterior','Ikusi aurreko edizioa')}</summary>
      ${[p.eu,p.es].filter(c=>c.title).map(c=>`<h3>${esc(c.title)}</h3><p>${esc(c.intro)}</p><p>${esc(c.body)}</p>`).join('')}
    </details></div>`;
}
export function editorView(s,ctx){
  const {t,I,esc}=ctx;
  const {article:a,row}=s;
  const slots=[['0',t('Sin fijar','Finkatu gabe')],['1',t('1 · Principal','1 · Nagusia')],['2',t('2 · Segundo destacado','2 · Bigarren albistea')],['3',t('3 · Tercer destacado','3 · Hirugarren albistea')]];
  return `<div class="deskHead deskEditHead">
      <div><a class="deskName" href="#admin/noticias">${I(Newspaper,16)} ${t('Noticias y portada','Albisteak eta azala')}</a>
      <h1>${!row&&s.reference?t('Nueva edición del campus','Kanpusaren edizio berria'):row?t('Editar noticia','Editatu albistea'):a.game?t('Nueva crónica','Kronika berria'):t('Nueva noticia','Albiste berria')}</h1></div>
      <div class="deskEditActions">
        ${manualNewsId(a.id)?`<button type="button" class="outline" data-op="delete" ${row?'':'hidden'}>${I(Trash2,16)} ${t('Eliminar','Ezabatu')}</button>`:''}
        <a class="outline" href="#admin/noticias">${I(X,16)} ${t('Cerrar','Itxi')}</a>
      </div>
    </div>
    <div class="deskColumns">
      <div>
        ${row?.live?`<div class="deskExplainer">${I(FilePenLine,18)}${t('Guardar un borrador mantiene la versión publicada.','Zirriborroa gordetzean argitaratutako bertsioari eutsiko zaio.')}</div>`:''}
        ${s.reference?previousCampus(s.reference,ctx):''}
        ${attachFields(a,ctx)}
        <section class="deskCard deskWriting">${writingView(s,ctx)}</section>
      </div>
      <div class="deskAside">
        <section class="deskCard deskBox deskSettings">
          <h2>${t('Publicación','Argitalpena')}</h2>
          <label class="deskField">${t('Categoría','Kategoria')}${choose('category',a.category,Object.entries(categories).map(([v,n])=>[v,t(...n)]),ctx)}</label>
          <label class="deskField">${t('Equipo','Taldea')}${teamSelect(a.team,ctx)}</label>
          <label class="deskField">${t('Posición en portada','Azaleko kokapena')}${choose('slot',String(a.slot),slots,ctx)}</label>
          <details class="deskDates" ${a.start||a.end||a.category==='campus'?'open':''}>
            <summary>${I(Clock,17)} ${t('Fechas y horarios','Datak eta ordutegiak')}</summary>
            <label class="deskField">${t('Publicar desde','Noiz argitaratu')}<input name="start" type="datetime-local" value="${esc(a.start)}"></label>
            <label class="deskField">${t('Retirar el','Noiz kendu')}<input name="end" type="datetime-local" value="${esc(a.end)}"></label>
            <p class="deskHint">${t('Hora de Madrid. Si no indicas fechas, se publicará al momento y sin caducidad.','Madrilgo ordua. Datarik gabe berehala argitaratuko da, iraungitzerik gabe.')}</p>
          </details>
        </section>
        <section class="deskCard deskBox deskPhotos">${photoFields(a,ctx)}</section>
      </div>
    </div>
    <div class="deskSave">
      <span class="deskSaved" role="status"></span>
      <div><button class="outline" data-op="preview">${I(Eye,18)} ${t('Vista previa','Aurrebista')}</button>
      <button class="outline" data-op="draft">${I(Save,17)} <span class="desktopOnly">${t('Guardar borrador','Gorde zirriborroa')}</span><span class="mobileOnly">${t('Guardar','Gorde')}</span></button>
      <button class="btn" data-op="publish">${I(Send,17)} <span>${publishName(a,t)}</span></button></div>
    </div>`;
}
export function previewView(s,ctx,eu,cover){
  const {t,I}=ctx;
  const locale={...ctx,eu,t:(a,b)=>eu?b:a,
    shortDay:d=>formatDate(d,{weekday:'short',day:'numeric',month:'short'},eu),
    full:d=>formatDate(d,{weekday:'long',day:'numeric',month:'long'},eu)};
  const article=asStory(s.article,ctx.data,eu);
  const views=[['preview-article',t('Noticia','Albistea'),!cover],['preview-cover',t('Portada','Azala'),cover],
    ['preview-es','ES',!eu],['preview-eu','EU',eu]];
  return `<div class="previewBar">${views.map(([key,label,yes])=>`<button data-op="${key}" aria-pressed="${yes}">${label}</button>`).join('')}
    ${iconButton('cancel',X,t('Cerrar','Itxi'),ctx)}</div>
    ${!s.article[eu?'eu':'es'].title?`<p class="deskAlert">${t('Traducción pendiente. Se ve el texto disponible.','Itzulpena falta da. Eskuragarri dagoen testua ageri da.')}</p>`:''}
    <div class="previewPage">${cover?`<div class="clubFront">${homeHero([article],0,locale)}</div>`:storyPage(article,locale,true)}</div>`;
}
