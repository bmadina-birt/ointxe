// En una hoja de tanteo, la diferencia entre dos acumulados da el valor de la canasta.
// También se usa en el servidor. No asociamos dorsales a nombres automáticamente.
export function scoreRows(plays,goal){
  if(!Number.isInteger(goal)||goal<1||goal>200||!Array.isArray(plays)||!plays.length||plays.length>goal)return null;
  const rows=new Map();
  let previous=0;
  for(const play of plays){
    if(!Array.isArray(play)||play.length!==2)return null;
    const [number,total]=play, delta=total-previous;
    if(typeof number!=='string'||!/^\d{1,3}$/.test(number)||!Number.isInteger(total)||delta<1||delta>3||total>goal)return null;
    const player=rows.get(number)||{number,name:'#'+number,played:true,started:null,points:0,
      free_throws:0,twos:0,threes:0,fouls:null};
    player.points+=delta;
    player[['','free_throws','twos','threes'][delta]]++;
    rows.set(number,player);
    previous=total;
  }
  return previous===goal&&rows.size<=18?[...rows.values()].sort((a,b)=>Number(a.number)-Number(b.number)):null;
}

export function parsePlays(text){
  return text.trim().split(/[\s,;]+/).map(token=>{
    const matched=/^(\d{1,3})\/(\d{1,3})$/.exec(token);
    return matched?[matched[1],Number(matched[2])]:null;
  });
}

export function validBands(bands){
  return Array.isArray(bands)&&bands.length===2&&bands.every(track=>Array.isArray(track)&&track.length===28&&
    track.every(pair=>Array.isArray(pair)&&pair.length===2&&pair.every(n=>Number.isInteger(n)&&n>=3000&&n<=9950)&&
      pair[1]-pair[0]>=100&&pair[1]-pair[0]<=950));
}

// Solo se importan coordenadas y parejas de números. No se admiten nombres ni imágenes.
export function cleanGuide(guide,goal,photo){
  const bands=photo&&validBands(guide?.bands)?guide.bands:[];
  const marks=scoreRows(guide?.marks,goal)?guide.marks:[];
  return bands.length||marks.length?{bands,marks}:null;
}

export function paper(check){
  return ['photo','scan'].includes(check?.status)&&
    /^https:\/\/www\.afedegi\.com\/baloncesto\/uploads\/actas\/baloncesto\//.test(check.source);
}
