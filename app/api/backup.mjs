import {createCipheriv,createDecipheriv,randomBytes,createHash} from 'node:crypto';
import {gzipSync,gunzipSync} from 'node:zlib';
import {club} from './sport.mjs';

// El sobre cifrado no cambia. El contenido tiene versión y orden de recuperación por claves foráneas.
const header=Buffer.from('OINTXE01');
const portal=['club_news','club_versions','club_grants','club_objects','club_media','club_files'];
const old=['club_calendar','club_reports','club_sheet_checks','club_player_links',...portal];
const sport=['clubs','seasons','teams','competitions','rules','stages','entries','standings','standing_totals',
  'games','team_games','reports','periods','sheet_checks','players','roster','identity_versions','player_links',
  'player_game_stats','box_scores','friendlies'].map(name=>'sport.'+name);
export const tablesFor=version=>{
  if(version===2)return [...sport,...portal];
  if(version===1)return old;
  throw Error('version');
};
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
  // Los sobres v2 anteriores a la migración 09 no incluían los amistosos.
  if(result.version===2&&result.rows&&!Object.hasOwn(result.rows,'sport.friendlies'))result.rows['sport.friendlies']=[];
  if(!result.rows?.[result.version===1?'club_calendar':'sport.seasons']?.length||
    !tablesFor(result.version).every(name=>Array.isArray(result.rows[name]))||
    result.version===2&&sport.some(name=>result.rows[name].some(row=>row.club_id!==club)))throw Error('format');
  return result;
}

export async function makeBackup(sql,version=2){
  const tables=tablesFor(version);
  const {key,payload}=await sql.begin('isolation level repeatable read read only',async db=>{
    const [{material:key}]=await db`SELECT material FROM continuity.recovery WHERE id=1`;
    const rows={};
    for(const name of tables){
      const filter=sport.includes(name)?db`WHERE t.club_id=${club}`:db``;
      const [{records}]=await db`SELECT coalesce(jsonb_agg(to_jsonb(t)),'[]'::jsonb) AS records
        FROM ${db(name)} t ${filter}`;
      rows[name]=records;
    }
    return {key,payload:{version,date:new Date().toISOString(),rows}};
  });
  const bytes=seal(payload,key);
  const verified=unpack(bytes,key);
  if(!tables.every(t=>verified.rows[t].length===payload.rows[t].length))throw Error('verification');
  return new Response(bytes,{headers:{'Content-Type':'application/octet-stream',
    'Cache-Control':'private, no-store','X-Backup-SHA256':digest(bytes)}});
}

// Operación solo para una base vacía, sin sesiones ni credenciales. Cualquier error revierte el lote.
export async function restoreEmpty(sql,payload){
  const tables=tablesFor(payload.version);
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
