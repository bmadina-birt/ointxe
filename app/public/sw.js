const version=typeof __OINTXE_CACHE__==='string'?__OINTXE_CACHE__:'ointxe-20261225-21';
const shell=typeof __OINTXE_CACHE__==='string'?__OINTXE_ASSETS__:['/','/club.js','/club.css','/home.css','/desk.css','/img/home/smartlog.webp',...['lf2','almeda','campus','eskola','harrobia','ointxapeldunak','ondoan'].map(key=>'/img/home/'+key+'.webp'),'/img/escudo.png','/img/ointxe.png',...['mu','smartlog','ausolan','arrasate','lana','laboral'].map(name=>'/img/partners/'+name+'.png'),'/img/agenda-smartlog-2627.webp',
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
