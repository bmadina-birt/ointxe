
const ink='#201335',purple='#6322bc',dark='#260d49',turquoise='#8dc3d9',white='#ffffff';
const two=n=>String(n).padStart(2,'0');
const up=s=>s.toUpperCase();

// Un único dibujo para el lienzo de la vista previa y el PNG a tamaño completo.
export function drawPoster(c,p,assets,index=0) {
  const {height:H,width:W,eu,results,scope,single,season}=p;
  const rows=p.pages[index],story=p.format==='story';
  const t=(es,eus)=>eu?eus:es;
  const top=story?165:0,bottom=H-(story?220:0);
  const band=bottom-(p.sponsors?115:0);
  const edge=54;
  const block=(x,y,w,h,fill)=>{c.fillStyle=fill;c.fillRect(x,y,w,h);};
  function path(points,fill) {
    c.beginPath();
    for(const [x,y] of points)c.lineTo(x,y);
    c.closePath();
    c.fillStyle=fill;c.fill();
  }
  function gradient(x1,y1,x2,y2,stops) {
    const g=c.createLinearGradient(x1,y1,x2,y2);
    for(const [pos,color] of stops)g.addColorStop(pos,color);
    return g;
  }
  // Centrar según la altura de las mayúsculas sin depender de la línea base del sistema.
  function text(s,x,y,size,color=white,width=W-2*edge,align='left',weight=0) {
    c.fillStyle=color;
    c.font=`${weight||800} ${size}px ${weight?'Inter':'Barlow'}`;
    c.textAlign=align;
    c.textBaseline='alphabetic';
    c.fillText(s,x,y+c.measureText('H').actualBoundingBoxAscent/2,width);
  }
  function slash(x,y,height,width,color,offset=height*.28) {
    path([[x,y],[x+width,y],[x+width-offset,y+height],[x-offset,y+height]],color);
  }
  function court(x,y,r,stroke,color) {
    c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.strokeStyle=color;c.lineWidth=stroke;c.stroke();
  }
  function crest(x,y,w) {
    const img=assets.logo;
    c.drawImage(img,x-w*.28,y-w*.17,w*1.5,w*1.5*img.height/img.width);
  }
  function photo(y) {
    block(0,0,W,y,gradient(0,0,W,y,[[0,'#2c095a'],[.7,'#7622d6'],[1,'#461286']]));
    c.save();
    c.beginPath();c.rect(0,0,W,y);c.clip();
    if(assets.photo) {
      const img=assets.photo;
      const shot=p.photo==='shot';
      const w=Math.max(shot?(single?880:722):950,y*img.width/img.height);
      const h=w*img.height/img.width;
      const dy=shot?Math.min(0,top+(y-top)*.43-h*.33):(y-h)*(p.photo==='timeout' ? .06 : .47);
      const dx=p.photo==='custom'?Math.min(W-w,760-w/2):W-w;
      c.drawImage(img,dx,dy,w,h);
      block(0,0,W,y,gradient(0,0,W,0,[[0,'#27094a'],[.24,'#431070'],[.45,'#58129ae8'],[.69,'#6414a442'],[1,'#46106108']]));
      block(0,0,W,y,gradient(0,0,0,y,[[0,'#14063348'],[.53,'#280f4406'],[1,'#24073fb8']]));
    }else{
      court(936,y*.66,262,32,'#ffffff22');
      court(936,y*.66,130,6,'#ffffff30');
      slash(1000,0,y,85,'#ffffff13');
    }
    court(-140,y*.1,525,2,'#ffffff22');
    court(-140,y*.1,562,2,'#ffffff20');
    slash(554,0,y,78,'#ac6bff1d');
    for(let i=0;i<3;i++) slash(1027+i*26,0,top+69,12,i===2?turquoise:'#ffffffba');
    c.restore();
  }
  function footer(y) {
    block(0,y,W,H-y,dark);
    const center=(y+band)/2;
    for(let i=0;i<3;i++)slash(64+i*16,center-13,26,9,i===0?turquoise:'#9850f5');
    text('AUPA OINTXE!',124,center,32,white);
    text('OINTXE.EUS',W-edge,center,23,white,230,'right',750);
    if(p.pages.length>1){
      const size=32;
      const width=p.pages.length*size+50;
      text(two(index+1),540-width/2-5,center,27,turquoise,48,'right');
      for(let i=0;i<p.pages.length;i++)block(540-(width-50)/2+i*size,center-3,size-6,6,i===index?turquoise:'#ffffff59');
      text(two(p.pages.length),540+width/2,center,27,white,48);
    }
    if(!p.sponsors)return;
    block(0,band,W,bottom-band,white);
    const col=(W-66)/p.logos.length;
    p.logos.forEach((key,i)=>{
      const img=assets[key],w=Math.min(col-4,94*img.width/img.height),h=w*img.height/img.width;
      c.drawImage(img,33+i*col+(col-w)/2,band+(bottom-band-h)/2,w,h);
    });
    if(story){
      block(0,bottom,W,H-bottom,purple);
      court(-300,H+85,695,3,'#ffffff26');
      for(let i=0;i<3;i++)slash(961+i*52,bottom,H-bottom,28,'#ffffff16');
    }
  }

  function fixture(r) {
    const end=band-73;
    const seam=top+(end-top)*.608;
    photo(seam+55);
    path([[0,seam+28],[W,seam-50],[W,end],[0,end]],gradient(0,seam,W,end,[[0,'#3b0e72'],[1,'#6623c9']]));
    path([[0,seam+26],[743,seam-28],[735,seam-10],[0,seam+42]],turquoise);
    path([[770,seam-30],[W,seam-52],[W,seam-36],[760,seam-13]],'#9e5aff');
    court(1144,end+75,365,2,'#ffffff30');
    court(1144,end+75,320,2,'#ffffff21');
    crest(edge,top+40,136);
    text(season,edge+173,top+95,26,white,165,'left',750);
    const headline=results?t(['FINAL','DEL PARTIDO'],['AZKEN','EMAITZA']):t(['DÍA DE','PARTIDO'],['PARTIDA','EGUNA']);
    const mid=top+(seam-top)*.515;
    const font=story?169:153;
    text(headline[0],edge-4,mid-font*.412,font,white,581);
    text(headline[1],edge-4,mid+font*.412,font,turquoise,581);
    text(up(r.when),edge,seam-159,35,white,636,'left',800);
    text(up(results?r.local:r.time),edge-2,seam-68,results?81:111,white,620);
    const pitch=end-seam;
    const label=[r.category,r.round].filter(Boolean).join('   /   ');
    text(up(label),edge,seam+pitch*.188,27,turquoise,W-2*edge,'left',750);
    const scores=!!r.score;
    const maxName=scores?757:W-2*edge;
    const namesize=Math.min(106,pitch*.224);
    const pair=(name,at,side)=>{
      const y=seam+pitch*at;
      const club=side?r.isAway:r.isHome;
      text(name,edge-2,y,namesize,club?white:'#e5ceff',maxName);
      if(scores)text(String(r.score[side]),W-edge,y,namesize,club?turquoise:white,170,'right');
    };
    pair(r.home,.391,0);
    block(edge,seam+pitch*.511,W-2*edge,2,'#ffffff45');
    pair(r.away,.63,1);
    const context=results?r.court:[r.local,r.court].filter(Boolean).join('   /   ');
    slash(63,seam+pitch*.865-16,32,10,turquoise);
    text(context,85,seam+pitch*.865,33,white,W-edge-85,'left',650);
    footer(end);
  }

  function calendar() {
    const end=band-72;
    const sameDay=rows[0].day===rows.at(-1).day;
    const header=top+(story?458:365)+Math.min(3,6-rows.length)*23;
    const row=(end-header-24)/rows.length;
    photo(header);
    crest(edge,top+31,110);
    text(season,edge+143,top+78,25,white,130,'left',750);
    if(scope){
      slash(365,top+55,47,215,turquoise);
      text(up(scope),466,top+78,27,ink,180,'center',850);
    }
    const heading=up(p.heading);
    text(heading,edge-3,top+(header-top)*.562,story?162:142,white,results?710:610);
    const date=up(sameDay?rows[0].when:p.span);
    slash(65,header-91,36,12,turquoise);
    text(date,92,header-73,33,turquoise,729,'left',800);
    if(p.pages.length>1){
      slash(937,header-107,107,185,purple);
      text(two(index+1),959,header-56,55,white,85,'center');
      text('/ '+two(p.pages.length),1032,header-49,31,white,66,'center');
    }
    block(0,header-9,W,9,turquoise);
    block(0,header,W,end-header,white);
    const scale=Math.min(1.24,row/150);
    rows.forEach((r,i)=>{
      const y=header+12+row*(i+.5);
      if(i)block(edge,y-row/2,W-2*edge,2,'#e1dbea');
      const marker=up(sameDay?r.local:r.weekday+' '+Number(r.day.slice(-2)));
      const x=results?133:132;
      const max=results?196:202;
      const offset=results?274:268;
      const span=W-offset-edge;
      text(marker,x,y-35*scale,21*scale,purple,max,'center',800);
      text(results?r.score.join('–'):up(r.time),x,y+12*scale,(r.flag&&!results?39:62)*scale,results?purple:r.flag?'#a33709':ink,max,'center');
      block(offset-30,y-47*scale,2,94*scale,'#e7e1ef');
      const nameSize=(results?45:39)*scale;
      const labelY=results?-47:-56;
      text(r.category,offset,y+labelY*scale,22*scale,'#604e75',span,'left',650);
      const pair=(name,club,dy)=>{
        text(name,offset-1,y+dy*scale,nameSize,club?purple:ink,span);
      };
      pair(r.home,r.isHome,results?-3:-19);
      pair(r.away,r.isAway,results?40:18);
      if(!results&&r.court)text(r.court,offset,y+52*scale,22*scale,'#604e75',span,'left',550);
    });
    footer(end);
  }
  c.save();
  block(0,0,W,H,dark);
  if(single)fixture(rows[0]);else calendar();
  c.restore();
}
