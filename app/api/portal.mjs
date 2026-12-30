import {randomUUID} from 'node:crypto';
import {sql,route,calendar,season} from './index.mjs';
import {operations} from './operations.mjs';
import {registerObject,reference} from './objects.mjs';
import {management,publishedPages} from './management.mjs';
import {access,sessionStore} from './access.mjs';
import {newsRows,listNewsPhotos,removeNewsPhoto} from './news.mjs';
import {uploaded,madridTime} from '../news.mjs';

const auth=access(sessionStore(sql),process.env);
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};
const reply=(value,status=200)=>Response.json(value,{status,headers});
const deny=()=>reply({error:'access'},403);
async function media(req,path,account){
  if(path==='/fotos'&&req.method==='GET'&&account.publisher)return reply(await listNewsPhotos(sql));
  if(path==='/fotos'&&req.method==='POST'&&account.publisher){
    if(+req.headers.get('content-length')>1600000)return reply({},413);
    const mime=req.headers.get('content-type');
    const bytes=Buffer.from(await req.arrayBuffer());
    if(bytes.length<32||bytes.length>1600000)return reply({},413);
    if(!(mime==='image/webp'&&bytes.toString('ascii',0,4)==='RIFF'&&bytes.toString('ascii',8,14)==='WEBPVP'||
      mime==='image/jpeg'&&bytes.readUIntBE(0,3)===0xffd8ff&&bytes.readUInt16BE(bytes.length-2)===0xffd9))return reply({},415);
    const id='img-'+randomUUID();
    if(req.headers.get('x-club-storage')==='r2')return registerObject(sql,id,'news',mime,bytes);
    await sql`INSERT INTO club_media (id,mime,image) VALUES (${id},${mime},${bytes})`;
    return reply({id},201);
  }
  const id=path.slice(7);
  if(!uploaded(id))return deny();
  if(req.method==='DELETE'&&account.publisher){
    const result=await removeNewsPhoto(sql,id,req.headers.get('x-club-storage'));
    return reply(result,result.status||200);
  }
  if(req.method!=='GET')return deny();
  if(!account.publisher){
    const {items}=await newsRows(sql,false);
    if(!items.some(p=>p.photo===id||p.gallery.includes(id)))return deny();
  }
  const [row]=await sql`SELECT mime,image FROM club_media WHERE id=${id}`;
  if(!row){
    const [file]=await sql`SELECT id,mime,digest,size FROM club_objects WHERE id=${id} AND section='news'`;
    return file?reference(file):reply({},404);
  }
  return new Response(row.image,{headers:{...headers,'Content-Type':row.mime}});
}

export default {async fetch(req){
  try{
    const url=new URL(req.url),path=url.pathname;
    if(['/codigo','/entrar','/salir'].includes(path))return await auth.login(req,path);
    if(path==='/operaciones'){
      if(req.method!=='GET'||url.search||!(await auth.identify(req)).manage)return deny();
      return reply(await operations(sql,season));
    }
    if(path==='/noticias'&&req.method==='GET'){
      const [news,content]=await Promise.all([newsRows(sql,false),publishedPages(sql)]);
      const next=[news.next,content.next].filter(Boolean).sort()[0]||'';
      const now=new Date();
      const ttl=next?Math.max(0,Math.min(90,(Date.parse(next+'Z')-Date.parse(madridTime(now)+'Z'))/1000-now.getSeconds()-2)):90;
      return Response.json({...news,pages:content.pages,next},
        {headers:{...headers,'X-Club-Feed':'published-v1','X-Club-TTL':String(ttl)}});
    }
    if(/^\/(gestion|permisos|recursos|equipo)(\/|$)/.test(path)){
      if(url.search)return deny();
      return await management(sql,req,await auth.identify(req),process.env,calendar);
    }
    if(!['/perfil','/actas','/edicion','/fotos'].includes(path)&&!path.startsWith('/fotos/'))return reply({},404);
    const account=await auth.identify(req);
    if(path==='/perfil'){
      const {account:address,...profile}=account;
      return reply(profile);
    }
    if(path.startsWith('/fotos'))return url.search?deny():await media(req,path,account);
    if(path==='/actas'&&!account.editor||path==='/edicion'&&!account.publisher)return deny();
    if(url.search&&!(path==='/actas'&&req.method==='GET'&&/^\?team=[a-z0-9-]{1,70}$/.test(url.search)))return deny();
    return await route(req,account);
  }catch{return reply({error:'unavailable'},503);}
}};
