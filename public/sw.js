// The generated list contains build assets only, never recordings, API responses or profiles.
importScripts('./dist/offline-list.js');
const prefix='Fretted:'+self.registration.scope+':';
const legacyPrefix='FretQuest:'+self.registration.scope+':';
const release=prefix+self.manifest.version;
const assets=new Set(self.manifest.files.map(f=>new URL(f,self.location.href).href));
self.addEventListener('install',event=>event.waitUntil((async()=>{
  const cache=await caches.open(release);
  const files=Array.from(assets);
  for(let i=0;i<files.length;i+=12)await cache.addAll(files.slice(i,i+12).map(url=>new Request(url,{cache:'reload'})));
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  for(const name of await caches.keys())if((name.startsWith(prefix)||name.startsWith(legacyPrefix))&&name!==release)await caches.delete(name);
  await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
  const request=event.request;
  if(request.method!=='GET')return;
  const url=new URL(request.url);
  if(url.href.startsWith(self.registration.scope)&&url.pathname.endsWith('/'))url.pathname+='index.html';
  // A deep link such as songs.html#starters uses the same cached page.
  url.search='';
  url.hash='';
  if(!assets.has(url.href))return;
  event.respondWith(caches.open(release).then(cache=>cache.match(url.href)).then(res=>res??fetch(request)));
});
