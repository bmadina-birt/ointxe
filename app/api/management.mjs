import {randomUUID} from 'node:crypto';
import {checkPage,fields,filePattern} from '../club-fields.mjs';
import {madridTime,validTime} from '../news.mjs';
import {changeGrant,grants,teamSummary} from './permissions.mjs';
import {registerObject,reference} from './objects.mjs';

const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};
const reply=(value,status=200)=>Response.json(value,{status,headers});
const error=(status,reason='invalid')=>reply({error:reason},status);
const deny=()=>error(403,'access');
const can=(p,key)=>Object.hasOwn(fields,key)&&p.sections?.includes(key);
const pdfLimit=8*1024*1024;
const pageLimit=320000;

function publicPage(page,now){
  const copy={...page};
  if(page.products)copy.products=page.products.filter(p=>p.availability!=='hidden');
  if(page.partners)copy.partners=page.partners.filter(p=>p.active);
  if('open' in page&&(!page.open||page.until&&page.until<now)){
    copy.open=false;
    copy.registration='';
  }
  return copy;
}

// Se evalúa al leer, incluso si nadie abrió la web en el minuto de publicación.
export async function publishedPages(db,now=madridTime()){
  const rows=await db`SELECT DISTINCT ON (section,future) section,page,starts
    FROM (SELECT section,page,starts,revision,starts>${now} AS future
      FROM club_versions WHERE action='publish' AND NOT cancelled) AS editions
    ORDER BY section,future,revision DESC`;
  const pages={},dates=[];
  for(const {section,page,starts} of rows){
    if(starts>now){dates.push(starts);continue;}
    pages[section]=publicPage(page,now);
    if(page.open&&page.until>=now)dates.push(new Date(Date.parse(page.until+'Z')+60000).toISOString().slice(0,16));
  }
  return {pages,next:dates.sort()[0]||''};
}

export async function overview(db,account,now=madridTime()){
  if(!account.sections.length)return [];
  return db`SELECT section,max(revision) AS revision,max(saved_at) AS saved,
    max(revision) FILTER (WHERE action='publish' AND NOT cancelled AND starts<=${now}) AS live,
    max(starts) FILTER (WHERE action='publish' AND NOT cancelled AND starts>${now}) AS scheduled,
    (array_agg(action ORDER BY revision DESC))[1] AS action
    FROM club_versions WHERE section IN ${db(account.sections)} GROUP BY section`;
}
async function edition(db,key,revision){
  const rows=await db`SELECT revision,action,starts,cancelled,author,saved_at AS saved,
    CASE WHEN revision=COALESCE(${revision||null}::int,max(revision) OVER()) THEN page END AS page
    FROM club_versions WHERE section=${key} ORDER BY revision DESC`;
  const row=rows.find(p=>p.page);
  if(!row&&revision)return error(404);
  return reply({revision:rows[0]?.revision||0,page:row?.page||null,
    versions:rows.map(({page,...metadata})=>metadata)});
}

export async function writePage(sql,account,key,cmd,now=madridTime()){
  if(!can(account,key))return deny();
  const {revision,action,page,starts=''}=cmd||{};
  if(!Number.isSafeInteger(revision)||revision<0||!['publish','draft','cancel'].includes(action))return error(422);
  if(typeof starts!=='string'||!validTime(starts)||starts&&(action!=='publish'||starts<now))return error(422,'date');
  const {refs,error:issue}=checkPage(key,page,action==='publish');
  if(issue)return reply({error:'fields',...issue},422);
  return sql.begin(async db=>{
    // Serializar por sección también protege la primera revisión y la cancelación.
    await db`SELECT pg_advisory_xact_lock(62117,hashtext(${key}))`;
    const [last]=await db`SELECT revision FROM club_versions WHERE section=${key} ORDER BY revision DESC LIMIT 1`;
    if((last?.revision||0)!==revision)return error(409,'conflict');
    if(refs.length){
      const ids=await db`SELECT id FROM club_files WHERE section=${key} AND id IN ${db(refs)}
        UNION SELECT id FROM club_objects WHERE section=${key} AND id IN ${db(refs)}`;
      if(ids.length!==refs.length)return error(422,'file');
    }
    if(action!=='draft'){
      const changed=await db`UPDATE club_versions SET cancelled=true WHERE section=${key} AND action='publish'
        AND NOT cancelled AND starts>${now} RETURNING revision`;
      if(action==='cancel'&&!changed.length)return error(409,'conflict');
    }
    await db`INSERT INTO club_versions(section,revision,action,page,resources,starts,author)
      VALUES (${key},${revision+1},${action},${db.json(page)},${refs},${action==='publish'?starts||now:''},${account.account})`;
    return edition(db,key);
  });
}

