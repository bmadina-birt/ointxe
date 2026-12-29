import {norm} from './domain.mjs';
import {official,clubPages} from './home.mjs';
import {media,teamArchive,viewer} from './club-archive.mjs';
import {documents,profile,school} from './club-profile.mjs';
import {campus,registrationOpen,mail,members,shop} from './club-activities.mjs';
import {ArrowLeft,ArrowRight,ArrowUpRight,CalendarDays,ChevronRight,Files,GraduationCap,
  Handshake,Images,Landmark,Mail,Shirt,Ticket} from 'lucide';

import {seed} from './club-seed.mjs';
import {articleHTML,latestCampus,currentText,picture} from './news.mjs';
export const labels=Object.fromEntries(Object.entries(seed).map(([k,p])=>[k,p.title]));
labels.campus=['Campus','Kanpusa'];
export const content=(data,key)=>data.news?.pages?.[key]||seed[key];
export const mainSponsors=data=>content(data,'partners').partners.filter(p=>p.group==='0'&&p.active);

const menuIcons={club:Landmark,school:GraduationCap,members:Ticket,shop:Shirt,archive:Images,
  campus:CalendarDays,partners:Handshake,docs:Files};

function partners({t,esc,page}){
  const labels=[t('Patrocinadores principales','Babesle nagusiak'),t('Patrocinadores oficiales','Laguntzaileak'),
    t('Colaboradores','Kolaboratzaileak'),t('Amigos','Lagunak')];
  return labels.map((title,i)=>{
    const rows=page.partners.filter(p=>p.active&&p.group===String(i));
    if(!rows.length)return '';
    return `<section class="clubPartners"><h3>${title}</h3>
      <div class="infoLogos">${rows.map(p=>{
        const url=t(...p.url);
        return `<a ${url?`href="${esc(url)}" target="_blank" rel="noopener noreferrer"`:''}>
          <img src="${media(p.image)}" loading="lazy" alt=""><span>${esc(p.name)}</span></a>`;
      }).join('')}</div></section>`;
  }).join('');
}
export function clubPage(key,ctx){
  const {t,esc,data,I}=ctx;
  if(!Object.hasOwn(labels,key))key='club';
  const page=content(data,key);
  const local=value=>esc(t(...value));
  const email=(address,subject)=>[mail(address,subject),address];
  const signUp=[content(data,'school').registration,t('Preinscripción','Aurreinskripzioa')];
  const teams=['#equipos',t('Nuestros equipos','Gure taldeak')];
  const actions={
    club:[teams,['#noticia/ointxapeldunak','Ointxapeldunak'],email(page.email,'Ointxe')],
    archive:[teams,signUp],school:[signUp,email(page.email,'Saskieskola')],
    shop:[email(page.email,t('Pedido de ropa','Arropa eskaera'))],
    partners:[email(page.email,t('Colaborar con Ointxe','Ointxeri lagundu'))]
  }[key]||[];
  if(page.link)actions.push([page.link,t(...page.action)]);
  const details={club:profile,archive:teamArchive,school,members,shop,campus,partners,docs:documents}[key];
  const label=id=>local(id==='campus'?labels.campus:content(data,id).title);
  const current=key==='campus'&&latestCampus(data.news?.items);
  const edition=current&&current.id!=='kanpusa-2026'?current:null;
  const copy=edition&&currentText(edition,ctx.eu);
  const currentProgram=edition&&data.news?.pages?.campus&&
    (copy.url===official('campus')||norm(copy.title)===norm(t(...page.title)));
  const past=edition&&!currentProgram;
  const closed=key==='campus'&&!past&&!registrationOpen({...ctx,page});
  const action=([url,name],index)=>{
    const mail=url.startsWith('mailto:'),external=url.startsWith('https:');
    return `<a class="${index?'outline':'btn'}" href="${esc(url)}"${external?' target="_blank" rel="noopener noreferrer"':''}>
      ${mail?I(Mail,17):''}<span>${esc(name)}</span>${mail?'':I(external?ArrowUpRight:ArrowRight,17)}</a>`;
  };
  const art=page.cover.match(/^\/img\/home\/([a-z0-9-]+)\.webp$/)?.[1]||'custom';
  return `<article class="clubInfo">
    <a class="back" href="#inicio">${I(ArrowLeft,17)}${t('Inicio','Hasiera')}</a>
    <div class="infoCover art-${art}"><img src="${edition?picture(edition.photo):media(page.cover)}" alt=""><div><span class="leadKicker"><i></i> OINTXE · ${esc(edition?data.season:page.season||data.season)}</span><h1>${label(key)}</h1></div></div>
    <div class="infoGrid">
      <section class="clubContent">
        ${past?`<h2>${esc(copy.title)}</h2>${copy.intro?`<p>${esc(copy.intro)}</p>`:''}
          <div class="clubActions">${action(['#noticia/'+edition.id,t('Ver convocatoria','Ikusi deialdia')],0)}</div>
          <details class="pastCampus"><summary>${t('Programa de referencia','Erreferentziako egitaraua')} · ${local(page.title)} · ${esc(page.season)}</summary>`:''}
        ${closed?`<span class="tag">${t('Inscripción cerrada','Izen-ematea itxita')}</span>`:''}
        ${key==='campus'?`<h2>${local(page.title)}</h2><h3>${local(page.sub)}</h3>`:`<h2>${local(page.sub)}</h2>`}<p>${local(page.intro)}</p>
        ${page.extra.some(Boolean)?`<div class="articleText">${articleHTML(t(...page.extra),esc)}</div>`:''}
        ${actions.length&&!past?`<div class="clubActions">${actions.map(action).join('')}</div>`:''}
        ${details({...ctx,page:past?{...page,open:false}:page,local})}
        ${past?'</details>':''}
        ${key==='campus'?`<div class="clubActions">${action(email(content(data,'club').email,copy?.title||t(...page.title)),1)}</div>`:''}
      </section>
      <div class="clubMenu" role="navigation" aria-label="${t('El club','Kluba')}">
        ${Object.keys(clubPages).map(id=>`<a href="${official(id)}"${id===key?' aria-current="page"':''}>
          ${I(menuIcons[id],19)}<span>${label(id)}</span>${I(ChevronRight,17)}</a>`).join('')}
      </div>
    </div>
    ${viewer(ctx)}
  </article>`;
}
