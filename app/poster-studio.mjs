import {Images,CalendarDays,ClipboardList,Copy,Download,FileArchive,ChevronLeft,ChevronRight,ArrowLeft,ImagePlus} from 'lucide';
import {strToU8,zipSync} from 'fflate';
import {monday} from './domain.mjs';
import {weekRange,updatedAt} from './language.mjs';
import {posterGames,posterWeeks,defaultWeek,posterPlan} from './posters.mjs';
import {drawPoster} from './poster-art.mjs';

const cache=new Map();
function readImage(src) {
  if(!cache.has(src)) {
    const img=new Image();
    img.src=src;
    cache.set(src,img.decode().then(()=>img).catch(e=>{cache.delete(src);throw e;}));
  }
  return cache.get(src);
}
async function loadAssets(plan,custom) {
  const assets={};
  if(plan.photo==='custom')assets.photo=custom;
  await Promise.all([
    ...['800 80px Barlow','550 26px Inter','800 32px Inter'].map(font=>document.fonts.load(font)),
    ...Object.entries(plan.assets).map(async ([key,path])=>{assets[key]=await readImage(path);})
  ]);
  return assets;
}
const encode=canvas=>new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('PNG')),'image/png'));
function download(blob,name) {
  const a=document.createElement('a');
  a.href=URL.createObjectURL(blob);
  a.download=name;
  document.body.append(a);
  a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}
export async function posterArchive(plan,assets,canvas) {
  const files={};
  for(let i=0;i<plan.pages.length;i++) {
    drawPoster(canvas.getContext('2d'),plan,assets,i);
    const png=await encode(canvas);
    files[plan.png(i)]=new Uint8Array(await png.arrayBuffer());
  }
  files[plan.file+'.txt']=strToU8(plan.caption);
  return new Blob([zipSync(files,{level:0})],{type:'application/zip'});
}

export function startPosters({data,route,ids,now}) {
  const [,source,which,team,place]=route;
  const game=source==='partido'?data.games.find(g=>g.id===which):null;
  const options={
    week:game?monday(game.day):which,
    team:ids.includes(team)?team:'',place:['home','away'].includes(place)?place:'',
    match:game?.id||'',results:game?!!game.score:source==='resultados',
    eu:true,photo:'auto',format:'post',sponsors:true
  };
  const weeks=posterWeeks(data.games,options);
  if(!weeks.includes(options.week))options.week=defaultWeek(weeks,options.results,now);
  const back=source==='agenda'&&/^\d{4}-\d{2}-\d{2}$/.test(which)?['#agenda',which,options.team,options.place].join('/').replace(/\/+$/,''):'#agenda';
  return {options,page:0,selectedWeeks:{},back:game?'#partido/'+game.id:options.results?'#resultados':back,
    custom:null,missing:source==='partido'&&!game};
}

