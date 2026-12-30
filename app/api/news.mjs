import {changeNews,publishedFeed,madridTime,manualNewsId,articlePhotos,uploaded} from '../news.mjs';
import {initialNews} from '../home.mjs';

export async function newsRows(sql,management){
  if(management)return sql`SELECT id, revision, draft, live, archived, updated_at AS updated
    FROM club_news ORDER BY updated_at DESC`;
  const rows=await sql`SELECT id, live, archived FROM club_news
    WHERE live IS NOT NULL OR id IN ('kanpusa-2026','ointxapeldunak') ORDER BY updated_at DESC`;
  return publishedFeed(rows);
}

export async function writeNews(sql,command,calendar){
  const id=command?.article?.id;
  if(typeof id!=='string'||id.length>50)return {status:422,error:'invalid'};
  if(command.action==='delete'){
    // Borrar una noticia de origen haría que reapareciera al cargar los contenidos iniciales.
    const {revision}=command;
    if(!manualNewsId(id)||!Number.isInteger(revision)||revision<1||revision>2147483647)return {status:422,error:'invalid'};
    const [removed]=await sql`DELETE FROM club_news WHERE id=${id} AND revision=${revision} RETURNING id`;
    return removed?{deleted:removed.id}:{status:409,error:'conflict'};
  }
  const [row]=await sql`SELECT id,revision,draft,live,archived FROM club_news WHERE id=${id}`;
  let value;
  try{
    value=changeNews(row||initialNews().find(r=>r.id===id),command,calendar,madridTime());
  }catch(e){return {status:e.message==='conflict'?409:422,error:e.message};}
  const photos=[...new Set([...articlePhotos(value.draft),...articlePhotos(value.live)])];
  if(!photos.length)return save(sql,value,command.revision);
  return sql.begin(async db=>{
    await lockPhotos(db);
    const files=await db`SELECT id FROM club_media WHERE id IN ${db(photos)}
      UNION SELECT id FROM club_objects WHERE section='news' AND id IN ${db(photos)}`;
    if(files.length!==photos.length)return {status:422,error:'photoMissing'};
    return save(db,value,command.revision);
  });
}

async function save(sql,value,revision){
  const {id}=value;
  const draft=value.draft?sql.json(value.draft):null,live=value.live?sql.json(value.live):null;
  // La condición sobre la revisión se comprueba en la propia escritura atómica.
  const updated=revision===0?
    await sql`INSERT INTO club_news (id,revision,draft,live,archived)
      VALUES (${id},1,${draft},${live},${value.archived})
      ON CONFLICT DO NOTHING RETURNING updated_at AS updated`:
    await sql`UPDATE club_news SET revision=revision+1,draft=${draft},live=${live},
      archived=${value.archived},updated_at=now() WHERE id=${id} AND revision=${revision}
      RETURNING updated_at AS updated`;
  if(!updated.length)return {status:409,error:'conflict'};
  return {row:{...value,...updated[0]}};
}

// Serializa la reserva de un borrado con los guardados desde editores abiertos en otras pestañas.
const lockPhotos=db=>db`SELECT pg_advisory_xact_lock(62117,hashtext('news'))`;

export async function listNewsPhotos(sql){
  return sql`SELECT id,octet_length(image) AS size,created_at AS added,false AS pending FROM club_media
    UNION ALL SELECT id,size,uploaded_at,section='news-deleting' FROM club_objects
    WHERE section IN ('news','news-deleting') ORDER BY added DESC,id`;
}

export async function removeNewsPhoto(sql,id,storage){
  if(!uploaded(id))return {status:422,error:'invalid'};
  if(storage==='r2-removed'){
    // R2 ya ha confirmado el borrado. Una segunda confirmación es inocua.
    await sql`DELETE FROM club_objects WHERE section='news-deleting' AND id=${id}`;
    return {deleted:id};
  }
  return sql.begin(async db=>{
    await lockPhotos(db);
    const used=await db`SELECT 1 FROM club_news WHERE draft->>'photo'=${id} OR live->>'photo'=${id}
      OR (draft->'gallery') ? ${id} OR (live->'gallery') ? ${id} LIMIT 1`;
    if(used.length)return {status:409,error:'inUse'};
    const [old]=await db`DELETE FROM club_media WHERE id=${id} RETURNING id`;
    if(old)return {deleted:id};
    if(storage!=='r2')return {status:503,error:'storage'};
    // El objeto deja de poder leerse o asignarse. La reserva persiste si falla R2.
    const [file]=await db`UPDATE club_objects SET section='news-deleting'
      WHERE section IN ('news','news-deleting') AND id=${id} RETURNING id`;
    return file?{pending:id}:{status:404,error:'missing'};
  });
}
