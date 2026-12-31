// Network first, so updates show at once; the cached copy is only used offline.
const C="wosguide-v1";
// Saved on the first visit, so the site and its calculators open offline even if those pages weren't visited yet.
const CORE=["/","/codes/","/data/heroes.json","/data/research.json","/data/upgrades.json"];
self.addEventListener("install",e=>{self.skipWaiting();e.waitUntil(caches.open(C).then(c=>Promise.allSettled(CORE.map(u=>c.add(u)))))});
const sensitiveURL=url=>[...new URL(url).searchParams.keys()].some(k=>["pass_session","roster"].includes(k.toLowerCase()));
self.addEventListener("activate",e=>{e.waitUntil((async()=>{
 const cache=await caches.open(C);
 await Promise.all((await cache.keys()).filter(r=>sensitiveURL(r.url)).map(r=>cache.delete(r)));
 await self.clients.claim();
})())});
self.addEventListener("fetch",e=>{const r=e.request;if(r.method!=="GET"||new URL(r.url).origin!==location.origin)return;
 if(sensitiveURL(r.url)){e.respondWith(fetch(r,{cache:"no-store"}));return;}
 e.respondWith(fetch(r).then(res=>{if(res.ok){const cp=res.clone();caches.open(C).then(c=>c.put(r,cp))}return res}).catch(()=>caches.match(r).then(m=>m||caches.match("/"))))});
