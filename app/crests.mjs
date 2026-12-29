import {norm} from './domain.mjs';
import catalog from './portal/escudos.json' with {type:'json'};

// Denominaciones verificadas en calendarios y fichas de equipo. Una coincidencia
// parcial con un patrocinador no es suficiente para identificar al club.
const names={
  'adba':["abril adba sanfer","aceites abril adba sanfer","aceites abril adba sanfer art chivo"],
  'agurain':["dupla agurain"],
  'aldapeta':["aldapeta"],
  'amurrio':["axa amurrio","axa ortiz de zarate amurrio"],
  'andratx':["port management andratx"],
  'araba':["araba a if","chubby apps araba","dinnteco araba","kinee araba","optica troconiz araba","p verde araba"],
  'araberri':["anoga araberri","araberri basket club","biosasun araberri","clinicas physio araberri","ekisolar araberri"],
  'araski':["araski","asevi araski","comeplastic araski","euromex araski","kutxabank araski"],
  'ardoi':["megacalzado ardoi"],
  'arxil':["c b arxil"],
  'askartza':["askartza claret"],
  'atss':["atletico sn sn adarra"],
  'barakaldo':["hgb horbisa greenkw barakaldo","horbisa spirit ausarta barakaldo","horbisa spirit greenkw barakaldo"],
  'baskonia':["baskonia","baskonia a","baskonia azul","baskonia b"],
  'bera-bera':["bera bera"],
  'bf-leon':["mipelletymas b f leon"],
  'bilbao-basket':["fundacion bilbao basket fundazioa","fundacion bilbao basket fundazioa esp","surne bilbao basket"],
  'blendio':["blendio"],
  'boet-mataro':["talenom boet mataro"],
  'burgos':["grupo de santiago"],
  'cantbasket':["de morro fino cantbasket04"],
  'clavijo':["clavijo"],
  'cortegada':["mariscos anton cortegada"],
  'escolapios':["hormigones vascos bilbao escolapios","hormigones vascos escolapios bilbao"],
  'geieg':["geieg pacisa"],
  'gernika':["lointek gernika","lointek gernika bizkaia"],
  'getxo':["getxo sbt esp","vascons getxo"],
  'gijon':["siroko gijon basketball"],
  'ibaizabal':["aisla armeti gdko ibaizabal","aisla armeti ibaizabal","ibaizabal"],
  'iraurgi':["alter isb","domusa teknik isb","iraurgi"],
  'jotake':["jotake","jotake a","jotake beltza","jotake urdina","kram solutions jotake"],
  'la-flecha':["baloncesto la flecha a jm"],
  'la-salle-bilbao':["la salle bilbao","la salle versia"],
  'lagunak':["lagunak"],
  'larraona':["aguerri larraona claret","humiclima larraona claret"],
  'leioa':["leioa sbt"],
  'liceo-monjardin':["liceo monjardin"],
  'lleida':["robles lleida"],
  'logrobasket':["lbc cocinas com"],
  'loiola-indautxu':["loiola indautxu 07","loiola indautxu 08","loiola indautxu 09 esp","loiola indautxu 10","universidad deusto loiola indautxu"],
  'manresa':["manresa cbf a"],
  'marianistas':["marianistas umiltasuna","marianistas vitoria cf","marianistas vitoria cm"],
  'maristas-coruna':["maristas coruna"],
  'mundarro':["astigarragako mundarro ke"],
  'miribilla':['suministros imaga miribilla basket esp','miribilla basket'],
  'mutilbasket':["aranguren mutilbasket","aranguren mutilbasket a"],
  'navasket':["navasket","navasket 1dm","navasket 2df"],
  'oiarso':["super amara oiarso skt"],
  'padura':["padura"],
  'pielagos':["construcciones gonzalo crespo pas pielagos"],
  'ponce':["ponce valladolid"],
  'real-valladolid':["caja rural real valladolid baloncesto"],
  'reino-leon':["caja rural rdl","caja rural rdl b cm","cdb reino de leon"],
  'salesianos':["barakaldo baloncesto","barakaldo baloncesto 3x3","barakaldo baloncesto esp","salesianos","what s up barakaldo salesianos"],
  'santurtzi':["cb santurtzi sk"],
  'santutxu':["cb santutxu cf","general optica berrio otxoa esp","spirit hotels apartments santutxu","spirit hotels santutxu"],
  'solares':["restaurante los arcos cb solares"],
  'tabirako':["tabirako baque","tabirako baque esp"],
  'take':["redline mekanika take","take sagarrondo"],
  'tgn':["tgn basquet a"],
  'toju':["alkivent toju"],
  'tordera':["ceeb tordera cb blanes"],
  'ue-mataro':["romakuruma u e mataro"],
  'unamuno':["cabarri galvanizados unamuno","centro de estudios mikeldi usk","centro de estudios mikeldi usk esp","mazarredo fisioterapia unamuno","unamuno sk"],
  'unibasket':["bosonit unibasket"],
  'urgatzi':["hydropyc urgatzi","urgatzi"],
  'valle-egues':["castillo de gorraiz valle de egues","cd valle de egues","elaborados naturales valle de egues","valle de egues"],
  'zast':["the big zast theory","ulacia zke"],
  'zornotza':["zornotza st","zornotza st bilbao basket"],
};
const namesByClub=new Map(Object.entries(names).flatMap(([club,values])=>values.map(name=>[name,club])));
const school=[
  [/^(?:elmubas )?isb(?: |$)/,'iraurgi'],[/^ordizia /,'ordizia'],[/^aresko /,'aresko'],
  [/^zast /,'zast'],[/^(?:arri )?bkl /,'bkl'],[/^alona mendi /,'alona-mendi'],
  [/^aldapeta maria /,'aldapeta'],[/^eibar saskibaloia /,'eibar'],[/^best bergara saski(?: |$)/,'bergara'],
  [/^antigua luberri /,'luberri'],[/^andraitz /,'andraitz'],[/^(?:15 16 )?debasket /,'debasket'],
  [/^goierri /,'goierri'],[/^ostadar s ?k ?t /,'ostadar'],[/^saski ?axular /,'axular'],
  [/^askatuak (im|if)$/,'askatuak'],[/^easo basket /,'easo'],[/^ibaeta eskola /,'ibaeta']
];
const byUrl=new Map(Object.values(catalog).map(v=>[v.source,v]));
const local=new Map([['lucentum alicante','/img/lucentum.webp'],['basket almeda','/img/home/almeda.webp']]);
const path=item=>'/archivo/escudos/'+item.file;
const originals=new Map(Object.values(catalog).map(item=>[path(item),item.source]));
export const crestSource=file=>originals.get(file)||'';
function source(row,name){
  // En la Easo Kopa se publicó el escudo del organizador en todas las filas.
  const url=String(row.badge||'').replaceAll(' ','%20');
  if(url===catalog.easo.source&&!name.startsWith('easo'))return '';
  return /^https:\/\/(?:imagenes\.feb\.es\/Imagen\.aspx\?i=\d+&ti=1$|www\.afedegi\.com\/baloncesto\/GDA\/images\/Fotosclubes\/baloncesto\/[^/?#]+$)/.test(url)?url:'';
}
export function crestIndex(stages){
  const perStage=new Map(),other=new Map();
  for(const [id,s] of Object.entries(stages)){
    const index=new Map();
    for(const row of s.table||[]){
      if(row.club)continue;
      const name=norm(row.name),url=source(row,name);
      if(!url)continue;
      index.set(name,url);
      other.set(name,!other.has(name)||other.get(name)===url?url:'');
    }
    perStage.set(id,index);
  }
  return (label,stage)=>{
    const name=norm(label);
    if(local.has(name))return local.get(name);
    const url=perStage.get(stage)?.get(name)||other.get(name);
    if(url)return byUrl.has(url)?path(byUrl.get(url)):url;
    const key=namesByClub.get(name)||school.find(([rule])=>rule.test(name))?.[1];
    return key?path(catalog[key]):'';
  };
}
