'use strict';
const CACHE = 'otoawane-v93-reflect';
const PREFIX = 'otoawane-';
const ASSETS = ['./','./index.html','./fft-benchmark.html','./css/style.css?v=92-sustain','./js/reflect-fft.js?v=93-reflect','./js/app.js?v=93-reflect','./js/score.js?v=92-sustain','./assets/score-library/seed.json','./js/practice.js?v=92-sustain','./js/pwa.js?v=23','./assets/icon.png','./assets/icon-192.svg','./assets/wordmark.webp','./manifest.webmanifest'];
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(ASSETS.map(path => new Request(new URL(path, self.registration.scope), {cache:'reload'}))).then(() => self.skipWaiting())));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith(PREFIX) && key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
// Cache-first app shell; browser update checks fetch sw.js independently.
// Other pages (including the isolated preview) retain their own network behavior.
self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET' || !req.url.startsWith(self.registration.scope)) return;
  const url = new URL(req.url);
  const root = new URL('./', self.registration.scope).href;
  const index = new URL('./index.html', self.registration.scope).href;
  if (req.mode === 'navigate') {
    const page = url.origin + url.pathname;
    if (page !== root && page !== index) return;
    if (url.searchParams.has('refresh')) {
      event.respondWith(fetch(req, {cache:'reload'}).catch(async () => (await (await caches.open(CACHE)).match(index)) || Response.error()));
      return;
    }
    event.respondWith(caches.open(CACHE).then(async cache => (await cache.match(index)) || fetch(req)));
    return;
  }
  if (!ASSETS.some(path => new URL(path, self.registration.scope).href === req.url)) return;
  event.respondWith(caches.open(CACHE).then(async cache => (await cache.match(req)) || fetch(req)));
});
