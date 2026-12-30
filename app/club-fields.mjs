// El editor y la API comparten los campos y las reglas de publicación.
// Los textos localizables se guardan en orden [castellano, euskera].
import {validTime} from './news.mjs';
import {seed} from './club-seed.mjs';

import {tiers,albums,stock} from './club-groups.mjs';

const field=(kind,es,eu,opts={})=>({kind,label:[es,eu],...opts});
const copy=(es,eu,size=160,optional=false)=>field('text',es,eu,{size,both:true,optional});
const prose=(es,eu,optional)=>copy(es,eu,4000,optional);
const plain=(es,eu,size=150)=>field('text',es,eu,{size});
const toggle=(es,eu)=>field('checkbox',es,eu);
const url=(es,eu,opts={})=>field('url',es,eu,{size:800,...opts});
const image=(es,eu,optional=false)=>field('image',es,eu,{optional});
const title=copy('Título','Izenburua'),body=prose('Texto','Testua'),picture=image('Fotografía','Argazkia');
const photo={image:picture,title:copy('Pie de foto','Argazki oina')};
const email=field('email','Correo de contacto','Harremanetarako posta',{size:254});
const season=plain('Temporada','Denboraldia',22);
const cost=(es,eu)=>field('price',es,eu,{size:9});
const list=(es,eu,fields,max=60)=>field('list',es,eu,{fields,max});
const gallery=list('Galería','Galeria',photo);
const series=options=>field('select','Grupo','Multzoa',{options:{...options}});
const signup={open:toggle('Aceptar solicitudes','Eskaerak onartu'),until:field('datetime-local','Último minuto de inscripción · Madrid','Izena emateko azken minutua · Madril',{optional:true,size:16})};
const common={title,cover:image('Foto de cabecera','Goiburuko argazkia'),sub:copy('Subtítulo','Azpititulua'),
  intro:prose('Introducción','Sarrera'),extra:copy('Información adicional','Informazio gehigarria',8000,true),
  action:copy('Texto del enlace adicional','Esteka gehigarriaren testua',65,true),link:url('Enlace adicional','Esteka gehigarria',{optional:true})};
