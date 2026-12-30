import test from 'node:test';
import assert from 'node:assert/strict';
import {installation,installSteps} from '../install.mjs';

function browser({standalone=false,apple=false,mobile=true}={}){
  const win=new EventTarget(),states=[];
  const display=Object.assign(new EventTarget(),{matches:standalone});
  win.navigator={standalone:apple};
  win.matchMedia=q=>q.includes('standalone')?display:{matches:mobile};
  const app=installation(win,state=>states.push(state));
  function offer(prompt){
    const event=Object.assign(new Event('beforeinstallprompt',{cancelable:true}),{prompt});
    win.dispatchEvent(event);
    return event.defaultPrevented;
  }
  return {app,states,offer,display,win};
}

test('Instalar espera al toque, permite descartar y solo reutiliza una invitación nueva',async()=>{
  const {app,states,offer}=browser();
  let calls=0;
  assert.equal(await app.request(),'help');
  assert.ok(offer(async()=>{calls++;return {outcome:'dismissed'};}));
  assert.equal(calls,0);
  assert.ok(app.ready());
  await Promise.all([app.request(),app.request()]);
  assert.equal(calls,1);
  assert.equal(await app.request(),'help');
  assert.ok(app.visible());
  assert.equal(app.ready(),false);
  assert.ok(offer(async()=>{throw Error('expired');}));
  assert.equal(await app.request(),'help');
  assert.ok(offer(async()=>({outcome:'accepted'})));
  await app.request();
  assert.equal(app.visible(),false);
  assert.deepEqual(states.at(-1),{visible:false,ready:false});
});

test('Respeta la instalación externa, la app abierta y el aviso propio de escritorio',()=>{
  assert.equal(browser({standalone:true}).app.visible(),false);
  assert.equal(browser({apple:true}).app.visible(),false);
  assert.equal(browser({mobile:false}).offer(()=>{}),false);
  const {app,win,offer,display,states}=browser();
  display.matches=true;
  display.dispatchEvent(new Event('change'));
  assert.equal(states.at(-1).visible,false);
  display.matches=false;
  offer(()=>{});
  win.dispatchEvent(new Event('appinstalled'));
  assert.equal(app.visible(),false);
  assert.equal(app.ready(),false);
});

test('La ayuda de instalación distingue iPhone, iPad, Android y otros navegadores en ambos idiomas',()=>{
  for(const eu of [false,true]){
    const steps=nav=>installSteps(nav,(es,euText)=>eu?euText:es).join(' ');
    for(const device of [{userAgent:'iPhone'},{userAgent:'iPad'},{platform:'MacIntel',maxTouchPoints:5}]){
      assert.match(steps(device),eu?/Partekatu/:/Compartir/);
      assert.match(steps(device),eu?/Gehitu/:/Añadir/);
    }
    assert.match(steps({userAgent:'Android'}),eu?/Instalatu/:/Instalar/);
    assert.match(steps({userAgentData:{platform:'Android'}}),/Chrome/);
    assert.match(steps({}),/Safari.*Chrome/);
  }
});
