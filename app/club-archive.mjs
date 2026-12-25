import {albums} from './club-groups.mjs';
import {ArrowUpRight,ChevronLeft,ChevronRight,Expand,X} from 'lucide';

// En Pages cada despliegue conserva su propia copia. El modo local y los
// alojamientos de respaldo leen las imágenes desde el dominio público del club.
const origin=typeof location!=='undefined'&&location.hostname&&!location.hostname.endsWith('.pages.dev')
  ?'https://ointxe.pages.dev':'';
export const media=file=>file.startsWith('/')?file:/^(pic|pdf)-/.test(file)?'/api/recursos/'+file:origin+'/archivo/'+file;
export const thumbnail=file=>file.replace(/^taldeak\//,'txiki/');

export function photo(ctx,name,caption,small=name){
  const {esc,I,t}=ctx;
  return `<a class="clubPhoto" href="${media(name)}" data-photo="${esc(caption)}" target="_blank" rel="noopener noreferrer"
    aria-label="${t('Ampliar','Handitu')} · ${esc(caption)}">
    <img src="${media(small)}" loading="lazy" decoding="async" alt="${esc(caption)}">${I(Expand,16)}</a>`;
}

export function gallery(ctx,images,album=false){
  return `<div class="clubGallery${album?' teamAlbum':''}" data-album>${images.map(([name,caption,small])=>
    `<figure>${photo(ctx,name,caption,small)}${album?`<figcaption>${ctx.esc(caption)}</figcaption>`:''}</figure>`).join('')}</div>`;
}

export function viewer({I,t}){
  return `<dialog class="clubZoom" aria-label="${t('Fotografías de Ointxe','Ointxeko argazkiak')}">
    <div><span aria-live="polite"></span><button aria-label="${t('Cerrar','Itxi')}" data-close>${I(X,21)}</button></div>
    <img alt="">
    <div><button data-move="-1" aria-label="${t('Foto anterior','Aurreko argazkia')}">${I(ChevronLeft,22)}</button>
    <a target="_blank" rel="noopener noreferrer">${t('Abrir imagen','Ireki irudia')} ${I(ArrowUpRight,16)}</a>
    <button data-move="1" aria-label="${t('Foto siguiente','Hurrengo argazkia')}">${I(ChevronRight,22)}</button></div>
  </dialog>`;
}

export function bindGallery(main){
  const dialog=main.querySelector('.clubZoom');
  if(!dialog?.showModal)return;
  const image=dialog.querySelector('img'),actions=dialog.querySelectorAll('[data-move]');
  let photos=[],index=0;
  function show(step){
    index=(index+step+photos.length)%photos.length;
    const link=photos[index];
    image.alt=link.dataset.photo;
    image.src=dialog.querySelector('a').href=link.href;
    dialog.querySelector('span').textContent=(photos.length>1?`${index+1} / ${photos.length} · `:'')+image.alt;
    for(const button of actions)button.hidden=photos.length===1;
  }
  for(const anchor of main.querySelectorAll('a[data-photo]')){
    anchor.onclick=e=>{
      if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||e.button!==0)return;
      e.preventDefault();
      photos=[...(anchor.closest('[data-album]')||main).querySelectorAll('a[data-photo]')];
      index=photos.indexOf(anchor);
      show(0);
      dialog.showModal();
    };
  }
  for(const button of actions)button.onclick=()=>show(Number(button.dataset.move));
  dialog.querySelector('[data-close]').onclick=()=>dialog.close();
  dialog.onclick=e=>{if(e.target===dialog)dialog.close();};
  dialog.onkeydown=e=>{
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
      e.preventDefault();
      show(e.key==='ArrowLeft'?-1:1);
    }
  };
}

export function teamArchive(ctx){
  const {t,page,I}=ctx;
  return `<div class="clubAlbums">${albums.map((label,i)=>{
    const rows=page.photos.filter(p=>p.group===String(i));
    if(!rows.length)return '';
    return `<details>
      <summary><img src="${media(thumbnail(rows[0].image))}" alt="" loading="lazy">${t(...label)}<span>${rows.length}</span>${I(ChevronRight,20)}</summary>
      ${gallery(ctx,rows.map(p=>[p.image,t(...p.title),thumbnail(p.image)]),true)}
    </details>`;
  }).join('')}</div>`;
}
