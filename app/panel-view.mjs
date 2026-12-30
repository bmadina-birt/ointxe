import {agendaHealth} from './agenda-health.mjs';
import {ArrowLeft,ArrowUp,ArrowDown,ArrowUpRight,CalendarClock,Check,ChevronDown,ChevronRight,Clock3,
  Eye,FileText,History,Images,LayoutDashboard,Newspaper,PenLine,Plus,RotateCcw,Save,ShieldCheck,
  Trash2,Upload,UserRoundPlus,Users,LockKeyhole,ChartNoAxesColumn,Send,ClipboardList,X} from 'lucide';
import {fields} from './club-fields.mjs';
import {seed} from './club-seed.mjs';
import {clubPage} from './club-pages.mjs';
import {media,thumbnail} from './club-archive.mjs';
import {clubPages,official} from './home.mjs';
import {showDate,madridTime} from './news.mjs';
import {formatDate,localize} from './language.mjs';

export const roles={
  communication:['Comunicación','Komunikazioa'],
  office:['Administración','Administrazioa'],
  coach:['Cuerpo técnico','Talde teknikoa'],
  direction:['Dirección','Zuzendaritza'],
  sport:['Deporte','Kirola'],
  none:['Sin acceso','Sarbiderik gabe']
};
const duties={
  communication:['Noticias, portada, carteles, club, escuela, fotos, patrocinadores y campus.','Albisteak, hasiera, kartelak, kluba, eskola, argazkiak, babesleak eta kanpusa.'],
  office:['Documentos, tienda, abonos y campus.','Dokumentuak, denda, abonuak eta kanpusa.'],
  coach:['Carteles y estadísticas individuales de los equipos asignados. Solo lectura.','Kartelak eta esleitutako taldeetako banakako estatistikak. Irakurtzeko soilik.'],
  direction:['Todas las páginas, noticias, carteles y gestión de permisos. Las actas completas requieren un permiso deportivo aparte.',
    'Orrialde guztiak, albisteak, kartelak eta baimenen kudeaketa. Akta osoetarako kirol arloko baimena behar da.']
};
const resourceLabels={club:['Historia y proyecto','Historia eta proiektua'],archive:['Fotos por categoría','Argazkiak mailaka'],
  partners:['Entidades y logotipos','Erakundeak eta logotipoak'],docs:['PDF y normativa','PDFak eta araudia'],
  school:['Valores y preinscripción','Balioak eta aurreinskripzioa'],campus:['Programa e inscripción','Egitaraua eta izen-ematea'],
  members:['Cuotas y solicitudes','Kuotak eta eskaerak'],shop:['Catálogo y precios','Katalogoa eta prezioak']};
