'use strict';
const CACHE = 'otoawane-v84-1';
const PREFIX = 'otoawane-';
const ASSETS = ['./','./index.html','./css/style.css?v=84','./js/app.js?v=84','./js/score.js?v=84','./assets/score-library/seed.json','./js/practice.js?v=84','./js/pwa.js?v=22.1','./assets/icon.png','./assets/icon-192.svg','./assets/wordmark.webp','./manifest.webmanifest'];
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(ASSETS.map(path => new Request(new URL(path, self.registration.scope), {cache:'reload'}))).then(() => self.skipWaiting())));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith(PREFIX) && key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET' || !req.url.startsWith(self.registration.scope)) return;
  if (req.mode === 'navigate') {
    event.respondWith(fetch(req, {cache:"no-store"}).catch(async () => (await caches.match('./index.html')) || Response.error()));
    return;
  }
  if (!ASSETS.some(path => new URL(path, self.registration.scope).href === req.url)) return;
  event.respondWith(caches.open(CACHE).then(async cache => (await cache.match(req)) || fetch(req)));
});
