import {createCipheriv,createDecipheriv,randomBytes,createHash} from 'node:crypto';
import {gzipSync,gunzipSync} from 'node:zlib';

// Formato v1. Solo datos del club y referencias a objetos, sin sesiones, códigos o claves.
const header=Buffer.from('OINTXE01');
export const tables=['club_calendar','club_reports','club_sheet_checks','club_player_links','club_news',
  'club_versions','club_grants','club_objects','club_media','club_files'];
export const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const maxBytes=48*1024*1024;

export function seal(plain,key){
  const iv=randomBytes(12);
  const cipher=createCipheriv('aes-256-gcm',key,iv);
  cipher.setAAD(header);
  const bytes=Buffer.from(JSON.stringify(plain));
  if(bytes.length>maxBytes)throw Error('size');
  return Buffer.concat([header,iv,cipher.update(gzipSync(bytes)),cipher.final(),cipher.getAuthTag()]);
}

export function unpack(bytes,key){
  if(!bytes.subarray(0,8).equals(header))throw Error('version');
  const cipher=createDecipheriv('aes-256-gcm',key,bytes.subarray(8,20));
  cipher.setAAD(header);
  cipher.setAuthTag(bytes.subarray(-16));
  const compressed=Buffer.concat([cipher.update(bytes.subarray(20,-16)),cipher.final()]);
  const result=JSON.parse(gunzipSync(compressed,{maxOutputLength:maxBytes}).toString());
  if(result.version!==1||!result.rows?.club_calendar?.length||
    !tables.every(name=>Array.isArray(result.rows[name])))throw Error('format');
  return result;
}

export async function makeBackup(sql){
  const {key,payload}=await sql.begin('isolation level repeatable read read only',async db=>{
    const [{material:key}]=await db`SELECT material FROM continuity.recovery WHERE id=1`;
    const rows={};
    for(const name of tables){
      const [{records}]=await db`SELECT coalesce(jsonb_agg(to_jsonb(t)),'[]'::jsonb) AS records
        FROM ${db(name)} t`;
      rows[name]=records;
    }
    return {key,payload:{version:1,date:new Date().toISOString(),rows}};
  });
  const bytes=seal(payload,key);
  const verified=unpack(bytes,key);
  if(!tables.every(t=>verified.rows[t].length===payload.rows[t].length))throw Error('verification');
  return new Response(bytes,{headers:{'Content-Type':'application/octet-stream',
    'Cache-Control':'private, no-store','X-Backup-SHA256':digest(bytes)}});
}

// Operación solo para una base vacía, sin sesiones ni credenciales. Cualquier error revierte el lote.
export async function restoreEmpty(sql,payload){
  return sql.begin(async db=>{
    for(const name of tables){
      await db`LOCK TABLE ${db(name)} IN EXCLUSIVE MODE`;
      const used=await db`SELECT 1 FROM ${db(name)} LIMIT 1`;
      if(used.length)throw Error('La base de destino contiene datos');
    }
    for(const name of tables){
      const result=await db`INSERT INTO ${db(name)} SELECT * FROM jsonb_populate_recordset(
        NULL::${db(name)},${db.json(payload.rows[name])}::jsonb)`;
      if(result.count!==payload.rows[name].length)throw Error('Recuento incorrecto');
    }
  });
}