const title=(ctx,k)=>ctx.t(...seed[k].title);
const icons={partners:Users,docs:FileText,archive:Images};
const back=({t,I},home=false)=>`<a class="back panelBack" href="${home?'#acceso':'#admin'}">${I(ArrowLeft,17)}${home?t('Mi cuenta','Nire kontua'):t('Administración','Administrazioa')}</a>`;
const date=stamp=>showDate(madridTime(new Date(stamp)));
const pick=(s,v)=>v[s.lang]||v[1-s.lang]||'';
const langSwitch=(s,{I,t})=>`<div class="cpSwitch" role="group" aria-label="${t('Idioma del contenido','Edukiaren hizkuntza')}">${['Castellano','Euskara'].map((l,i)=>`<button data-cmd="language" data-key="${i}" aria-pressed="${s.lang===i}">${l}</button>`).join('')}</div>`;
export const accessRoles=Object.keys(duties);
function monitor(model,{I,t}){
  const {status:s,last,backup,storage}=model||{};
  const stamp=d=>d?date(d):t('Pendiente','Zain');
  const sources=[['gisaski','Gisaski'],['basketbasko','Basketbasko'],['feb','FEB']];
  const failed=sources.some(([key])=>last?.sources?.[key]?.unavailable);
  const pending=last?.phase==='start'&&Date.now()-new Date(last.started)>20*60*1000;
  const message=!last?t('Pendiente','Zain'):last.phase==='start'&&!pending?t('En curso','Abian'):
    last.phase==='error'||pending?t('Interrumpida','Eten egin da'):failed?t('Acceso parcial','Sarbide partziala'):
    t('Completada','Bukatuta');
  return `<div class="cpBox cpMonitor"><h3>${I(ChartNoAxesColumn)} ${t('Datos deportivos','Kirol datuak')}</h3>
    ${!model?`<p>${t('No se pudo consultar el estado.','Ezin izan da egoera kontsultatu.')}</p>`:`
    ${s?.played?`<div class="cpLine">${t('Fichas disponibles','Fitzak eskuragarri')} <strong>${s.reports} / ${s.played}</strong></div>
      <progress value="${s.reports}" max="${s.played}" aria-label="${t('Fichas disponibles','Fitzak eskuragarri')}"></progress>
      ${s.played>s.reports?`<p>${t('Sin ficha','Fitxarik gabe')} · ${s.played-s.reports}<br>${t('De ellas, en papel','Horietatik, paperean')} · ${s.paper}</p>`:''}`:''}
    <dl><dt>${t('Agenda','Agenda')}</dt><dd>${stamp(s?.calendar)}</dd>
    <dt>${t('Revisión de actas','Akten berrikuspena')}</dt><dd>${stamp(last?.finished||last?.started||s?.checked)}</dd>
    <dt>${t('Copia de seguridad','Segurtasun kopia')}${storage==='r2'?' · R2':''}</dt>
    <dd>${storage==='r2'?stamp(backup):t('Sin conexión a R2','R2rekiko konexiorik gabe')}</dd></dl>
    ${last?`<details><summary>${message} ${I(ChevronDown,16)}</summary>
       ${last.sources?`<p>${t('Consultas sin respuesta en la última revisión','Azken berrikuspenean erantzunik gabe geratutako kontsultak')}</p>
        ${sources.map(([key,label])=>`<div class="cpLine">${label}<b>${last.sources[key].unavailable}</b></div>`).join('')}
        <p>${t('Recuperadas al reintentar','Berriro saiatuta berreskuratuak')} · ${sources.reduce((n,[k])=>n+last.sources[k].recovered,0)}</p>`:''}
       <a href="https://github.com/bmadina-birt/ointxe/actions/workflows/agenda.yml" target="_blank" rel="noopener noreferrer">${t('Ver ejecuciones','Ikusi exekuzioak')} ${I(ArrowUpRight,14)}</a>
    </details>`:''}`}</div>`;
}
export function dashboard(s,ctx){
  const {t,I,esc,session:p}=ctx;
  const keys=Object.keys(clubPages).filter(id=>p.sections.includes(id));
  const recent=s.rows.slice().sort((a,b)=>b.saved.localeCompare(a.saved)).slice(0,4);
  const links=[
    p.publisher&&['#admin/noticias',Newspaper,t('Noticias y portada','Albisteak eta hasiera')],
    p.editor&&['#estadisticas/actas',ClipboardList,t('Jugadores y actas','Jokalariak eta aktak')],
    p.posters&&['#carteles',Images,t('Crear cartel','Sortu kartela')],
    p.manage&&p.editor&&['#admin/archivo',ClipboardList,t('Archivo de actas','Akten artxiboa')],
    p.manage&&['#admin/permisos',ShieldCheck,t('Personas y permisos','Pertsonak eta baimenak')]
  ].filter(Boolean);
  return `${back(ctx,true)}
  <div class="cpHero">
    <img src="/img/headers/equipos.webp" alt="">
    <div><span class="leadKicker"><i></i> ${t(...roles[p.role])} · ${esc(ctx.data.season)}</span>
    <h1>${t('Administración del club','Klubaren administrazioa')}</h1></div>
    ${p.publisher?`<a class="cpPrimary" href="#admin/nueva">${I(Plus)} ${t('Nueva noticia','Albiste berria')}</a>`:''}
  </div>
  <div class="cpLaunch">${links.map(([href,icon,name])=>`<a href="${href}">${I(icon,21)}<span>${name}</span>${I(ChevronRight,17)}</a>`).join('')}</div>
  ${p.manage?agendaHealth(ctx,s.operations):''}
  ${p.teams.length?`<h2>${t('Estadísticas de mis equipos','Nire taldeen estatistikak')}</h2>
    <div class="cpLaunch">${ctx.ids.filter(k=>p.teams.includes(k)).map(k=>`<a href="#admin/equipo/${esc(k)}">${I(ChartNoAxesColumn)}<span>${esc(ctx.label(k))}</span>${I(ChevronRight)}</a>`).join('')}</div>`:''}
  ${keys.length?`<div class="cpOverview"><section><div class="cpLine"><h2>${t('Páginas del club','Klubaren orrialdeak')}</h2><span class="cpCounter">${keys.length}</span></div>
    <div class="cpPages">${keys.map(key=>{
      const row=s.rows.find(r=>r.section===key);
      const state=row?.scheduled?t('Programada','Programatuta'):row&&row.action!=='publish'?t('Borrador','Zirriborroa'):t('Publicada','Argitaratuta');
      return `<a href="#admin/pagina/${key}">
        <img src="${media(ctx.data.news?.pages?.[key]?.cover||seed[key].cover)}" alt="">
        <div><h3>${title(ctx,key)}</h3><span>${t(...resourceLabels[key])}</span>
          <small class="cpPill ${row?.scheduled?'queued':row&&row.action!=='publish'?'pending':''}">${state}</small>
        </div>${I(ChevronRight,17)}</a>`;
    }).join('')}</div></section>
    <aside><h2>${t('Actividad','Jarduera')}</h2>
    ${p.manage?monitor(s.operations,ctx):''}
    <div class="cpBox"><h3>${I(CalendarClock)} ${t('Programaciones','Programazioak')}</h3>
      ${s.rows.filter(r=>r.scheduled).map(r=>`<a class="cpActivity" href="#admin/pagina/${r.section}">${title(ctx,r.section)}<small>${showDate(r.scheduled)}</small></a>`).join('')||
        `<p>${t('No hay cambios programados.','Ez dago programatutako aldaketarik.')}</p>`}
    </div>
    <div class="cpBox"><h3>${I(Clock3)} ${t('Últimos cambios','Azken aldaketak')}</h3>
      ${recent.map(r=>`<a class="cpActivity" href="#admin/pagina/${r.section}">${title(ctx,r.section)} <small>${date(r.saved)} · v${r.revision}</small></a>`).join('')||
        `<p>${t('Aquí verás las páginas que edite tu equipo.','Zure taldeak editatutako orrialdeak hemen agertuko dira.')}</p>`}
    </div></aside></div>`:''}`;
}

