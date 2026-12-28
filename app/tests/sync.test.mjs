import test from 'node:test';
import assert from 'node:assert/strict';

for (const statuses of [[503,200],[403],[422],[503,503,503,503],['timeout',502,200],[200]]) {
  test('Publicación de agenda con '+statuses.join(' → '),async t=>{
    const original={token:process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN,url:process.env.ACTIONS_ID_TOKEN_REQUEST_URL,path:process.argv[2]};
    t.after(()=>{
      for(const [key,value] of [['ACTIONS_ID_TOKEN_REQUEST_TOKEN',original.token],['ACTIONS_ID_TOKEN_REQUEST_URL',original.url]]) {
        if(value===undefined)delete process.env[key];
        else process.env[key]=value;
      }
      process.argv[2]=original.path;
    });
    process.env.ACTIONS_ID_TOKEN_REQUEST_URL='https://token.example.org';
    process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN='synthetic';
    process.argv[2]='public/temporada.json';
    t.mock.method(globalThis,'setTimeout',cb=>queueMicrotask(cb));
    const payloads=[];
    t.mock.method(globalThis,'fetch',async (url,options)=>{
      if(new URL(url).hostname==='token.example.org') return Response.json({value:'synthetic'});
      const status=statuses[payloads.length];
      payloads.push(options.body);
      if(status==='timeout')throw Error('timeout');
      return Response.json({total:349,updated:true},{status});
    });
    const run=import('../scripts/sync.mjs?case='+statuses.join('-'));
    if(statuses.at(-1)===200)await run;
    else await assert.rejects(run,new RegExp('HTTP '+statuses.at(-1)));
    assert.equal(payloads.length,statuses.length);
    assert.equal(new Set(payloads).size,1);
  });
}

test('El seguimiento se envía por separado y su caída no repite la publicación de Neon',async t=>{
  const {mkdtemp,writeFile,rm}=await import('node:fs/promises');
  const {tmpdir}=await import('node:os');
  const folder=await mkdtemp(tmpdir()+'/calendar-');
  const original=process.argv[2];
  const keys=['ACTIONS_ID_TOKEN_REQUEST_TOKEN','ACTIONS_ID_TOKEN_REQUEST_URL'];
  const old=keys.map(k=>process.env[k]);
  t.after(async()=>{
    await rm(folder,{recursive:true});
    process.argv[2]=original;
    keys.forEach((key,i)=>{if(old[i]===undefined)delete process.env[key];else process.env[key]=old[i];});
  });
  process.env.ACTIONS_ID_TOKEN_REQUEST_URL='https://token.example.org';
  process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN='synthetic';
  process.argv[2]=folder+'/calendar.json';
  await writeFile(process.argv[2],JSON.stringify({season:'2026/27',updated:'stamp',games:[{}],_review:{times:{}}}));
  t.mock.method(globalThis,'setTimeout',cb=>queueMicrotask(cb));
  const calls=[];
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    if(new URL(url).hostname==='token.example.org')return Response.json({value:new URL(url).searchParams.get('audience')});
    calls.push({url,auth:options.headers.Authorization,payload:JSON.parse(options.body)});
    return calls.length===1?Response.json({total:1,updated:true}):new Response(null,{status:503});
  });
  const warn=t.mock.method(console,'warn',()=>{});
  await import('../scripts/sync.mjs?case=continuity');
  assert.equal(calls.length,4);
  assert.deepEqual(calls[0].payload,{season:'2026/27',updated:'stamp',games:[{}]});
  assert.equal(calls[0].auth,'Bearer ointxe-calendar');
  for(const entry of calls.slice(1)){
    assert.equal(entry.url,'https://ointxe.pages.dev/api/seguimiento');
    assert.equal(entry.auth,'Bearer ointxe-continuity');
    assert.deepEqual(entry.payload,{season:'2026/27',updated:'stamp',review:{times:{}}});
  }
  assert.equal(warn.mock.callCount(),1);
});
