'use strict';
let registrationPromise=null,reloading=false;
const supported='serviceWorker' in navigator&&window.isSecureContext;
if(supported){
  let previous=navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange',()=>{
    if(previous&&!reloading){reloading=true;location.reload()}
    previous=navigator.serviceWorker.controller;
  });
  const register=()=>registrationPromise??=(navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).catch(e=>{registrationPromise=null;throw e}));
  window.addEventListener('load',()=>register().then(reg=>reg.update()).catch(e=>console.warn('Offline cache unavailable:',e)));
  const button=document.getElementById('reloadLatest');
  if(button)button.addEventListener('click',async()=>{
    button.disabled=true;button.textContent='更新を確認中…';
    try{
      const reg=await register();await reg.update();
      const worker=reg.installing||reg.waiting;
      if(worker){
        button.textContent='新版を準備中…';
        worker.addEventListener('statechange',()=>{if(worker.state==='redundant'&&!reloading){button.disabled=false;button.textContent='更新できませんでした'}});
        if(worker.state==='redundant')throw Error('Update failed');
      }else{button.disabled=false;button.textContent='最新版です';}
    }catch(e){button.disabled=false;button.textContent='更新できませんでした';console.warn('Update check failed:',e)}
  });
}else{
  const button=document.getElementById('reloadLatest');
  if(button)button.addEventListener('click',()=>location.reload());
}
