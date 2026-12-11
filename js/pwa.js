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
