import {Check,ChevronRight,Copy,Mail,Minus,Plus,ShoppingBag,Trash2,X} from 'lucide';
import {photo} from './club-archive.mjs';

const key='oi-cart-v1';
const items=p=>p.products.filter(x=>x.availability!=='hidden');
const idOf=p=>JSON.stringify([p.image,p.second||'',p.title,p.price,p.sizes||'',p.size]);
const cents=p=>Math.round(Number(p.price.replace(',','.'))*100);
const money=n=>(n/100).toLocaleString('es-ES',{minimumFractionDigits:n%100?2:0,maximumFractionDigits:2})+' €';
const choices=p=>p.size?(p.sizes||'').split(',').map(x=>x.trim()).filter(Boolean):[];
const display=(size,t)=>/^[0-9]{1,2}(\/\d{1,2})?$/.test(size)?size+t(' años',' urte'):size;
const permitted=(p,size)=>!p.size?size==='':choices(p).length?choices(p).includes(size):
  typeof size==='string'&&size.length<=28&&!!size.trim()&&!/[\x00-\x1f]/.test(size);

// Una selección es una intención de consulta. El catálogo publicado manda siempre.
export function reconcileBag(products,lines){
  const found=new Map(products.filter(p=>['in','ask'].includes(p.availability)).map(p=>[idOf(p),p]));
  const bag=[];
  if(Array.isArray(lines))for(const r of lines.slice(0,100)){
    const p=found.get(r?.id);
    if(!p||!permitted(p,r.size)||!Number.isInteger(r.qty)||r.qty<1||r.qty>99)continue;
    const old=bag.find(x=>x.id===r.id&&x.size===r.size);
    if(old)old.qty=Math.min(99,old.qty+r.qty);
    else bag.push({product:p,id:r.id,size:r.size,qty:r.qty});
  }
  return bag;
}
export function line(product,size,qty=1){return {id:idOf(product),size,qty};}
export const total=bag=>bag.reduce((sum,r)=>sum+cents(r.product)*r.qty,0);
export function queryText(bag,t){
  const lines=bag.map(r=>r.qty+' × '+t(...r.product.title)+(r.size?' · '+display(r.size,t):'')+' · '+money(cents(r.product)*r.qty));
  return [t('Hola, ¿podéis confirmarme la disponibilidad de estos artículos?','Kaixo, produktu hauek eskuragarri dituzuen jakin nahi nuke.'),'',...lines,'',
    t('Total orientativo','Gutxi gorabeherako zenbatekoa')+' · '+money(total(bag)),'',
    t('¿Me indicáis el precio final y cómo recibirlos? Gracias.','Esango didazue azken prezioa eta nola jaso? Eskerrik asko.')].join('\n');
}

function productCard(ctx,r,n){
  const {t,esc,I}=ctx,name=t(...r.title),variants=choices(r);
  const title=t('Talla','Neurria')+' · '+name;
  const set=r.second;
  const control=!r.size?'':variants.length?`<select name="size" required aria-label="${esc(title)}">
    <option value="">${t('Talla','Neurria')}</option>${variants.map(k=>`<option value="${esc(k)}">${esc(display(k,t))}</option>`).join('')}</select>`:
    `<input name="size" required maxlength="28" aria-label="${esc(title)}" placeholder="${t('Talla','Neurria')}">`;
  const shot=img=>`<div class="storeShot" data-art="${esc(img)}">${photo(ctx,img,name)}</div>`;
  return `<section class="storeItem">
    <div class="storeArt ${set?'storeSet':''}">${shot(r.image)}${set?shot(set):''}</div>
    <div class="storeText">
      <h3>${esc(name)}<span>${money(cents(r))}</span></h3>
      <p>${esc(t(...r.details)).replaceAll('\n','<br>')}</p>
      ${r.availability==='out'?`<strong class="tag">${t('Agotado','Agortuta')}</strong>`:
      `<form class="storePick" data-pick="${n}">${control}
        <button class="outline" type="submit" aria-label="${esc(t('Añadir a la cesta','Gehitu saskira')+' · '+name)}">${I(Plus,17)} ${t('Añadir','Gehitu')}</button>
      </form>`}
    </div></section>`;
}

export function shop(ctx){
  const {I,t,esc,page:p}=ctx;
  return `<div class="shop" data-shop>
    <button class="storeBar" type="button" data-bag aria-haspopup="dialog">
      ${I(ShoppingBag,21)} ${t('Mi cesta','Nire saskia')} <b data-count>0</b><span data-total>0 €</span>${I(ChevronRight,17)}
    </button>
    <div class="storeGrid" data-album>${items(p).map((r,n)=>productCard(ctx,r,n)).join('')}</div>
    <div class="clubActions"><a class="outline" href="mailto:${esc(p.email)}">${I(Mail,17)} ${esc(p.email)}</a></div>
    <dialog class="storeDialog" aria-labelledby="storeTitle"></dialog>
  </div>
  ${p.kits.length?`<details class="storePast"><summary>${t('Otras temporadas','Beste denboraldi batzuk')}</summary>
  <p>${esc(t(...p.kitNote))}</p><div class="clubKits" data-album>
    ${p.kits.map(r=>`<figure>${photo(ctx,r.image,t(...r.title))}<figcaption>${esc(t(...r.title))}</figcaption></figure>`).join('')}
  </div></details>`:''}`;
}

