import {changeNews,publishedFeed,madridTime} from '../news.mjs';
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
  const [row]=await sql`SELECT id,revision,draft,live,archived FROM club_news WHERE id=${id}`;
  let value;
  try{
    value=changeNews(row||initialNews().find(r=>r.id===id),command,calendar,madridTime());
  }catch(e){return {status:e.message==='conflict'?409:422,error:e.message};}
  const draft=value.draft?sql.json(value.draft):null,live=value.live?sql.json(value.live):null;
  // La condición sobre la revisión se comprueba en la propia escritura atómica.
  const updated=command.revision===0?
    await sql`INSERT INTO club_news (id,revision,draft,live,archived)
      VALUES (${id},1,${draft},${live},${value.archived})
      ON CONFLICT DO NOTHING RETURNING updated_at AS updated`:
    await sql`UPDATE club_news SET revision=revision+1,draft=${draft},live=${live},
      archived=${value.archived},updated_at=now() WHERE id=${id} AND revision=${command.revision}
      RETURNING updated_at AS updated`;
  if(!updated.length)return {status:409,error:'conflict'};
  return {row:{...value,...updated[0]}};
}
