import {date,add} from './domain.mjs';
import {regulations} from './rules-eu.mjs';

// Algunos navegadores negocian «eu-ES» como «es-ES». Solo se pide al sistema la zona horaria.
const months = 'urtarril otsail martxo apiril maiatz ekain uztail abuztu irail urri azaro abendu'.split(' ');
const shortMonths = 'urt ots mar api mai eka uzt abu ira urr aza abe'.split(' ');
const weekdays = 'igandea astelehena asteartea asteazkena osteguna ostirala larunbata'.split(' ');
const shortDays = 'ig al ar az og or lr'.split(' ');
const upper = s => s[0].toUpperCase()+s.slice(1);
export function formatDate(day,options,eu) {
  const d=date(day);
  if(!eu)return new Intl.DateTimeFormat('es-ES',{timeZone:'UTC',...options}).format(d);
  const m=d.getUTCMonth(), n=d.getUTCDate(), w=d.getUTCDay();
  if(options.year)return d.getUTCFullYear()+'ko '+months[m]+'a';
  if(options.month==='2-digit')return day.slice(5,7)+'/'+day.slice(-2);
  if(options.weekday==='short')return shortDays[w]+(options.day?' · '+shortMonths[m]+' '+n:'');
  if(options.weekday)return weekdays[w]+', '+months[m]+'ak '+n;
  return months[m]+'a';
}
export function weekRange(from,eu) {
  const to=add(from,6),same=from.slice(0,7)===to.slice(0,7);
  const a=+from.slice(8),b=+to.slice(8);
  const month=d=>formatDate(d,{month:'long'},eu);
  if(eu)return upper(month(from))+'k '+a+' – '+(same?'':month(to)+'k ')+b;
  return a+(same?'':' de '+month(from))+' – '+b+' de '+month(to);
}
export function updatedAt(stamp,eu) {
  const options={timeZone:'Europe/Madrid'};
  if(!eu)return new Intl.DateTimeFormat('es-ES',{...options,dateStyle:'medium',timeStyle:'short'}).format(new Date(stamp));
  const parts=new Intl.DateTimeFormat('en-GB',{...options,year:'numeric',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date(stamp));
  const {year,month,day,hour,minute}=Object.fromEntries(parts.map(p=>[p.type,p.value]));
  return `${year}ko ${months[+month-1]}ak ${+day} · ${hour}:${minute}`;
}

const names = new Map([
  ['Liga Femenina 2','Emakumezkoen 2. Liga'],
  ['Tercera FEB Masculina','Gizonezkoen FEB Hirugarren Maila'],
  ['Conferencia A','A konferentzia'],
  ['Liga Vasca Júnior Femenina','Neska juniorren Euskal Liga'],
  ['Liga Vasca Júnior Masculina','Mutil juniorren Euskal Liga'],
  ['Segunda División Masculina vasca','Gizonezkoen Euskal 2. Maila'],
  ['Senior Femenina 1ª División Gipuzkoa','Senior emakumeak · Gipuzkoako 1. maila'],
  ['Senior Masculina 2ª División Gipuzkoa','Senior gizonak · Gipuzkoako 2. maila'],
  ['COPA PRIMERA DIVISION MASCULINA','Gizonezkoen Lehen Mailako Kopa'],
  ['Copa Segunda División Masculina','Gizonezkoen Bigarren Mailako Kopa'],
  ['Copa Euskadi Jun. Fem.','Neska juniorren Euskadiko Kopa'],
  ['FA Rendimiento','Errendimendura igotzeko fasea'],
  ['Promoción a ORO','Urrera igotzeko kanporaketa'],
  ['Benjamín Mixto Enseñanza','Benjamin mistoak · Eskola'],
  ['Euskal Kopa Femenina 2','Emakumezkoen 2. Euskal Kopa'],
  ['Liga Vasca Cadete Masculina','Mutil kadeteen Euskal Liga'],
  ['Primera División Masculina vasca','Gizonezkoen Euskal 1. Maila'],
  ['Segunda División Femenina vasca','Emakumezkoen Euskal 2. Maila'],
  ['Jornada de escuelas','Saskibaloi eskolen jardunaldia'],
  ['Liga regular','Liga erregularra'],['Primera fase','Lehen fasea'],['Segunda fase','Bigarren fasea'],
  ['Tercera fase','Hirugarren fasea'],['Amistosos','Lagunartekoak'],['Amistoso','Lagunartekoa'],['Copa','Kopa'],
  ['Oro','Urrea'],['Plata','Zilarra'],['Copa de acceso a Plata','Zilarrera igotzeko kopa'],
  ['Acceso RP','Zilarrezko Errendimendura igotzeko fasea'],
  ['Acceso A-1','A-1era sailkatzeko fasea'],['Cuartos de final','Final-laurdenak'],
  ['Semifinales','Finalerdiak'],['Final','Finala'],['Fase final','Azken fasea'],
  ['Le corresponde la segunda fase A-2 según la clasificación.','Sailkapenaren arabera, bigarren faseko A-2 multzoan jokatuko du.'],
  ['Ganó la eliminatoria de acceso y se clasifica para Rendimiento Plata.','Kanporaketa irabazi eta Zilarrezko Errendimendurako sailkatu da.'],
  ...regulations
]);
const levels = {infantil:'Haur',cadete:'Kadete','júnior':'Junior',junior:'Junior',senior:'Senior','sénior':'Senior',mini:'Mini',benjamin:'Benjamin','benjamín':'Benjamin'};
const spanishMonths='ene feb mar abr may jun jul ago sep oct nov dic'.split(' ');
function part(s) {
  if(names.has(s))return names.get(s);
  // Los archivos de Gisaski abrevian categorías y fechas de las jornadas de escuela.
  const day=s.match(/^(benjam[ií]n|mini)\s+(fem\.|mas\.|mixto)\s*-?\s*(\d{1,2})\s+([a-z]{3})[a-z]*\.?\s*-\s*(.+)$/i);
  if(day&&spanishMonths.includes(day[4].toLowerCase())){
    const place=day[5].replace(/\bPol\.?\s*/i,' ').replace('Municipal','udalekoa').replace(/\s+/g,' ').trim();
    const level=levels[day[1].toLowerCase()];
    const gender=/^f/i.test(day[2])?'neskak':/^mi/i.test(day[2])?'mistoak':'mutilak';
    return `${level} ${gender} · ${part(day[3]+' '+day[4]+' - '+place)}`;
  }
  s=s.replace(/^Jun\./i,'Junior').replace(/^Cad\./i,'Cadete').replace(/^Inf\./i,'Infantil')
    .replace(/^(Infantil) (Haundi|Txiki) (Fem\.|Mas\.|Femenina|Masculina)/i,'$1 $3 $2')
    .replace(/^(Cadete) (3x3 U17) (Femenino|Masculino)/i,'$1 $3 $2')
    .replace(/Masc\./gi,'Mas.').replace(/Mas\.Rend/i,'Mas. Rend')
    .replace(/^(Liga Vasca) (Jun\.|Cad\.) (Mas\.|Fem\.)/i,(_,a,b,c)=>
      (/^M/i.test(c)?'Mutil ':'Neska ')+(/^J/i.test(b)?'juniorren':'kadeteen')+' Euskal Liga')
    .replace(/^EASO KOPA - (CADETE|JUNIOR|INFANTIL) (FEMENINO|MASCULINO)/,(_,age,g)=>
      'Easo Kopa · '+levels[age.toLowerCase()]+(g[0]==='F'?' neskak':' mutilak'))
    .replace(/^Campeonato Euskadi 3x3 U17/,'Euskadiko 3x3 U17 Txapelketa')
    .replace(/FA Liga Vasca/i,'Euskal Ligara igotzeko fasea')
    .replace(/Fase Final/i,'Azken fasea').replace(/2ª Fase/i,'2. fasea').replace(/3ºFASE/i,'3. fasea')
    .replace(/\bElim\. /i,'Kanporaketa · ').replace(/Eliminatorias/i,'Kanporaketak')
    .replace(/Puesto del 5º al 8º/,'5. postutik 8.era').replace(/5º y 6º Puestos/,'5. eta 6. postuak')
    .replace(/(\d+)º contra (\d+)º/,'$1.a eta $2.a aurrez aurre').replace(/(\d+)º-(\d+)º/,'$1.–$2. postuak')
    .replace(/\bGrupo[ -](\d+)/i,'$1. multzoa').replace(/\bGrupo ([A-Z])\b/i,'$1 multzoa')
    .replace(/Rend(?:imiento|i)?\.?/i,'Rendimiento').replace(/\bPart\./i,'Partaidetza')
    .replace(/Enseñanza/i,'· Eskola').replace(/\bORO\b/,'Urrea').replace(/\bPLATA\b/,'Zilarra')
    .replace(/\bFINAL$/i,'Finala').replace(/^COPA D$/,'D Kopa');
  const school=s.match(/^(\d{1,2})\s+([a-z]{3})\.?\s*[-–]\s*(.+)$/i);
  if(school){
    const [,day,month,town]=school;
    const m=spanishMonths.indexOf(month.toLowerCase());
    if(m>=0)return upper(months[m])+'ak '+Number(day)+' · '+town.replace('Aretxab.','Aretxabaleta').replace('mñn','(goizean)').replace('Pol.','kiroldegia');
  }
  return s.replace(/^Jornada\s+(\d+)$/i,'$1. jardunaldia')
    .replace(/^Grupo\s+(\d+)$/i,'$1. multzoa').replace(/^Grupo (.+)$/i,'$1 multzoa')
    .replace(/^Cuadro (\d+)$/i,'$1. taula').replace(/^(\d+)\.ª División Gipuzkoa$/,'Gipuzkoako $1. maila')
    .replace(/^(benjam[ií]n|mini|infantil|cadete|j[uú]nior|s[eé]nior)(\s+(femenin[oa]|masculin[oa]|fem\.|mas\.))?(?=\s|$)/i,
      (_,level,gender)=>levels[level.toLowerCase()]+(gender?(/^ f/i.test(gender)?' neskak':' mutilak'):''))
    .replace(/^Senior neskak/,'Senior emakumeak').replace(/^Senior mutilak/,'Senior gizonak')
    .replace('Veteranas','beteranoak').replace('Rendimiento Oro','Urrezko Errendimendua')
    .replace('Rendimiento Plata','Zilarrezko Errendimendua').replace('Rendimiento','Errendimendua')
    .replace('Participación Liga','Partaidetza Liga').replace('Participación','Partaidetza')
    .replace(/ G(\d+)$/,' · $1. multzoa');
}
// Solo etiquetas y metadatos de la federación. Nombres propios e identificadores se conservan.
export function localize(value,eu=true) {
  if(value==='Liga regular · FA LV')return eu?'Euskal Ligara igotzeko fasea':'Fase de ascenso a Liga Vasca';
  if(!eu||!value)return value;
  return names.get(value)??value.split(' · ').map(part).join(' · ');
}

const validation = new Map([
  ['Revisa los nombres','Egiaztatu izenak.'],
  ['Coinciden en un acta','Bi izenak akta berean ageri dira.'],
  ['Las equivalencias han cambiado. Recarga antes de editar.','Loturak aldatu dira. Kargatu berriro editatu aurretik.'],
  ['Comprueba los nombres leídos','Egiaztatu irakurritako izenak.'],
  ['Partido o versión incorrectos','Partida edo bertsioa ez da zuzena.'],
  ['Revisa el equipo del acta','Egiaztatu aktako taldea.'],
  ['Revisa el número de jugadores','Egiaztatu jokalari kopurua.'],
  ['Falta el nombre o el dorsal','Izena edo dortsala falta da.'],
  ['Hay nombres o dorsales repetidos','Izenak edo dortsalak errepikatuta daude.'],
  ['Revisa la participación','Egiaztatu nork jokatu duen.'],
  ['Revisa los puntos o las faltas','Egiaztatu puntuak eta faltak.'],
  ['Revisa el quinteto inicial','Egiaztatu hasierako bostekoa.'],
  ['El acta ha cambiado. Recarga antes de editar.','Akta aldatu da. Kargatu berriro editatu aurretik.'],
  ['Acceso restringido','Sarbide mugatua.'],
  ['Servicio temporalmente no disponible','Zerbitzua ez dago erabilgarri une honetan.'],
]);
export function reportMessage(message,eu) {
  if(!eu)return message||'No se ha podido guardar el acta.';
  if(validation.has(message))return validation.get(message);
  const n=message?.match(/\d+/)?.[0];
  if(n&&message.startsWith('El dorsal '))return n+' zenbakidun jokalariak ez du jokatu.';
  if(n&&message.startsWith('Los tiros del dorsal '))return n+' zenbakidun jokalariaren jaurtiketak eta puntuak ez datoz bat.';
  if(n&&message.startsWith('La suma debe ser '))return 'Guztira '+n+' puntu izan behar dira.';
  return 'Ezin izan da akta gorde. Saiatu berriro.';
}

export function reviewNote(note,eu) {
  if(!eu||!note)return note;
  return note
    .replace(/^Revisar el triple del punto (\d+) y la anotación del cierre del tercer cuarto\.$/,'Egiaztatu $1. puntuko hirukoa eta hirugarren laurdenaren amaierako saskiratzea.')
    .replace('Transcripción del tanteo manuscrito. Revisar los tiros libres y el quinteto con el original.','Eskuz idatzitako tanteoaren transkripzioa. Egiaztatu jaurtiketa libreak eta hasierako bostekoa jatorrizko aktan.')
    .replace(/^El (?:parcial visitante del último cuarto|último parcial visitante) figura como (\d+)\. El acumulado pasa de (\d+) a (\d+)\. Se ha usado la diferencia de (\d+)\./,'Azken laurdenean kanpoko taldeak $1 puntu dituela ageri da. Markagailuak $2 puntu zituen hasieran eta $3 amaieran. Aldea hartu da kontuan ($4 puntu).')
    .replace(/Revisar la atribución del tiro libre del punto (\d+)\./,'Egiaztatu nori egotzi zaion $1. puntuko jaurtiketa librea.')
    .replace('Quinteto inicial, una casilla de faltas y algunos tipos de tiro sin confirmar.','Hasierako bostekoa, falten laukitxo bat eta jaurtiketa mota batzuk baieztatzeke.');
}
