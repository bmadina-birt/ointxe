export const categories={
  club:['Club','Kluba'],game:['Crónica','Kronika'],youth:['Cantera','Harrobia'],
  school:['Saskieskola','Saskieskola'],campus:['Campus','Kanpusa'],shop:['Tienda','Denda'],
  members:['Socios','Bazkideak'],inclusive:['Baloncesto inclusivo','Saskibaloi inklusiboa'],
  community:['Actividades','Jarduerak'],partners:['Patrocinadores','Babesleak']
};
export const photos=['smartlog','lf2','ondoan','harrobia','eskola','campus','ointxapeldunak'];
export const builtins=['kanpusa-2026','ointxapeldunak'];
export const manualNewsId=id=>typeof id==='string'&&/^n-[0-9a-f-]{36}$/.test(id);
export const uploaded=id=>typeof id==='string'&&/^img-[a-f0-9-]{36}$/.test(id);
export const articlePhotos=article=>article?[article.photo,...article.gallery].filter(uploaded):[];
const imageKey=id=>photos.includes(id)?id:'eskola';
export const picture=typeof __OINTXE_DEMO__!=='undefined'&&__OINTXE_DEMO__
  ? id=>'/img/home/'+imageKey(id)+'.webp'
  : id=>uploaded(id)?'/api/fotos/'+id:'/img/home/'+imageKey(id)+'.webp';
export const langText=()=>({title:'',intro:'',body:'',url:'',action:''});
export const newArticle=id=>({id,es:langText(),eu:langText(),category:'club',team:'',game:'',photo:'eskola',
  gallery:[],credit:'',slot:0,start:'',end:''});
// La edición anterior sirve de consulta en el editor. Su formulario, fotos y textos
// no se heredan, tampoco en la traducción que el editor no esté viendo.
export const newCampusEdition=id=>({...newArticle(id),category:'campus',photo:'campus'});
export const latestCampus=items=>items?.filter(p=>p.category==='campus')
  .sort((a,b)=>b.start.localeCompare(a.start)||(b.rank||0)-(a.rank||0))[0];
const clock=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Madrid',hourCycle:'h23',
  year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'});
export const madridTime=(now=new Date())=>clock.format(now).replace(' ','T');
export const showDate=d=>d?d.slice(8,10)+'/'+d.slice(5,7)+'/'+d.slice(0,4)+' · '+d.slice(11):'';
export const currentText=(article,eu)=>article[eu?'eu':'es'].title?article[eu?'eu':'es']:article[eu?'es':'eu'];
export const statusOf=(row,now=madridTime())=>row.archived?'archived':!row.live?'draft':
  row.live.start>now?'scheduled':row.live.end&&row.live.end<=now?'expired':'published';

