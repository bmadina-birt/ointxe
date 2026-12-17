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
