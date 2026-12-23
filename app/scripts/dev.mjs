import {createServer} from 'node:http';
import {Readable} from 'node:stream';
const demo=process.argv.includes('--demo');
if(!demo)await import('./build.mjs');
const {default:worker}=demo?await import('../demo/dist/server/index.js'):await import('../dist/server/index.js');
const arg=process.argv.indexOf('--port');
const port=Number(arg<0?process.env.PORT:process.argv[arg+1])||5173;
createServer(async(req,res)=>{
  const headers=new Headers(req.headers);
  for(const name of ['oai-authenticated-user-id','oai-authenticated-user-email']) headers.delete(name);
  const r=await worker.fetch(new Request('http://'+req.headers.host+req.url,{headers,method:req.method}));
  res.writeHead(r.status,Object.fromEntries(r.headers));
  if(r.body) Readable.fromWeb(r.body).pipe(res);
  else res.end();
}).listen(port,'127.0.0.1',()=>console.log('http://127.0.0.1:'+port));
