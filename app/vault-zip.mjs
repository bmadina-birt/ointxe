import {format,fingerprint,maxSheet} from './originals.mjs';

export const zipLimit=40*1024*1024;
const invalid=()=>{throw Error('zip');};
const table=Uint32Array.from({length:256},(_,c)=>{
  for(let i=0;i<8;i++)c=c&1?0xedb88320^(c>>>1):c>>>1;
  return c;
});
function checksum(bytes){
  let n=-1;
  for(const byte of bytes)n=table[(n^byte)&255]^(n>>>8);
  return (n^-1)>>>0;
}

// Directorio central ZIP clásico. Ni rutas del ordenador ni tamaños sin verificar
// llegan al almacén. El límite se aplica también a los bytes realmente inflados.
function directory(buffer){
  if(buffer.byteLength<22||buffer.byteLength>zipLimit)invalid();
  const view=new DataView(buffer);
  const u16=i=>view.getUint16(i,true),u32=i=>view.getUint32(i,true);
  let e=buffer.byteLength-22;
  const min=Math.max(0,e-65535);
  while(e>=min&&(u32(e)!==0x06054b50||e+22+u16(e+20)!==buffer.byteLength))e--;
  if(e<min||u32(e+4)!==0||u16(e+8)!==u16(e+10)||u16(e+10)>150)invalid();
  const start=u32(e+16),entries=[];
  if(start+u32(e+12)!==e)invalid();
  const decode=(i,n)=>new TextDecoder().decode(new Uint8Array(buffer,i,n));
  let pos=start,total=0;
  for(let i=0;i<u16(e+10);i++){
    if(u32(pos)!==0x02014b50||u16(pos+34)!==0)invalid();
    const flags=u16(pos+8),method=u16(pos+10),crc=u32(pos+16),packed=u32(pos+20),size=u32(pos+24);
    const n=u16(pos+28),offset=u32(pos+42);
    if(!n||n>500||flags&~0x080e||![0,8].includes(method)||size>maxSheet||u32(offset)!==0x04034b50||
       u16(offset+6)!==flags||u16(offset+8)!==method||u16(offset+26)!==n)invalid();
    const name=decode(pos+46,n);
    if(name!==decode(offset+30,n)||/^(?:\/|[a-z]:)|[\\\0-\x1f]|(?:^|\/)\.\.?(?:\/|$)/i.test(name))invalid();
    const begin=offset+30+n+u16(offset+28);
    if(begin+packed>start||(!method&&size!==packed))invalid();
    pos+=46+n+u16(pos+30)+u16(pos+32);
    total+=size;
    if(total>64*1024*1024)invalid();
    if(name.endsWith('/')||name.startsWith('__MACOSX/')||/(?:^|\/)(?:\.DS_Store|Thumbs\.db)$/.test(name))continue;
    if(entries.length>=100)invalid();
    entries.push({name,method,crc,size,packed,begin});
  }
  if(pos!==e||!entries.length)invalid();
  return entries;
}

async function unpack(buffer,entry){
  const {size,packed,begin,method,crc}=entry;
  const input=new Uint8Array(buffer,begin,packed);
  let bytes=input;
  if(method===8){
    const reader=new Blob([input]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
    bytes=new Uint8Array(size);
    let offset=0;
    for(;;){
      const {done,value}=await reader.read();
      if(done)break;
      if(offset+value.length>size){await reader.cancel();invalid();}
      bytes.set(value,offset);
      offset+=value.length;
    }
    if(offset!==size)invalid();
  }
  if(checksum(bytes)!==crc)invalid();
  return bytes;
}

export async function inspectZip(file,games){
  if(file.size>zipLimit)invalid();
  const buffer=await file.arrayBuffer(),rows=[];
  for(const entry of directory(buffer)){
    const name=entry.name,base=name.split('/').pop();
    const match=/^(.+)\.(jpe?g|pdf|png)$/i.exec(base);
    if(!match){rows.push({name,invalid:true});continue;}
    const bytes=await unpack(buffer,entry);
    const type=format(bytes);
    if(!type||type!==match[2].toLowerCase().replace('jpeg','jpg')){rows.push({name,invalid:true});continue;}
    const stem=match[1].toLowerCase(),num=/^[lc]?(\d+)$/.exec(stem);
    const ids=games.filter(g=>g.id===stem||num&&g.id==='gisaski-'+num[1]);
    const id=ids.length===1?ids[0].id:'';
    const fixed=/^(?:[lc]\d+|(?:gisaski|bb|feb)-\d+)$/.test(stem);
    rows.push({name,bytes,id,fixed,selected:!!id,hash:await fingerprint(bytes)});
  }
  return rows;
}

export function classify(rows,files){
  const known=new Set(Object.values(files).filter(f=>f.ready).map(f=>f.digest));
  const counts=new Map();
  for(const r of rows)if(r.selected&&r.id&&!r.invalid)
    for(const k of [r.id,r.hash])counts.set(k,(counts.get(k)||0)+1);
  return rows.map(r=>{
    const f=files[r.id];
    if(r.invalid)return 'invalid';
    if(r.saved)return 'saved';
    if(!r.id)return r.fixed?'other':'choose';
    if(f&&f.digest!==r.hash)return 'conflict';
    if(known.has(r.hash))return 'exists';
    if(!r.selected)return 'skip';
    if(counts.get(r.id)>1||counts.get(r.hash)>1)return 'repeat';
    return 'ready';
  });
}