export function mountPosters(root,state,{data,ids,t,eu,I,label,esc,notify,now}) {
  const o=state.options;
  const find=q=>root.querySelector(q);
  const item=(value,name,selected)=>`<option value="${esc(value)}" ${value===selected?'selected':''}>${esc(name)}</option>`;
  const field=(key,name,list)=>`<label class="posterField">${name}<select data-option="${key}">${list.map(([val,txt])=>item(val,txt,o[key])).join('')}</select></label>`;
  const segments=(key,name,list)=>`<div role="group" class="posterTabs" aria-label="${name}">${list.map(([val,txt])=>
    `<button type="button" data-option="${key}" value="${val}" aria-pressed="${val===o[key]}">${txt}</button>`).join('')}</div>`;
  const act=(key,icon,txt,cls='outline',disabled=false)=>`<button class="${cls}" data-poster="${key}" ${disabled?'disabled':''}>${I(icon,17)}${txt}</button>`;
  const downloadError=t('No se pudo guardar la imagen. Vuelve a intentarlo.','Ezin izan da irudia gorde. Saiatu berriro.');
  const heading=t('Carteles de jornada','Jardunaldiko kartelak');
  function render(focus) {
    const weeks=posterWeeks(data.games,o);
    const weekList=weeks.map(d=>[d,weekRange(d,eu)+' · '+d.slice(0,4)]);
    const matches=posterGames(data.games,{...o,match:''});
    const plan=state.missing||!o.week?null:posterPlan(data,o);
    const count=plan?.pages.length||0;
    state.page=Math.max(0,Math.min(state.page,count-1));
    const i=state.page;
    const labelPage=t(`Imagen ${i+1} de ${count}`,`${count} iruditik ${i+1}.a`);
    const arrow=(direction,icon,label,disabled)=>`<button class="square" data-poster="${direction}" ${disabled?'disabled':''} aria-label="${label}">${I(icon)}</button>`;
    const controls=`<div class="posterEditor">
      ${segments('results',t('Contenido','Edukia'),[[false,I(CalendarDays,17)+t('Agenda','Agenda')],[true,I(ClipboardList,17)+t('Resultados','Emaitzak')]])}
      ${field('week',t('Semana','Astea'),weekList.length?weekList:[['',t('Sin partidos','Partidarik ez')]])}
      ${segments('place',t('Localía','Non'),[['',t('Todos','Guztiak')],['home',t('En casa','Etxean')],['away',t('Fuera','Kanpoan')]])}
      ${field('team',t('Equipo','Taldea'),[['',t('Todos los equipos','Talde guztiak')],...ids.map(id=>[id,label(id)])])}
      ${field('match',t('Partido','Partida'),[['',t('Todos los de la semana','Asteko partida guztiak')],...matches.map(g=>[g.id,`${g.day.slice(-2)}/${g.day.slice(5,7)} ${g.hour||''} · ${g.home} – ${g.away}`])])}
      <div class="posterDesign">
        <div><strong>${t('Idioma del cartel','Kartelaren hizkuntza')}</strong>
        ${segments('eu',t('Idioma del cartel','Kartelaren hizkuntza'),[[true,'Euskara'],[false,'Castellano']])}</div>
        <div><strong>${t('Formato','Formatua')}</strong>
        ${segments('format',t('Formato','Formatua'),[['post',t('Publicación','Argitalpena')+' 4:5'],['story',t('Historia','Istorioa')+' 9:16']])}</div>
      </div>
      <div class="posterPhotos">
        ${field('photo',t('Fotografía','Argazkia'),[['auto',t('Automática','Automatikoa')],['team',t('Equipo','Taldea')],['timeout',t('Tiempo muerto','Hutsartea')],['shot','Smartlog LF2'],['none',t('Sin foto','Argazkirik gabe')],...(state.custom?[['custom',t('Mi foto','Nire argazkia')]]:[])])}
        ${act('choose',ImagePlus,t('Usar mi foto','Nire argazkia'))}
        <input type="file" accept="image/jpeg,image/png,image/webp" hidden id="posterFile">
      </div>
      <label class="posterCheck"><input data-option="sponsors" type="checkbox" ${o.sponsors?'checked':''}> ${t('Mostrar patrocinadores','Babesleak erakutsi')}</label>
      <small>${t('Las fotos que elijas se quedan en este dispositivo.','Aukeratutako argazkiak gailu honetan geratuko dira.')}</small>
      ${act('preview',Images,t('Ver cartel','Ikusi kartela'),'btn posterJump')}
    </div>`;
    const pager=count>1?`<div class="posterPager">
      ${arrow('prev',ChevronLeft,t('Imagen anterior','Aurreko irudia'),i===0)}<b aria-live="polite">${labelPage}</b>
      ${arrow('next',ChevronRight,t('Imagen siguiente','Hurrengo irudia'),i===count-1)}</div>`:'';
    const preview=plan?`<div class="posterFrame ${o.format}">
      <canvas width="${plan.width}" height="${plan.height}" aria-label="${esc(plan.texts[i])}" role="img"></canvas>
      <div role="status">${t('Preparando cartel…','Kartela prestatzen…')}</div></div>
      <div class="posterMeta">${pager}<small>${plan.rows.length} ${t(plan.rows.length===1?'partido':'partidos','partida')} · ${plan.width} × ${plan.height} px</small></div>
      <div class="actions posterSave">
        ${act('save',Download,t('Descargar PNG','Deskargatu PNGa'),'btn',true)}
        ${count>1?act('zip',FileArchive,t('Todo en ZIP','Guztia ZIPean'),'outline',true):''}
        ${act('copy',Copy,t('Copiar texto','Kopiatu testua'))}
      </div>
      <details class="posterCopy"><summary>${t('Texto para WhatsApp y redes','WhatsApperako eta sareetarako testua')}</summary><p lang="${o.eu?'eu':'es'}">${esc(plan.caption)}</p></details>`:
      `<div class="empty">${I(Images,34)}${t('No hay partidos con esta selección.','Ez dago partidarik hautapen honekin.')}${act('reset',CalendarDays,t('Ver jornada','Ikusi jardunaldia'))}</div>`;
    root.innerHTML=`<div class="posterHeader">
      <a href="${esc(state.back)}" class="back">${I(ArrowLeft,18)}${t('Volver','Itzuli')}</a>
      <h1>${heading}</h1>
      ${act('edit',Images,t('Editar','Editatu'),'outline posterJump')}
      <span>${t('Datos actualizados','Datuak eguneratuta')} · ${updatedAt(data.updated,eu)}</span></div>
      <div class="posterGrid">${controls}<section class="posterPreview" aria-label="${t('Vista previa','Aurrebista')}">${preview}</section></div>`;
    if(focus)find(focus)?.focus({preventScroll:true});
    const canvas=find('canvas');
    const status=find('.posterFrame [role=status]');
    let assets;
    const saveButtons=disabled=>root.querySelectorAll('.posterSave button:not([data-poster=copy])').forEach(b=>b.disabled=disabled);
    if(canvas)loadAssets(plan,state.custom).then(a=>{
      if(!canvas.isConnected)return;
      drawPoster(canvas.getContext('2d'),plan,a,i);
      assets=a;status.remove();saveButtons(false);
    }).catch(()=>{
      if(!canvas.isConnected)return;
      status.innerHTML=`${t('No se pudo cargar el cartel.','Ezin izan da kartela kargatu.')}${act('retry',Images,t('Reintentar','Saiatu berriro'))}`;
    });
    function update(key,value) {
      if(o[key]===value)return;
      if(key==='results'){
        state.selectedWeeks[o.results]=o.week;
        o.week=state.selectedWeeks[value]||o.week;
      }
      o[key]=value;
      if(['team','week','place','results'].includes(key)){
        state.missing=false;
        o.match='';
        const weeks=posterWeeks(data.games,o);
        if(!weeks.includes(o.week))o.week=defaultWeek(weeks,o.results,now);
      }
      if(['team','week','place','results','match'].includes(key))state.page=0;
      render(`[data-option="${key}"]`+(['results','eu','format','place'].includes(key)?`[value="${value}"]`:''));
    }
    root.onchange=async e=>{
      const el=e.target;
      if(el.id==='posterFile'){
        const file=el.files?.[0];
        if(!file)return;
        try{
          if(!['image/png','image/jpeg','image/webp'].includes(file.type))throw Error();
          const image=await createImageBitmap(file);
          if(!el.isConnected){image.close();return;}
          state.custom?.close();
          state.custom=image;
          o.photo='custom';
          render('[data-poster=choose]');
        }catch{notify(t('Elige una imagen JPG, PNG o WebP.','Aukeratu JPG, PNG edo WebP irudi bat.'));}
        return;
      }
      if(el.dataset.option)update(el.dataset.option,el.type==='checkbox'?el.checked:el.value);
    };
    root.onclick=async e=>{
      const button=e.target.closest('button');
      if(!button)return;
      const key=button.dataset.option;
      if(key)return update(key,typeof o[key]==='boolean'?button.value==='true':button.value);
      const action=button.dataset.poster;
      if(action==='edit'||action==='preview')return find(action==='edit'?'.posterEditor':'.posterPreview').scrollIntoView({block:'start'});
      if(action==='choose')return find('#posterFile').click();
      if(action==='retry')return render();
      if(action==='reset'){
        Object.assign(o,{week:'',team:'',match:'',place:'',results:false});
        state.missing=false;
        o.week=defaultWeek(posterWeeks(data.games,o),false,now);
        return render();
      }
      if(action==='prev'||action==='next'){
        state.page+=action==='prev'?-1:1;
        return render(`[data-poster=${action}]`);
      }
      if(action==='copy'){
        try{await navigator.clipboard.writeText(plan.caption);notify(t('Texto copiado','Testua kopiatuta'));}
        catch{
          const details=find('.posterCopy');
          details.open=true;
          window.getSelection()?.selectAllChildren(details.querySelector('p'));
          notify(t('Selecciona y copia el texto.','Hautatu eta kopiatu testua.'));
        }
        return;
      }
      if(!assets||!['save','zip'].includes(action))return;
      saveButtons(true);
      try{
        if(action==='zip'){
          const sheet=document.createElement('canvas');
          sheet.width=plan.width;sheet.height=plan.height;
          const pack=await posterArchive(plan,assets,sheet);
          if(canvas.isConnected)download(pack,plan.file+'.zip');
        }else download(await encode(canvas),plan.png(i));
      }catch{notify(downloadError);}
      finally{if(canvas.isConnected)saveButtons(false);}
    };
  }
  render();
}
