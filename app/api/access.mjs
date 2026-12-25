import {capabilities,fixedRole} from './permissions.mjs';
import {createHash,randomBytes} from 'node:crypto';

export const lifetime=8*3600;
const digest=value=>createHash('sha256').update(value).digest('hex');
const clean=value=>typeof value==='string'?value.trim().toLowerCase():'';
const listed=(value,email)=>!!email&&(value||'').split(',').some(item=>clean(item)===email);
export function roles(email,env){
  const editor=listed(env.CLUB_EDITOR_EMAIL,email);
  const publisher=editor||listed(env.CLUB_NEWS_EDITORS,email);
  const posters=publisher||listed(env.CLUB_POSTER_EDITORS,email);
  return {editor,publisher,posters};
}
const reply=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store'}});
const deny=()=>reply({error:'access'},403);
export function sessionStore(sql){
  return {
    async grant(email){
      const [row]=await sql`SELECT role,teams FROM club_grants WHERE account=${email}`;
      return row;
    },
    async reserve(account){
      const rows=await sql`INSERT INTO club_code_limits (account,sent_at) VALUES (${account},now())
        ON CONFLICT(account) DO UPDATE SET sent_at=now() WHERE club_code_limits.sent_at<now()-interval '60 seconds'
        RETURNING account`;
      return rows.length===1;
    },
    async save(fingerprint,account){
      await sql`DELETE FROM club_sessions WHERE expires_at<=now()`;
      await sql`INSERT INTO club_sessions (fingerprint,account,expires_at)
        VALUES (${fingerprint},${account},now()+${lifetime}*interval '1 second')`;
    },
    async account(key){
      const [row]=await sql`SELECT account FROM club_sessions WHERE fingerprint=${key} AND expires_at>now()`;
      return row?.account;
    },
    async revoke(key){await sql`DELETE FROM club_sessions WHERE fingerprint=${key}`;}
  };
}
export function access(store,env,send=fetch){
  const getKey=req=>{
    const token=req.headers.get('authorization')?.match(/^Bearer ([A-Za-z0-9_-]{43})$/)?.[1];
    return token?digest(token):'';
  };
  async function profile(account){
    if(!account)return null;
    const grant=fixedRole(account,env)?null:await store.grant?.(account);
    return capabilities(account,env,grant);
  }
  async function identify(req){
    const key=getKey(req);
    const account=key&&await store.account(key);
    // Las autorizaciones se recalculan en cada petición, incluso con una sesión previa.
    const permissions=await profile(account);
    return permissions?{...permissions,account}:roles('',env);
  }
  async function login(req,path){
    if(req.method!=='POST')return reply({},405);
    if(path==='/salir'){
      const key=getKey(req);
      if(key)await store.revoke(key);
      return reply({ok:true});
    }
    if(!req.headers.get('content-type')?.startsWith('application/json')||+req.headers.get('content-length')>1200)return deny();
    const raw=await req.text();
    if(raw.length>1200)return deny();
    let data;
    try{data=JSON.parse(raw);}catch{return deny();}
    const email=clean(data?.email),code=data?.code;
    const verify=path==='/entrar';
    const accepted=()=>reply({sent:true});
    if(!email||email.length>254||!await profile(email))return verify?deny():accepted();
    if(verify&&(typeof code!=='string'||!/^\d{6}$/.test(code)))return deny();
    if(!verify&&!await store.reserve(email))return accepted();
    const base=env.NEON_AUTH_BASE_URL?.replace(/\/$/,'');
    if(!base||!base.startsWith('https://'))return reply({},503);
    const result=await send(base+(verify?'/sign-in/email-otp':'/email-otp/send-verification-otp'),{
      method:'POST',redirect:'error',headers:{'Content-Type':'application/json','Origin':new URL(base).origin},
      body:JSON.stringify(verify?{email,otp:code}:{email,type:'sign-in'}),signal:AbortSignal.timeout(14000)
    });
    if(!result.ok)return result.status===429||result.status>=500||!verify?reply({},503):deny();
    if(!verify)return accepted();
    const auth=await result.json();
    if(!auth.token||auth.user?.emailVerified!==true||clean(auth.user.email)!==email)return deny();
    // Una credencial opaca y revocable distinta de la de Neon. En BD solo queda su huella.
    const token=randomBytes(32).toString('base64url');
    await store.save(digest(token),email);
    const response=reply({ok:true});
    response.headers.set('X-Club-Session',token);
    return response;
  }
  return {identify,login};
}
