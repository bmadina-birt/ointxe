const version=typeof __OINTXE_CACHE__==='string'?__OINTXE_CACHE__:'ointxe-20261230-27';
const shell=typeof __OINTXE_CACHE__==='string'?__OINTXE_ASSETS__:['/','/club.js','/club.css','/home.css','/desk.css','/img/home/smartlog.webp',...['lf2','almeda','campus','eskola','harrobia','ointxapeldunak','ondoan'].map(key=>'/img/home/'+key+'.webp'),'/img/escudo.png','/img/ointxe.png','/img/ointxe-touch.png',...['app','maskable'].flatMap(kind=>[192,512].map(size=>'/img/ointxe-'+kind+'-'+size+'.png')),...['mu','smartlog','ausolan','arrasate','lana','laboral'].map(name=>'/img/partners/'+name+'.png'),'/img/agenda-smartlog-2627.webp',
  '/img/headers/resultados.webp','/img/headers/equipos.webp','/img/headers/clasificaciones.webp','/img/headers/estadisticas.webp',
  '/img/taldea.webp','/img/teknika.webp','/img/lucentum.webp','/fonts/barlow.woff2','/fonts/inter.woff2','/temporada.json','/manifest.webmanifest'];
self.addEventListener('install',event=>event.waitUntil(caches.open(version).then(c=>c.addAll(shell)).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('ointxe-')&&k!==version).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
  const u=new URL(event.request.url);
  if(u.origin!==self.location.origin||event.request.method!=='GET'||!shell.includes(u.pathname))return;
  event.respondWith(fetch(event.request).then(async response=>{
    if(response.ok&&!response.redirected) await (await caches.open(version)).put(u.pathname,response.clone());
    return response;
  }).catch(()=>caches.match(u.pathname)));
});

self.addEventListener('push',event=>{
  let eu=false;
  try{eu=event.data?.json()?.lang==='eu';}catch{}
  event.waitUntil(self.registration.showNotification('Ointxe Saskibaloia',{
    body:eu?'Zuzendaritzak zerbait berrikusi behar du. Ireki panela.':'Hay algo que Dirección debe revisar. Abre el panel.',
    icon:'/img/ointxe-app-192.png',tag:'ointxe-admin',renotify:false
  }));
});
self.addEventListener('notificationclick',event=>{
  event.notification.close();
  event.waitUntil(self.clients.openWindow(new URL('/#admin',self.location.origin).href));
});