const groups={
  club:{email,pillars:list('Proyecto deportivo','Kirol proiektua',{title,body,image:picture}),
    figures:prose('Cifras de archivo','Artxiboko datuak'),timeline:list('Historia','Historia',{year:plain('Año o periodo','Urtea edo aldia',32),body})},
  school:{email,registration:url('Preinscripción','Aurreinskripzioa'),values:list('Valores','Balioak',{title,body}),photos:gallery},
  archive:{photos:list('Fotos de equipo','Talde argazkiak',{group:series(albums),...photo},160)},
  partners:{email,partners:list('Entidades','Erakundeak',{group:series(tiers),name:plain('Nombre','Izena'),
    image:image('Logotipo','Logotipoa'),url:url('Web','Webgunea',{both:true,optional:true}),active:toggle('Mostrar','Erakutsi')},100)},
  shop:{email,products:list('Productos','Produktuak',{title,image:picture,price:cost('Precio en €','Prezioa €-tan'),
    availability:field('select','Disponibilidad','Eskuragarritasuna',{options:stock}),size:toggle('Pedir talla','Neurria eskatu'),
    sizes:field('text','Tallas separadas por comas','Neurriak, komaz bereizita',{optional:true,size:260,legacy:true}),
    second:field('image','Segunda foto del conjunto','Multzoko bigarren argazkia',{optional:true,legacy:true}),
    details:prose('Tallas y descripción','Neurriak eta azalpena',true)}),kitNote:prose('Equipaciones de archivo','Artxiboko ekipazioak',true),kits:gallery},
  docs:{files:list('Documentos','Dokumentuak',{title,file:field('pdf','Documento PDF','PDF dokumentua'),
    pages:field('count','N.º de páginas','Orrialde kopurua',{size:4,optional:true}),
    approval:copy('Aprobación o fecha','Onarpena edo data',200,true),body:prose('Descripción','Azalpena',true)})},
  campus:{season,dates:copy('Días del campus','Kanpuseko egunak',360),time:plain('Horario','Ordutegia'),venue:copy('Pabellón y municipio','Kiroldegia eta herria'),
    ages:copy('Edades','Adinak'),kit:copy('Equipación','Ekipazioa'),full:cost('Campus completo en €','Kanpus osoa €-tan'),
    daily:cost('Día suelto en €','Egun soltea €-tan'),terms:prose('Plazas y condiciones','Plazak eta baldintzak'),
    phone:field('tel','Teléfono','Telefonoa',{size:22}),email,...signup,registration:url('Formulario','Inprimakia',{optional:true}),
    program:prose('Programa','Egitaraua'),formats:plain('Formatos de juego','Joko formatuak'),
    activities:list('Bloques de trabajo','Lan atalak',{title,body}),poster:image('Cartel','Kartela',true),
    album:copy('Título de la galería','Galeriaren izenburua',160,true),photos:gallery},
  members:{season,email,...signup,registration:url('Formulario opcional, por defecto correo','Aukerako inprimakia, bestela posta',{optional:true}),
    rates:list('Abonos','Abonuak',{title,value:copy('Precio o condición','Prezioa edo baldintza')}),
    steps:list('Cómo solicitarlo','Nola eskatu',{body}),venue:plain('Ubicación para el mapa','Mapako kokalekua'),
    video:toggle('Mostrar vídeo de las jugadoras','Jokalarien bideoa erakutsi'),videoTitle:copy('Título del vídeo','Bideoaren izenburua'),
    videoText:prose('Mensaje','Mezua'),sponsor:plain('Patrocinador del vídeo','Bideoaren babeslea'),
    sponsorLink:url('Web del patrocinador','Babeslearen webgunea')}
};
export const fields=Object.fromEntries(Object.entries(groups).map(([k,v])=>[k,{...common,...v}]));
export const filePattern=/^(pic|pdf)-[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
export function blank(fields){
  return Object.fromEntries(Object.entries(fields).map(([k,f])=>[k,f.kind==='checkbox'?true:
    f.both?['','']:f.options?Object.keys(f.options)[0]:'']));
}
export function webURL(s){
  if(!/^https:\/\/[^\\\s]+$/i.test(s))return false;
  try{const u=new URL(s);return u.protocol==='https:'&&!!u.hostname&&!u.username&&!u.password;}catch{return false;}
}
export const emailPattern=/^[a-z0-9._%+'-]+@[a-z0-9.-]+\.[a-z]{2,63}$/i;

const originals=new Set();
for(const [key,section] of Object.entries(seed)){
  function collect(row,def){
    for(const [k,f] of Object.entries(def)){
      if(f.fields)row[k].forEach(r=>collect(r,f.fields));
      if(row[k]&&['image','pdf'].includes(f.kind))originals.add(f.kind+':'+row[k]);
    }
  }
  collect(section,fields[key]);
}
export const fixedFile=(kind,value)=>originals.has(kind+':'+value);

// Se pueden guardar textos incompletos sin que el público los vea.
export function checkPage(section,page,publish=true){
  const refs=new Set();
  const fail=(field,reason='invalid',lang)=>{throw {field,reason,lang};};
  function inspect(obj,def,prefix=''){
    if(!obj||typeof obj!=='object'||Array.isArray(obj)||Object.keys(obj).some(k=>!Object.hasOwn(def,k)))fail(prefix);
    for(const [key,f] of Object.entries(def)){
      const path=prefix+key,x=obj[key];
      if(x===undefined&&f.legacy)continue;
      if(f.fields){
        if(!Array.isArray(x)||x.length>f.max)fail(path,'max');
        x.forEach((v,i)=>inspect(v,f.fields,path+'.'+i+'.'));
        continue;
      }
      if(f.kind==='checkbox'){if(typeof x!=='boolean')fail(path);continue;}
      if(f.options){if(typeof x!=='string'||!Object.hasOwn(f.options,x))fail(path);continue;}
      if(f.both&&(!Array.isArray(x)||x.length!==2))fail(path);
      for(const [idx,v] of (f.both?x:[x]).entries()){
        if(typeof v!=='string'||v.length>(f.size||180)||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(v))fail(path);
        if(!v.trim()){
          if(publish&&(!f.optional||f.both&&x.some(t=>t.trim())))fail(path,'required',f.both?idx:undefined);
          continue;
        }
        let ok=true;
        switch(f.kind){
          case 'image':case 'pdf':
            if(filePattern.test(v)&&v.startsWith(f.kind==='image'?'pic-':'pdf-'))refs.add(v);
            else ok=fixedFile(f.kind,v);
            break;
          case 'url':ok=webURL(v);break;
          case 'tel':ok=/^\+?[\d ()-]{6,22}$/.test(v)&&v.replace(/\D/g,'').length>=6;break;
          case 'email':ok=emailPattern.test(v);break;
          case 'price':ok=/^\d{1,6}([.,]\d{1,2})?$/.test(v);break;
          case 'count':ok=/^[1-9]\d{0,3}$/.test(v);break;
          case 'datetime-local':ok=validTime(v);break;
        }
        if(!ok)fail(path,'invalid',f.both?idx:undefined);
      }
    }
  }
  try{
    if(!Object.hasOwn(fields,section))fail('');
    inspect(page,fields[section]);
    if(publish){
      if(!!page.link!==!!page.action[0].trim())fail(page.link?'action':'link','required');
      if(section==='campus'&&page.open&&(!page.registration||!page.until))fail(page.registration?'until':'registration','required');
      if(section==='partners'&&page.partners.filter(p=>p.group==='0'&&p.active).length>12)fail('partners','logos');
    }
    return {refs:[...refs]};
  }catch(e){return {error:e.reason?e:{reason:'invalid',field:''}};}
}
