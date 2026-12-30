// Formatos transportables entre el navegador, el lector y el almacén privado.
export const maxSheet=8*1024*1024;
export const isGame=id=>/^(?:gisaski|bb|feb)-[1-9]\d{1,9}$/.test(id);
export function format(bytes){
  if(bytes.length<32||bytes.length>maxSheet)return '';
  const starts=prefix=>prefix.every((v,i)=>bytes[i]===v);
  if(starts([37,80,68,70,45]))return 'pdf';
  if(starts([255,216,255]))return 'jpg';
  if(starts([137,80,78,71,13,10,26,10]))return 'png';
  return '';
}
export async function fingerprint(bytes){
  const sha=await crypto.subtle.digest('SHA-256',bytes);
  return Array.from(new Uint8Array(sha),b=>b.toString(16).padStart(2,'0')).join('');
}

// Solo se admite el archivo publicado con ese número o la ficha pública del partido.
// Nunca una URL firmada del proveedor, una clave de R2 ni una dirección introducida en el panel.
export function official(id,ref){
  if(!isGame(id)||typeof ref!=='string')return '';
  const name=/^([LC])(\d{2,10})\.(?:pdf|jpe?g|png)$/i.exec(ref);
  if(name&&id==='gisaski-'+name[2])return 'https://www.afedegi.com/baloncesto/uploads/actas/baloncesto/'+ref;
  if(!id.startsWith('feb-')&&/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(ref))
    return 'https://basketbasko.com/es/match/?matchcalluuid='+ref;
  return '';
}