function control(ctx,s,k,f,value,path){
  const {esc,t,I}=ctx;
  const label=t(...f.label);
  const v=f.both?value[s.lang]:value??'';
  const attr=`data-path="${path}" ${f.both?`lang="${s.lang?'eu':'es'}"`:''}`;
  const line=`<span>${label}${f.both?`<small>${s.lang?'EU':'ES'}</small>`:''}${f.optional?`<em>${t('Opcional','Aukerakoa')}</em>`:''}</span>`;
  if(f.kind==='checkbox')return `<label class="cpCheck"><input type="checkbox" ${attr} ${v?'checked':''}>${label}</label>`;
  if(f.options)return `<label class="cpField">${line}<select ${attr}>${Object.entries(f.options).map(([id,name])=>
    `<option value="${id}" ${v===id?'selected':''}>${t(...name)}</option>`).join('')}</select></label>`;
  if(f.kind==='image'||f.kind==='pdf'){
    const pdf=f.kind==='pdf';
    return `<div class="cpField cpFull">${line}<div class="cpAsset">
      ${v?pdf?`<a class="textlink" href="${media(v)}" target="_blank" rel="noopener noreferrer">${I(FileText)} ${t('Abrir PDF','Ireki PDFa')}</a>`:
        `<img src="${media(thumbnail(v))}" alt="${label}" loading="lazy">`:''}
      <label class="outline">${I(Upload,16)}${v?t('Sustituir','Ordeztu'):t('Subir archivo','Igo fitxategia')}
        <input type="file" data-upload="${path}" accept="${pdf?'application/pdf':'image/jpeg,image/png,image/webp'}" aria-label="${label}"></label>
      ${v&&f.optional?`<button class="cpIcon" data-cmd="clear" data-key="${path}" aria-label="${t('Quitar','Kendu')}">${I(X,18)}</button>`:''}
      <small>${pdf?'PDF · 8 MB':'JPG, PNG, WebP · 20 MB'}</small></div></div>`;
  }
  const big=f.size>=300&&f.kind==='text';
  const type=['price','count'].includes(f.kind)?'text':f.kind;
  return `<label class="cpField ${big||f.kind==='url'?'cpFull':''}">${line}
    ${big?`<textarea ${attr} rows="${k==='extra'?4:3}" maxlength="${f.size}">${esc(v)}</textarea>`:
    `<input type="${type}" ${attr} maxlength="${f.size}" value="${esc(v)}" ${f.kind==='price'?'inputmode="decimal"':f.kind==='count'?'inputmode="numeric"':''}>`}
    ${k==='extra'?`<small>${t('Admite párrafos, ## subtítulos, **negrita** y listas con -','Paragrafoak, ## azpitituluak, **letra lodia** eta - zerrendak')}</small>`:''}
    </label>`;
}