export function bindShop(main,ctx,page,preview=false){
  const root=main.querySelector('[data-shop]');
  if(!root)return;
  const {I,t,esc,notify}=ctx,products=items(page);
  const dialog=root.querySelector('dialog'),button=root.querySelector('[data-bag]');
  let saved=[];
  if(!preview)try{saved=JSON.parse(sessionStorage.getItem(key)||'[]');}catch{}
  let bag=reconcileBag(products,saved);
  function paint(){
    if(!preview)try{
      if(bag.length)sessionStorage.setItem(key,JSON.stringify(bag.map(({id,size,qty})=>({id,size,qty}))));
      else sessionStorage.removeItem(key);
    }catch{}
    button.querySelector('[data-count]').textContent=bag.reduce((n,r)=>n+r.qty,0);
    button.querySelector('[data-total]').textContent=money(total(bag));
    button.classList.toggle('filled',bag.length>0);
  }
  paint();
  root.addEventListener('submit',e=>{
    if(!e.target.matches('[data-pick]'))return;
    e.preventDefault();
    const product=products[e.target.dataset.pick],size=(new FormData(e.target).get('size')||'').trim();
    if(!permitted(product,size)){e.target.elements.size?.focus();return;}
    const r=bag.find(x=>x.id===idOf(product)&&x.size===size);
    if(r?.qty>=99||!r&&bag.length>=100)return;
    bag=reconcileBag(products,[...bag,line(product,size)]);
    paint();
    notify?.(t('Añadido a la cesta','Saskira gehituta')+' · '+t(...product.title)+(size?' · '+display(size,t):''));
  });
  function render(){
    const body=queryText(bag,t);
    const mail='mailto:'+page.email+'?subject='+encodeURIComponent(t('Ointxe · Consulta de tienda','Ointxe · Dendari kontsulta'))+'&body='+encodeURIComponent(body);
    const compose=!preview&&mail.length<1900;
    const action=(icon,cmd,label,i,disabled=false)=>`<button type="button" data-cart="${cmd}" data-row="${i}" aria-label="${esc(label)}" ${disabled?'disabled':''}>${I(icon,17)}</button>`;
    dialog.innerHTML=`<div class="storeTop"><h2 id="storeTitle">${t('Mi cesta','Nire saskia')}</h2>
      <button type="button" data-cart="close" aria-label="${t('Cerrar','Itxi')}">${I(X,21)}</button></div>
      ${bag.length?`<div class="storeRows">${bag.map(({product,size,qty},i)=>{
        const title=t(...product.title)+(size?' · '+display(size,t):'');
        return `<div class="storeLine">
          <div><b>${esc(title)}</b><span>${money(cents(product)*qty)}</span></div>
          <div><div class="storeQty">${action(Minus,'less',t('Restar','Kendu')+' · '+title,i,qty===1)}<b>${qty}</b>${action(Plus,'more',t('Sumar','Gehitu')+' · '+title,i,qty===99)}</div>
          ${action(Trash2,'remove',t('Quitar','Ezabatu')+' · '+title,i)}</div></div>`;
      }).join('')}</div>
      <div class="storeTotal">${t('Total orientativo','Gutxi gorabehera')} <strong>${money(total(bag))}</strong></div>
      <p>${esc(compose?t('Se abrirá tu correo con la lista para '+page.email+'.','Zure posta-aplikazioa irekiko da zerrenda '+page.email+' helbidera bidaltzeko.'):
        t('Copia la lista y envíala por correo a '+page.email+'.','Kopiatu zerrenda eta bidali '+page.email+' helbidera.'))}
        ${t('Espera la confirmación de la tienda antes de pagar.','Ordaindu aurretik, itxaron dendaren erantzunari.')}</p>
      <div class="storeActions">
      ${compose?`<a class="btn" href="${esc(mail)}">${I(Mail,17)} ${t('Preparar correo','Prestatu mezua')}</a>`:''}
      <button type="button" class="outline" data-cart="copy">${I(Copy,17)} ${t('Copiar lista','Kopiatu zerrenda')}</button>
      </div><div data-copy role="status"></div>`:`<p>${t('Tu cesta está vacía. Elige un artículo y añade la talla que necesitas.','Saskia hutsik dago. Aukeratu produktu bat eta gehitu behar duzun neurria.')}</p>`}
      <button type="button" class="textlink" data-cart="close">${t('Volver a la tienda','Itzuli dendara')}</button>`;
  }
  button.onclick=()=>{render();dialog.showModal();};
  dialog.onclick=async e=>{
    if(e.target===dialog){dialog.close();return;}
    const control=e.target.closest('[data-cart]');
    if(!control)return;
    const cmd=control.dataset.cart,i=Number(control.dataset.row);
    if(cmd==='close'){dialog.close();return;}
    if(cmd==='copy'){
      const box=dialog.querySelector('[data-copy]'),body=queryText(bag,t);
      try{await navigator.clipboard.writeText(body);box.innerHTML=I(Check,16)+t('Lista copiada','Zerrenda kopiatuta');}
      catch{box.innerHTML=`<textarea readonly aria-label="${t('Lista','Zerrenda')}">${esc(body)}</textarea>`;box.firstChild.select();}
      return;
    }
    if(cmd==='remove')bag.splice(i,1);
    else bag[i].qty=Math.min(99,Math.max(1,bag[i].qty+(cmd==='more'?1:-1)));
    paint();render();
    (dialog.querySelector(`[data-row="${Math.min(i,bag.length-1)}"][data-cart="${cmd}"]:enabled`)||dialog.querySelector('button')).focus({preventScroll:true});
  };
}
