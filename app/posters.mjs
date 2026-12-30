import {madrid,monday,involves,ours,add,norm} from './domain.mjs';
import {formatDate,localize,weekRange} from './language.mjs';

export const photos={team:'taldea.webp',timeout:'teknika.webp',shot:'agenda-smartlog-2627.webp'};
export const partners=['mu','smartlog','ausolan','arrasate','lana','laboral'];
export const sizes={post:[1080,1350],story:[1080,1920]};
const final=g=>Array.isArray(g.score)&&g.score.length===2&&g.score.every(n=>Number.isInteger(n)&&n>=0);
const pad=n=>String(n).padStart(2,'0');
const cap=s=>s[0].toUpperCase()+s.slice(1);
const dayName=(d,eu)=>cap(formatDate(d,{weekday:'long',day:'numeric',month:'long'},eu));
const title=s=>s.toLowerCase().replace(/(^|[ -/.])\p{L}/gu,m=>m.toUpperCase());

// Evitar duplicados en derbis y distinguir los equipos con nombres comerciales iguales.
export function posterGames(games,{results=false,team='',place='',week='',match=''}={}) {
  const end=week&&add(week,6);
  return games.filter(g=>(!results||final(g))&&(!match||g.id===match)&&
    (!week||g.day>=week&&g.day<=end)&&(!team||involves(g,team))&&
    (!place||!!g[place+'Id']&&(!team||g[place+'Id']===team)))
    .sort((a,b)=>a.day.localeCompare(b.day)||(a.hour||'99').localeCompare(b.hour||'99'));
}

export function posterWeeks(games,options) {
  const list=posterGames(games,{...options,week:'',match:''});
  return [...new Set(list.map(g=>monday(g.day)))];
}

export function defaultWeek(weeks,results,today=madrid()) {
  const from=monday(today);
  return results?weeks.filter(d=>d<=from).at(-1)||weeks[0]:weeks.find(d=>d>=from)||weeks.at(-1);
}

// Conservar días completos siempre que no deje imágenes casi vacías.
export function paginate(rows,limit=6) {
  const pages=[];
  let i=0;
  while(i<rows.length){
    const count=rows.length-i,pagesLeft=Math.ceil(count/limit);
    let take=Math.ceil(count/pagesLeft);
    if(pagesLeft>1) {
      const min=Math.max(3,count-limit*(pagesLeft-1));
      const max=Math.min(limit,count-3*(pagesLeft-1));
      const breaks=[];
      for(let j=min;j<=max;j++)if(rows[i+j-1].day!==rows[i+j].day)breaks.push(j);
      if(breaks.length)take=breaks.sort((a,b)=>Math.abs(a-take)-Math.abs(b-take))[0];
    }
    pages.push(rows.slice(i,i+take));
    i+=take;
  }
  return pages;
}

function venue(g,eu) {
  const hall=(g.venue||'').trim().replace(/\s+\((Guip[uú]zcoa|Bizkaia|Vizcaya|Álava|Gipuzkoa)\)$/i,'')
    .replace(/ Alicante\/Alacant \(Alicante\)$/i,'').replace(/^pol\.\s*/i,'')
    .replace(/IBARRA KIROLDEGIA Aretxabaleta/i,'Ibarra Kiroldegia · Aretxabaleta');
  return [title(hall),title(g.town||'')].filter(Boolean).join(' · ')||(eu?'Kantxa zehazteke':'Pista por confirmar');
}

function gameInfo(g,teams,eu,results,team) {
  const t=(es,eus)=>eu?eus:es;
  const status={
    postponed:t('Aplazado','Atzeratuta'),cancelled:t('Cancelado','Bertan behera'),
    suspended:t('Suspendido','Etenda'),pending:t('Por confirmar','Zehazteke')
  }[g.status];
  const time=status||g.hour||t('Por confirmar','Zehazteke');
  const when=dayName(g.day,eu);
  const category=(g.friendly?localize(g.round,eu)+' · ':'')+localize(teams[team||ours(g)]?.category||'',eu);
  const court=status&&!g.venue&&!g.town?'':venue(g,eu);
  const home=g.home.toUpperCase(),away=g.away.toUpperCase();
  const local=g.homeId&&g.awayId?t('Derbi','Derbia'):g.homeId?t('En casa','Etxean'):t('Fuera','Kanpoan');
  const score=results?g.score:null;
  return {id:g.id,day:g.day,when,weekday:when.split(',')[0],time,home,away,score,local,
    category,court,round:localize(g.round||'',eu),flag:!!status||!g.hour,
    isHome:!!g.homeId,isAway:!!g.awayId,
    line:[results?`${home}  ${score[0]}–${score[1]}  ${away}`:`${time} · ${home} – ${away}`,
      [category,!results&&court].filter(Boolean).join(' · ')].join('\n')};
}

export function posterPlan(data,options={}) {
  const {results=false,place='',team='',match='',eu=true,format='post',sponsors=true,photo='auto'}=options;
  const games=posterGames(data.games,options);
  if(!games.length)return null;
  const rows=games.map(g=>gameInfo(g,data.teams,eu,results,team));
  const pages=paginate(rows);
  const t=(es,eus)=>eu?eus:es;
  const heading=results?t('Resultados','Emaitzak'):t('Partidos','Partidak');
  const scope=place==='home'?t('En casa','Etxean'):place==='away'?t('Fuera','Kanpoan'):'';
  const single=rows.length===1;
  const chosen=photo!=='auto'?photo:single&&games[0].id.startsWith('feb-')?'shot':results?'timeout':'team';
  const assets={logo:'/img/ointxe.png'};
  if(Object.hasOwn(photos,chosen))assets.photo='/img/'+photos[chosen];
  const logos=data.sponsorLogos?.map((_,i)=>'logo'+i)??partners;
  if(sponsors)logos.forEach((id,i)=>{assets[id]=data.sponsorLogos?.[i]??'/img/partners/'+id+'.png';});
  const from=monday(rows[0].day);
  const span=weekRange(from,eu);
  const describe=list=>list.map((r,j)=>
    (list[j-1]?.day!==r.day?r.when.toUpperCase()+'\n':'')+r.line).join('\n\n');
  const texts=pages.map(describe);
  const caption=[['🏀 OINTXE',heading,scope].filter(Boolean).join(' · '),describe(rows),'Aupa Ointxe! 💜'].join('\n\n');
  const slug=[results?'emaitzak':'partidak',single?rows[0].day:from,match||team,place,eu?'eu':'es',format]
    .filter(Boolean).map(s=>norm(s).replaceAll(' ','-')).join('-');
  const file='Ointxe-'+slug;
  return {width:sizes[format][0],height:sizes[format][1],results,format,sponsors:sponsors&&logos.length>0,logos,eu,span,heading,scope,single,photo:chosen,
    season:data.season,assets,pages,rows,caption,texts,file,png:i=>file+(pages.length>1?'-'+pad(i+1):'')+'.png'};
}