export function collection(ctx,s,key){
  const {t,esc,I}=ctx;
  const list=s.page[key],def=fields[s.key][key],options=def.fields.group?.options;
  return `<div class="cpLine"><h3>${I(icons[key]||LayoutDashboard,19)}${t(...def.label)} <b class="cpCounter">${list.length}</b></h3>
    <button class="outline" data-cmd="add" data-key="${key}" ${list.length>=def.max?'disabled':''}>${I(Plus,16)}${t('Añadir','Gehitu')}</button></div>
    ${key==='partners'?`<p>${t('Los principales aparecen en portada y en los carteles. Se respeta el orden dentro de cada grupo.','Nagusiak hasieran eta karteletan agertuko dira. Multzo bakoitzeko hurrenkera mantenduko da.')}</p>`:''}
    ${list.map((item,i)=>{
      const tag=key+'.'+i;
      const name=item.name||item.year||pick(s,item.title||item.body||[])||t('Nuevo elemento','Elementu berria');
      const detail=[options?t(...options[item.group]):'',item.url&&!item.active?t('Oculto','Ezkutatuta'):'',
        item.price?item.price+' €':'',item.availability?t(...def.fields.availability.options[item.availability]):'',
        item.file?'PDF':''].filter(Boolean).join(' · ');
      const icon=(cmd,svg,label,disabled=false)=>`<button type="button" class="cpIcon" data-cmd="${cmd}" data-key="${tag}" title="${label}" aria-label="${label}" ${disabled?'disabled':''}>${I(svg,17)}</button>`;
      return `<details data-row="${tag}" ${s.expanded.has(tag)?'open':''}>
        <summary>${item.image?`<img src="${media(thumbnail(item.image))}" loading="lazy" alt="">`:`<b class="cpNumber">${i+1}</b>`}
          <span>${esc(name)}<small>${esc(detail)}</small></span>${I(ChevronDown,17)}</summary>
        <div class="cpControls">${Object.entries(def.fields).map(([k,f])=>control(ctx,s,k,f,item[k],tag+'.'+k)).join('')}</div>
        <div class="cpActions">${icon('up',ArrowUp,t('Subir','Igo'),!i)}${icon('down',ArrowDown,t('Bajar','Jaitsi'),i===list.length-1)}
          <button data-cmd="remove" data-key="${tag}" class="cpDanger">${I(Trash2,16)}${t('Quitar','Kendu')}</button></div>
        </details>`;
    }).join('')}`;
}
export const core=['title','sub','intro','cover','extra','link','action'];
export function schedule(s){
  const now=madridTime();
  return s.versions.find(v=>v.action==='publish'&&!v.cancelled&&v.starts>now);
}
function historyPane(ctx,s){
  const {t,I,esc}=ctx;
  const live=s.versions.find(v=>v.action==='publish'&&!v.cancelled&&v.starts<=madridTime());
  return `<h3>${I(History)}${t('Historial de versiones','Bertsioen historia')}</h3>
    <p>${t('Recuperar copia el contenido al editor. La página pública solo cambia cuando confirmes la publicación.',
      'Berreskuratzean edukia editorera kopiatzen da. Orrialde publikoa argitaratzea baieztatzean soilik aldatzen da.')}</p>
    ${[...s.versions,{revision:0}].map(v=>{
      const label=v.cancelled?t('Programación anulada','Programazioa bertan behera'):v===schedule(s)?t('Programada','Programatuta'):
        (v.revision===(live?.revision||0))?t('Visible ahora','Une honetan ikusgai'):!v.revision?t('Contenido inicial','Hasierako edukia'):
        v.action==='publish'?t('Publicada','Argitaratuta'):t('Borrador','Zirriborroa');
      return `<div class="cpVersion"><div><strong>v${v.revision} · ${label}</strong>
        <small>${v.revision?date(v.saved)+' · '+esc(v.author):'Ointxe'}</small></div>
        <button data-cmd="restore" data-key="${v.revision}" class="outline">${I(RotateCcw,15)}${t('Recuperar','Berreskuratu')}</button></div>`;
    }).join('')}`;
}
export function editPage(s,ctx){
  const {t,I,esc}=ctx;
  const page=s.page,defs=Object.entries(fields[s.key]);
  const lists=defs.filter(([,f])=>f.fields);
  const basic=defs.filter(([k,f])=>!core.includes(k)&&!f.fields);
  const tabs=[['main',t('Presentación','Aurkezpena')],...(basic.length?[['info',t('Información','Informazioa')]]:[]),
    ...lists.map(([k,f])=>[k,t(...f.label)]),['history',t('Historial','Historia')]];
  const tab=s.tab;
  const scheduled=schedule(s);
  const launch=!!s.starts&&s.starts>madridTime();
  return `${back(ctx)}
    <div class="cpTitle"><h1>${title(ctx,s.key)}</h1>
      <a target="_blank" rel="noopener" class="textlink" href="${official(s.key)}">${t('Ver página pública','Ikusi orrialde publikoa')} ${I(ArrowUpRight,16)}</a></div>
    ${scheduled?`<div class="cpPlan">${I(CalendarClock)} <strong>${t('Publicación programada','Argitalpena programatuta')} · ${showDate(scheduled.starts)}</strong>
      <button data-cmd="cancel" class="textlink">${t('Anular programación','Utzi bertan behera')}</button></div>`:''}
    <div class="cpEdit">
      <aside class="cpRail"><div class="cpTabs">${tabs.map(([k,name])=>`<button data-cmd="tab" data-key="${k}" aria-pressed="${tab===k}">
        ${I(k==='history'?History:k==='main'?PenLine:k==='info'?FileText:icons[k]||LayoutDashboard,17)}
        ${name}${Array.isArray(page[k])?`<small>${page[k].length}</small>`:''}</button>`).join('')}</div>
        <label class="cpField cpTabSelect"><span>${t('Apartado','Atala')}</span>
          <select data-tab>${tabs.map(([k,name])=>`<option value="${k}"${tab===k?' selected':''}>${name}${Array.isArray(page[k])?' ('+page[k].length+')':''}</option>`).join('')}</select>
        </label>
        <div class="cpAdvice">${I(ShieldCheck,18)}<p>${t('Los borradores son privados. Utiliza fotos y documentos autorizados por el club.',
          'Zirriborroak pribatuak dira. Erabili klubak baimendutako argazkiak eta dokumentuak.')}</p></div></aside>
      <section>
        <div class="cpLanguage">${langSwitch(s,ctx)}<button class="outline" data-cmd="preview">${I(Eye,17)} ${t('Vista previa','Aurrebista')}</button></div>
        <div class="cpBox">${tab==='history'?historyPane(ctx,s):fields[s.key][tab]?.fields?collection(ctx,s,tab):
          `<h3>${tabs.find(([id])=>id===tab)[1]}</h3>
          <div class="cpControls">${(tab==='main'?core.map(k=>[k,fields[s.key][k]]):basic).map(([k,f])=>control(ctx,s,k,f,page[k],k)).join('')}</div>`}</div>
        <div class="cpBox cpWhen"><h3>${I(CalendarClock)} ${t('Publicación','Argitalpena')}</h3>
          <label class="cpField"><span>${t('Fecha y hora de Madrid','Madrilgo eguna eta ordua')}</span><input type="datetime-local" data-schedule value="${esc(s.starts)}"></label>
          <p>${t('Déjalo vacío para publicar al confirmar. Mientras tanto se mantiene la versión actual.','Utzi hutsik baieztatzean argitaratzeko. Bitartean oraingo bertsioa mantenduko da.')}</p>
        </div>
      </section>
    </div>
    <div class="cpSave"><span data-state>${stateText(s,t)}</span>
      <button class="outline" data-cmd="draft">${I(Save,17)}${t('Guardar borrador','Gorde zirriborroa')}</button>
      <button class="btn" data-cmd="publish">${I(Send,17)}<span>${launch?t('Programar','Programatu'):t('Publicar','Argitaratu')}</span></button>
    </div>`;
}
export const stateText=(s,t)=>s.dirty?t('Cambios sin guardar','Gorde gabeko aldaketak'):
  (s.revision?'v'+s.revision+' · '+t('Guardado','Gordeta'):t('Versión inicial','Hasierako bertsioa'));