export function validTime(value){
  if(!value)return true;
  if(!/^20\d\d-\d\d-\d\dT\d\d:\d\d$/.test(value))return false;
  const local=Date.parse(value+'Z');
  // La hora local puede no existir al cambiar a horario de verano.
  return Number.isFinite(local)&&[1,2].some(h=>madridTime(new Date(local-h*3600000))===value);
}
export function checkArticle(p,publish,now=madridTime()){
  if(![p.es.title,p.eu.title].some(t=>t.trim()))return 'title';
  if(!validTime(p.start)||!validTime(p.end))return 'date';
  if(p.end&&(p.end<=(p.start||now)||(publish&&p.end<=now)))return 'end';
  for(const copy of [p.es,p.eu]){
    if(copy.url&&!/^#club\/[a-z-]+$/.test(copy.url)){
      try{
        const u=new URL(copy.url);
        if(u.protocol!=='https:'||u.username||u.password||!/^https:\/\//i.test(copy.url))return 'url';
      }catch{return 'url';}
    }
    if(publish&&copy.title.trim()&&!(copy.intro.trim()||copy.body.trim()))return 'text';
  }
  return '';
}
export function normalizeArticle(input,calendar){
  const valid=(v)=>{if(!v)throw Error('invalid');};
  const text=(v,max)=>{
    valid(typeof v==='string'&&v.length<=max&&!v.includes('\0'));
    return v.trim();
  };
  valid(input&&typeof input==='object'&&typeof input.id==='string'&&
    (builtins.includes(input.id)||manualNewsId(input.id)));
  const p=newArticle(input.id);
  for(const k of ['es','eu']){
    const c=input[k];
    p[k]={title:text(c.title,130),intro:text(c.intro,360),body:text(c.body,14000),
      url:text(c.url,900),action:text(c.action,55)};
  }
  p.credit=text(input.credit,100);
  p.category=text(input.category,30);
  valid(Object.hasOwn(categories,p.category));
  p.team=text(input.team,90);
  p.game=text(input.game,90);
  valid(!p.team||Object.hasOwn(calendar.teams,p.team));
  if(p.game)valid(calendar.games.some(g=>g.id===p.game&&g.score&&p.team&&[g.homeId,g.awayId].includes(p.team)));
  valid([0,1,2,3].includes(input.slot));
  p.slot=input.slot;
  p.start=text(input.start,16);
  p.end=text(input.end,16);
  const photo=v=>{valid(photos.includes(v)||uploaded(v));return v;};
  p.photo=photo(input.photo);
  valid(Array.isArray(input.gallery)&&input.gallery.length<=6);
  p.gallery=Array.from(new Set(input.gallery.map(photo))).filter(id=>id!==p.photo);
  return p;
}

// Guardar un borrador de una noticia publicada mantiene intacta la última versión visible.
export function changeNews(previous,command,calendar,now=madridTime()){
  const {action,revision}=command;
  if(!Number.isSafeInteger(revision)||revision<0||!['draft','publish','archive','restore'].includes(action))throw Error('invalid');
  const id=command.article?.id;
  if(revision!==(previous?.revision||0)||previous&&previous.id!==id)throw Error('conflict');
  let {live=null,draft=null,archived=false}=previous||{};
  if(action==='restore'||action==='archive'){
    if(!previous){
      if(!builtins.includes(id)||action!=='archive')throw Error('invalid');
      draft=normalizeArticle(command.article,calendar);
      if(checkArticle(draft,false,now))throw Error('invalid');
    }
    if(action==='restore'){
      if(!archived)throw Error('invalid');
      draft=draft||live;
      live=null;
    }
    archived=action==='archive';
  }else{
    if(archived)throw Error('invalid');
    const article=normalizeArticle(command.article,calendar);
    const error=checkArticle(article,action==='publish',now);
    if(error)throw Error(error);
    if(action==='draft')draft=article;
    else{
      live={...article,start:article.start||now,rank:Date.now()};
      draft=null;
    }
  }
  return {id,revision:revision+1,archived,live,draft};
}

export function publishedFeed(rows,now=madridTime()){
  const items=[],hidden=[];
  let next='';
  for(const row of rows){
    if(builtins.includes(row.id))hidden.push(row.id);
    if(row.archived||!row.live)continue;
    if(statusOf(row,now)==='published')items.push(row.live);
    for(const boundary of [row.live.start,row.live.end])if(boundary>now&&(!next||boundary<next))next=boundary;
  }
  // No se devuelven títulos, imágenes ni textos de los borradores o anuncios futuros.
  return {items,hidden,next};
}

export function asStory(p,data,eu){
  const copy=currentText(p,eu);
  const game=data.games.find(g=>g.id===p.game);
  const team=Object.hasOwn(data.teams,p.team)?p.team:'';
  const lines=[copy.title];
  return {key:p.id,category:p.category,day:(p.start||madridTime()).slice(0,10),stamp:p.start,slot:p.slot,rank:p.rank||0,
    headline:copy.title,lines,photo:p.photo,label:categories[p.category][eu?1:0],
    intro:copy.intro,details:[],body:copy.body,gallery:p.gallery,credit:p.credit,
    lang:copy===p.eu?'eu':'es',manual:true,url:copy.url,action:copy.action||(eu?'Informazio gehiago':'Más información'),
    team,game,meta:game?(eu?'Partidaren fitxa':'Ficha del partido'):''};
}

// Solo se emiten etiquetas de esta lista. El texto se escapa antes de aplicar formato.
export function articleHTML(body,esc){
  return body.split('\n').map(line=>{
    const tag=line.startsWith('## ')?'h3':line.startsWith('- ')?'li':'p';
    const value=esc(line.replace(/^(## |- )/,'')).replace(/\*\*(.+?)\*\*/g,'<strong>$1</strong>').replace(/__(.+?)__/g,'<em>$1</em>');
    return value?`<${tag}>${value}</${tag}>`:'';
  }).join('').replace(/(?:<li>.*?<\/li>)+/g,list=>'<ul>'+list+'</ul>');
}