async function read(req,limit){
  if(Number(req.headers.get('content-length'))>limit)throw RangeError();
  const reader=req.body?.getReader(),chunks=[];
  if(!reader)throw SyntaxError();
  let length=0;
  for(;;){
    const {value,done}=await reader.read();
    if(done)break;
    length+=value.byteLength;
    if(length>limit){await reader.cancel();throw RangeError();}
    chunks.push(value);
  }
  return Buffer.concat(chunks,length);
}

export function acceptsFile(mime,bytes){
  if(bytes.length<32)return false;
  if(mime==='application/pdf')return bytes.length<=pdfLimit&&/^%PDF-[12]\.\d/.test(bytes.toString('latin1',0,8))
    &&bytes.toString('latin1',Math.max(0,bytes.length-1024)).trimEnd().endsWith('%%EOF');
  if(bytes.length>1600000)return false;
  return mime==='image/webp'&&bytes.toString('latin1',0,4)==='RIFF'&&bytes.toString('latin1',8,14)==='WEBPVP'||
    mime==='image/jpeg'&&bytes.readUIntBE(0,3)===0xffd8ff&&bytes.readUInt16BE(bytes.length-2)===0xffd9;
}

async function upload(db,key,req){
  const mime=req.headers.get('content-type'),pdf=mime==='application/pdf';
  if(pdf&&key!=='docs')return deny();
  const bytes=await read(req,pdf?pdfLimit:1600000);
  if(!acceptsFile(mime,bytes))return error(415,'file');
  const id=(pdf?'pdf-':'pic-')+randomUUID();
  if(req.headers.get('x-club-storage')==='r2')return registerObject(db,id,key,mime,bytes);
  await db`INSERT INTO club_files (id,section,mime,bytes) VALUES (${id},${key},${mime},${bytes})`;
  return reply({id},201);
}
async function download(db,id,account,now=madridTime()){
  if(!filePattern.test(id))return deny();
  const [file]=await db`SELECT id,section,mime,NULL::text AS digest,NULL::int AS size FROM club_files WHERE id=${id}
    UNION ALL SELECT id,section,mime,digest,size FROM club_objects WHERE id=${id} AND section<>'news'`;
  if(!file)return deny();
  if(!can(account,file.section)){
    const [live]=await db`SELECT page,resources FROM club_versions WHERE section=${file.section}
      AND action='publish' AND NOT cancelled AND starts<=${now} ORDER BY revision DESC LIMIT 1`;
    if(!live?.resources.includes(id)||!checkPage(file.section,publicPage(live.page,now),false).refs?.includes(id))return deny();
  }
  if(file.digest)return reference(file);
  const [row]=await db`SELECT bytes FROM club_files WHERE id=${id}`;
  return new Response(row.bytes,{headers:{...headers,'Content-Type':file.mime,
    ...(id.startsWith('pdf-')?{'Content-Disposition':'inline; filename="Ointxe.pdf"','Content-Security-Policy':"sandbox; default-src 'none'"}:{})}});
}
export async function management(db,req,account,env,calendar){
  const path=new URL(req.url).pathname;
  const [,area,key,part,...rest]=path.split('/');
  const get=req.method==='GET';
  if(rest.length)return deny();
  if(area==='recursos'&&get&&!part)return download(db,key,account);
  if(!account.admin)return deny();
  if(area==='equipo'&&get&&!part&&account.teams.includes(key))return reply(await teamSummary(db,await calendar(),key));
  if(path==='/gestion'&&get)return reply(await overview(db,account));
  const access=path==='/permisos'&&account.manage;
  if(!access&&!(area==='gestion'&&can(account,key)))return deny();
  if(get){
    if(access)return reply(await grants(db,account.account,env));
    if(part&&!/^[1-9]\d{0,8}$/.test(part))return error(400);
    return edition(db,key,Number(part)||0);
  }
  try{
    if(!access&&req.method==='POST'&&part==='archivo')return await upload(db,key,req);
    if(req.method!=='PUT'||part||req.headers.get('content-type')?.split(';')[0]!=='application/json')return deny();
    const cmd=JSON.parse((await read(req,access?8000:pageLimit)).toString('utf8'));
    if(!access)return await writePage(db,account,key,cmd);
    const status=await changeGrant(db,account.account,env,cmd,await calendar());
    if(status!==200)return error(status,status===409?'conflict':status===403?'fixed':'invalid');
    return reply(await grants(db,account.account,env));
  }catch(e){
    if(e instanceof RangeError)return error(413,'limit');
    if(e instanceof SyntaxError)return error(400);
    throw e;
  }
}
