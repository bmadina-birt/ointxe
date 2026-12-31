export const madrid = () => new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Madrid'}).format(new Date());
export const date = iso => new Date(iso+'T12:00:00Z');
export const iso = d => d.toISOString().slice(0,10);
export const add = (day,n) => iso(new Date(+date(day)+n*86400000));
export const monday = day => add(day,-((date(day).getUTCDay()+6)%7));
export const title=name=>String(name||'').toLowerCase().replace(/(^|[ -/.])\p{L}/gu,s=>s.toUpperCase()).replace(/\b(Cd|Cb|Isb|Jma|Skt|Lks|Ue|Ehu|Urb|Bkl|Upv|Jko|Ez|Uz|Ask|Sbt|Lbk|Cbf|Gdko|Ek|Cbc|Ira|Aab|Kft|Acb|Sbc|Gbc|Ska)\b/g,s=>s.toUpperCase());
export const norm = s => String(s||'').trim().normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[\W_]+/g,' ').trim();
export const involves = (g,id) => g.homeId===id || g.awayId===id;
export const ours = g => g.homeId||g.awayId;
export const points = (g,id) => g.homeId===id ? g.score : [...g.score].reverse();
export const record = (games,id) => {
  const finals=games.filter(g=>!g.friendly&&g.score&&involves(g,id));
  let won=0, lost=0, pf=0, pa=0;
  const form=finals.map(g=>{
    const [a,b]=points(g,id);
    pf+=a;pa+=b;
    if(a>b){won++;return 'w';}
    if(a<b){lost++;return 'l';}
    return 'd';
  });
  return {won,lost,pf,pa,form,n:finals.length};
};
// Un dorsal solo identifica a alguien dentro de un partido.
export const shirtOnly=p=>/^#\s*\d+$/.test(String(p.name??'').trim());

export function unassigned(reports) {
  return reports.flatMap(r=>r.players.filter(p=>p.played!==false&&shirtOnly(p)).map(p=>({...p,id:r.id})));
}

export function playerStats(reports) {
  const rows=new Map();
  for(const sheet of reports) for(const p of sheet.players) {
    if(p.played===false||shirtOnly(p)) continue;
    const id=norm(p.name);
    const row=rows.get(id)||{name:p.name,known:{},pj:0,points:0,fouls:0,free_throws:0,twos:0,threes:0,started:0,max:0};
    row.pj++;
    row.max=Math.max(row.max,p.points);
    for(const k of ['points','fouls','twos','free_throws','threes','started']) {
      if(p[k]!=null) {
        const part=row.known[k]??={count:0,sum:0};
        part.count++;part.sum+=Number(p[k]);
      }
      row[k]=row[k]==null||p[k]==null?null:row[k]+Number(p[k]);
    }
    row.avg=row.points/row.pj;
    rows.set(id,row);
  }
  return [...rows.values()].sort((a,b)=>b.points-a.points||b.avg-a.avg);
}
const madridHour=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Madrid',hour:'2-digit',hourCycle:'h23'});
function toUTC(g) {
  const input=g.day+'T'+g.hour+':00Z';
  const d=new Date(input);
  const localHour=+madridHour.format(d);
  return new Date(+d-((localHour-d.getUTCHours()+24)%24)*3600000);
}
export function ics(games,site,updated='') {
  const clean=s=>String(s).replace(/\\/g,'\\\\').replace(/\r\n?|\n/g,'\\n').replace(/([,;])/g,'\\$1');
  const stamp=d=>d.toISOString().replaceAll(/[-:]/g,'').slice(0,15)+'Z';
  const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Ointxe//Saskibaloia//ES','CALSCALE:GREGORIAN'];
  const at=updated?new Date(updated):new Date();
  const version=stamp(at);
  if(updated)lines.push('X-WR-CALNAME:Ointxe','REFRESH-INTERVAL;VALUE=DURATION:PT6H','X-PUBLISHED-TTL:PT6H');
  for(const g of games) {
    if(!/^[a-zA-Z0-9-]+$/.test(g.id)||!/^\d{4}-\d\d-\d\d$/.test(g.day))continue;
    const off=g.archived||['postponed','cancelled','suspended'].includes(g.status);
    const timed=/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(g.hour)&&g.status!=='pending';
    if(off?!updated:!timed||!g.venue?.trim())continue;
    const start=timed?toUTC(g):null;
    lines.push('BEGIN:VEVENT','UID:'+g.id+'@ointxe-arrasate','DTSTAMP:'+version);
    if(updated){
      lines.push('LAST-MODIFIED:'+version,'SEQUENCE:'+Math.floor(+at/1000),'STATUS:'+(off?'CANCELLED':'CONFIRMED'));
    }
    // Si la federación retira la hora, cancelar con el mismo UID sin inventar una hora.
    if(start)lines.push('DTSTART:'+stamp(start),'DTEND:'+stamp(new Date(+start+7200000)));
    else lines.push('DTSTART;VALUE=DATE:'+g.day.replaceAll('-',''));
    lines.push('SUMMARY:'+(g.friendly?'Amistoso / Lagunartekoa · ':'')+clean(g.home+' – '+g.away),
      'LOCATION:'+clean([g.venue,g.town].filter(Boolean).join(', ')),'URL:'+site+'/#partido/'+g.id,'END:VEVENT');
  }
  return lines.concat('END:VCALENDAR','').map(line=>{
    let length=0, out='';
    for(const c of line) {
      const code=c.codePointAt(0);
      const n=code<128?1:code<2048?2:code<65536?3:4;
      if(length+n>75) {out+='\r\n ';length=1;}
      out+=c;length+=n;
    }
    return out;
  }).join('\r\n');
}
