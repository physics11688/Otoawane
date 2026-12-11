'use strict';
if ('serviceWorker' in navigator && window.isSecureContext) {
  let previous = navigator.serviceWorker.controller;
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (previous && !reloading) { reloading = true; location.reload(); }
    previous = navigator.serviceWorker.controller;
  });
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js', {updateViaCache:'none'}).then(reg => reg.update()).catch(error => console.warn('Offline cache unavailable:', error));
  });
}

const reloadButton=document.getElementById('reloadLatest');if(reloadButton)reloadButton.addEventListener('click',async()=>{reloadButton.disabled=true;reloadButton.textContent='更新中…';try{if('serviceWorker' in navigator){const reg=await navigator.serviceWorker.getRegistration('./');if(reg)await reg.unregister()}if('caches' in window){const keys=await caches.keys();await Promise.all(keys.filter(k=>k.startsWith('otoawane-')).map(k=>caches.delete(k)))}const url=new URL(location.href);url.searchParams.set('refresh',Date.now().toString());location.replace(url.href)}catch(e){reloadButton.disabled=false;reloadButton.textContent='更新できませんでした'}});
