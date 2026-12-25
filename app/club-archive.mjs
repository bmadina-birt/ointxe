import {ArrowUpRight,ChevronLeft,ChevronRight,Expand,X} from 'lucide';

// En Pages cada despliegue conserva su propia copia. El modo local y los
// alojamientos de respaldo leen las imágenes desde el dominio público del club.
const origin=typeof location!=='undefined'&&location.hostname&&!location.hostname.endsWith('.pages.dev')
  ?'https://ointxe.pages.dev':'';
export const media=file=>origin+'/archivo/'+file;

export function photo(ctx,name,caption,small=name){
  const {esc,I,t}=ctx;
  return `<a class="clubPhoto" href="${media(name+'.webp')}" data-photo="${esc(caption)}" target="_blank" rel="noopener noreferrer"
    aria-label="${t('Ampliar','Handitu')} · ${esc(caption)}">
    <img src="${media(small+'.webp')}" loading="lazy" decoding="async" alt="${esc(caption)}">${I(Expand,16)}</a>`;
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

// Las dos galerías del club conservan fotos y nombres de distintas épocas.
// No asociar una foto histórica con la plantilla de la temporada en curso.
export function teamArchive(ctx){
  const {t}=ctx;
  const mu='Mondragon Unibertsitatea';
  const series=(key,captions)=>captions.map((text,i)=>[key+'-'+(i+1),text]);
  const albums=[
    [t('Sénior','Seniorrak'),[
      ['seniorrak-4','Smartlog Ointxe'],['a-senior-1',mu+' · LF2'],['a-senior-3',mu+' · 3FEB'],
      ['seniorrak-1',mu+' Ointxe'],['seniorrak-2',mu+' Ointxe'],['a-senior-4',mu+' · '+t('Sénior','Seniorrak')],
      ['seniorrak-6','Ointxe'],['seniorrak-7','Ointxe'],['seniorrak-5','Ausolan Ointxe'],
      ['a-senior-2',mu+' · '+t('Veteranas','Beteranoak')]
    ]],
    [t('Júnior','Juniorrak'),[
      ['juniorrak-3','Smartlog Ointxe'],['juniorrak-2','Smartlog Ointxe'],['juniorrak-1','Smartlog Ointxe'],
      ['juniorrak-4',t('Júnior de participación','Juniorren partaidetza')],...series('a-junior',[mu+' A',mu+' B'])
    ]],
    [t('Cadete','Kadeteak'),[
      ['kadeteak-4','Abantail Ointxe'],...series('kadeteak',Array(3).fill('JMA Ointxe')),
      ['kadeteak-5','Hotel Mondragon Ointxe'],
      ...series('a-cadetes',['Krean Ointxe · '+t('Femenino','Neskak'),'Krean Ointxe · '+t('Masculino','Mutilak'),'Hotel Mondragon Ointxe'])
    ]],
    [t('Infantil','Haurrak'),[
      ...series('haurrak',['Lana Ointxe','Aritu Ointxe','Iker Sukaldeak','Ointxe']),
      ...series('a-infantil',['Lana Ointxe','GSR Ointxe','Ikerlan Ointxe','Mondragon Lingua Ointxe','Gualbi Asesores Ointxe'])
    ]],
    ['Saskieskola',[...series('saski-eskola',Array(9).fill('Ikerlan Saski Eskola')),...series('a-saski-eskola',['Ikerlan Saski Eskola · '+t('Alevín','Alebinak'),'Ikerlan Saski Eskola · '+t('Benjamín','Benjaminak')])]],
    ['Ointxapeldunak',[['seniorrak-3',t('Ointxe · Baloncesto inclusivo','Ointxe · Saskibaloi inklusiboa')]]]
  ];
  return `<div class="clubAlbums">${albums.map(([name,pics])=>`<details>
    <summary><img src="${media('txiki/'+pics[0][0]+'.webp')}" alt="" loading="lazy">${name}<span>${pics.length}</span>${ctx.I(ChevronRight,20)}</summary>
    ${gallery(ctx,pics.map(([id,text])=>['taldeak/'+id,text,'txiki/'+id]),true)}
    </details>`).join('')}</div>`;
}