export function preview(s,ctx){
  const eu=s.lang===1;
  const tools={...ctx,t:(a,b)=>eu?b:a,eu,tr:value=>localize(value,eu),
    shortDay:day=>formatDate(day,{weekday:'short',day:'numeric',month:'short'},eu),
    data:{...ctx.data,news:{pages:{...ctx.data.news?.pages,[s.key]:s.page}}}};
  const {t,I}=ctx;
  return `<div class="cpPreview"><strong>${I(Eye,18)} ${t('Vista previa privada','Aurrebista pribatua')}</strong>
    ${langSwitch(s,ctx)}<button class="btn" data-cmd="edit">${I(PenLine,17)}${t('Volver a editar','Jarraitu editatzen')}</button></div>
    <div lang="${eu?'eu':'es'}" data-preview>${clubPage(s.key,tools)}</div>`;
}

export function permissionView(s,ctx){
  const {t,I,esc,ids,eligible,label}=ctx;
  const g=s.grant;
  const people=s.rows.filter(r=>r.role!=='none');
  return `${back(ctx)}
    <div class="cpTitle"><h1>${t('Personas y permisos','Pertsonak eta baimenak')}</h1></div>
    <div class="cpOverview cpPeople"><section class="cpBox"><div class="cpLine">
      <h3>${I(Users,19)} ${t('Accesos del panel','Paneleko sarbideak')} <b class="cpCounter">${people.length}</b></h3>
      <button class="outline" data-cmd="newPerson">${I(UserRoundPlus,16)}${t('Añadir','Gehitu')}</button></div>
      <p>${t('Las cuentas de instalación se protegen por separado. Aquí se gestionan los permisos concedidos desde la web.',
        'Hasierako kontuak bereizita babesten dira. Webgunetik emandako baimenak hemen kudeatzen dira.')}</p>
      ${people.map(row=>`<div class="cpVersion"><div><strong>${esc(row.account)}</strong>
        <small>${t(...roles[row.role])} ${row.teams.map(id=>' · '+esc(ctx.data.teams[id]?label(id):id)).join('')}</small></div>
        ${row.self?t('Tu cuenta','Zure kontua'):`<button class="outline" data-cmd="person" data-key="${s.rows.indexOf(row)}">${I(PenLine,16)} ${t('Editar','Editatu')}</button>`}</div>`).join('')}
      <h3 class="cpRoleTitle">${t('Qué puede hacer cada perfil','Profil bakoitzaren zereginak')}</h3>
      ${accessRoles.map(id=>`<div class="cpRole"><b>${t(...roles[id])}</b><p>${t(...duties[id])}</p></div>`).join('')}
    </section>
    <div class="cpBox" data-grant><h3>${I(ShieldCheck)}${g.revision?t('Cambiar acceso','Aldatu sarbidea'):t('Nuevo acceso','Sarbide berria')}</h3>
      <label class="cpField"><span>${t('Correo electrónico','Helbide elektronikoa')}</span>
      <input type="email" name="account" value="${esc(g.account)}" maxlength="254" ${g.revision?'readonly':''} autocomplete="off"></label>
      <label class="cpField"><span>${t('Perfil','Profila')}</span><select name="role" required>
        <option value="" disabled ${g.role?'':'selected'}>${t('Elige un perfil','Aukeratu profila')}</option>${accessRoles.map(id=>
        `<option value="${id}" ${id===g.role?'selected':''}>${t(...roles[id])}</option>`).join('')}</select></label>
      ${g.role==='coach'?`<fieldset><legend>${t('Equipos con actas','Aktak dituzten taldeak')}</legend>
        ${ids.filter(id=>eligible.has(id)).map(id=>`<label class="cpCheck"><input type="checkbox" name="team" value="${esc(id)}" ${g.teams.includes(id)?'checked':''}>${esc(label(id))}</label>`).join('')}</fieldset>`:''}
      ${g.role?`<p>${t(...duties[g.role])}</p>`:''}
      <p>${t('La persona solicitará el código desde Acceso del club. Los cambios cierran sus sesiones.','Pertsonak kodea eskatuko du Klubeko sarbidean. Aldaketek haren saioak itxiko dituzte.')}</p>
      <div class="cpActions">
        <button class="btn" data-cmd="grant">${I(Check,16)} ${t('Guardar acceso','Gorde sarbidea')}</button>
        ${g.revision?`<button class="cpDanger" data-cmd="revoke">${I(Trash2,16)}${t('Retirar','Kendu')}</button>`:''}</div>
    </div></div>`;
}
export function teamView(s,ctx){
  const {t,I,esc,label}=ctx;
  const {games,players}=s.stats;
  const headers=[t('Nombre','Izena'),t('Partidos','Partidak'),t('Puntos','Puntuak'),t('Media','Batez beste'),t('Máximo','Gehienez'),t('Faltas','Faltak'),t('Titular','Hasierako bostekoan')];
  return `${back(ctx)}<div class="cpTitle"><h1>${esc(label(s.key))}</h1></div>
    <div class="cpBox"><h3>${I(LockKeyhole,18)} ${games} ${t('actas · Solo lectura','akta · Irakurtzeko soilik')}</h3>
    <div class="cpTable"><table><thead><tr>${headers.map(h=>`<th>${h}</th>`).join('')}</tr></thead>
      <tbody>${players.map(p=>`<tr>${[p.name,p.pj,p.points,p.avg.toFixed(1).replace('.',','),p.max,p.fouls,p.started].map(v=>`<td>${esc(v??'–')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
    <p>${t('Solo se incluyen actas disponibles. Un guion indica que el dato está incompleto.','Eskuratutako aktak soilik sartu dira. Marratxoak adierazten du datua osatu gabe dagoela.')}</p></div>`;
}
