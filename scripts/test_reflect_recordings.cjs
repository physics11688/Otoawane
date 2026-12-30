'use strict';
const fs=require('node:fs'),cp=require('node:child_process'),assert=require('node:assert/strict'),{performance}=require('node:perf_hooks');
globalThis.OtoReflectFFT=require('../js/reflect-fft.js');
const app=fs.readFileSync('js/app.js','utf8'),src=app.slice(app.indexOf('function pitchSIMD('),app.indexOf('function syncEcho('));
const make=(code=src)=>Function('const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));'+code+';return {livePitch,resetLivePitch,pitchSpectrum,pitchReflectButterflies}')();
// For performance, retain the actual previous magnitude loop as a control.
const oldSource=src.replace(/\/\/ The k and m-k bins[\s\S]*?if\(m>1\)\{const h=m\/2;mag\[h\]=Math.sqrt\(re\[h\]\*re\[h\]\+im\[h\]\*im\[h\]\);peak=Math.max\(peak,mag\[h\]\)\}/,
 'for(let k=1;k<m;k++){const j=m-k,er=(re[k]+re[j])*.5,ei=(im[k]-im[j])*.5,orr=(im[k]+im[j])*.5,oi=(re[j]-re[k])*.5;const r=er+cos[k]*orr-sin[k]*oi,v=ei+cos[k]*oi+sin[k]*orr;mag[k]=Math.sqrt(r*r+v*v);peak=Math.max(peak,mag[k])}');
assert.notEqual(oldSource,src);
const previous=make(oldSource);previous.pitchSpectrum.reflectMode='legacy';
const old=make(),next=make();old.pitchSpectrum.reflectMode='legacy';next.pitchSpectrum.reflectMode='reflect';
const backend=globalThis.OtoReflectFFT.create();assert(backend);
let actualTransforms=0;const transform=backend.transform.bind(backend);backend.transform=(...args)=>{const r=transform(...args);if(r)actualTransforms++;return r};next.pitchReflectButterflies.backend=backend;
const dir='_pitch_test/expanded',manifest=JSON.parse(fs.readFileSync(dir+'/manifest.json','utf8'));
const cases=[];const stats={},total={files:0,frames:0,nullMismatch:0,noteMismatch:0,maxCents:0,oldMs:0,reflectMs:0};
for(const row of manifest){
 const b=cp.execFileSync('ffmpeg',['-nostdin','-v','error','-i',dir+'/'+row.file,'-ac','1','-ar','48000','-f','f32le','pipe:1'],{maxBuffer:64*1024*1024});
 const x=new Float32Array(b.buffer,b.byteOffset,b.length/4);
 let peak=0;for(const v of x)peak=Math.max(peak,Math.abs(v));
 const frames=[];for(let i=8192;i<=x.length;i+=1920){const f=x.subarray(i-8192,i);let sum=0;for(let j=f.length-3456;j<f.length;j++)sum+=f[j]*f[j];if(Math.sqrt(sum/3456)>Math.max(.00015,peak*.04))frames.push({f,t:i/48})}
 if(!frames.length)continue;
 // At most 12 representative frames per note, including onset and sustain.
 const chosen=frames.length<=12?frames:Array.from({length:12},(_,i)=>frames[Math.round(i*(frames.length-1)/11)]);
 cases.push({instrument:row.instrument,frames:chosen.map(({f,t})=>({f:f.slice(),t}))});
 const stat=stats[row.instrument]??={files:0,frames:0,nullMismatch:0,noteMismatch:0,maxCents:0,oldMs:0,reflectMs:0};stat.files++;total.files++;
 old.resetLivePitch();next.resetLivePitch();
 for(const {f,t} of chosen){
  let a,b,oldMs,reflectMs;
  const runOld=()=>{const start=performance.now();a=old.livePitch(f,48000,false,row.instrument,t);oldMs=performance.now()-start};
  const runNew=()=>{const start=performance.now();b=next.livePitch(f,48000,false,row.instrument,t);reflectMs=performance.now()-start};
  if(total.frames%2){runOld();runNew()}else{runNew();runOld()}
  const fa=a&&a.confidence>=.68?a.f:null,fb=b&&b.confidence>=.68?b.f:null;
  for(const s of [stat,total]){
   s.frames++;s.oldMs+=oldMs;s.reflectMs+=reflectMs;
   if((fa===null)!==(fb===null))s.nullMismatch++;
   if(fa!==null&&fb!==null){
    const delta=Math.abs(1200*Math.log2(fa/fb));s.maxCents=Math.max(s.maxCents,delta);
    if(Math.round(69+12*Math.log2(fa/440))!==Math.round(69+12*Math.log2(fb/440)))s.noteMismatch++;
   }
  }
 }
}
assert(total.files>=40);assert(actualTransforms>0);
console.log('REFLECT_REAL_FORCED '+JSON.stringify({total,stats,actualTransforms,backend:backend.kind}));
assert.equal(total.nullMismatch,0);assert.equal(total.noteMismatch,0);assert(total.maxCents<.001);
// The forced coverage run deliberately visits every supported size, including
// sizes not selected by device preflight. Time only the production hot sizes
// after warming plans, without decoding, allocation of recordings or compilation.
next.pitchSpectrum.reflectMode=undefined;next.pitchSpectrum.reflectSizes=new Set([4096,8192]);
const engines=[previous,old,next],names=['previous','paired','reflectHot'];
function run(engine){let count=0;const t=performance.now();for(const {instrument,frames} of cases){
 engine.resetLivePitch();for(const {f,t} of frames){if(engine.livePitch(f,48000,false,instrument,t))count++}
}return {ms:performance.now()-t,count}}
const warmed=engines.map(run);assert(warmed.every(x=>x.count===warmed[0].count));
const times=engines.map(()=>[]);for(let r=0;r<5;r++)for(let k=0;k<engines.length;k++){
 const i=(r+k)%engines.length,res=run(engines[i]);assert.equal(res.count,warmed[0].count);times[i].push(res.ms)
}
const med=times.map(x=>x.slice().sort((a,b)=>a-b)[2]);
const timing={frames:total.frames,medianMs:Object.fromEntries(names.map((n,i)=>[n,med[i]])),rounds:times,totalSpeedup:med[0]/med[2],reflectOnlySpeedup:med[1]/med[2],hotSizes:[4096,8192]};
console.log('REFLECT_REAL_WARM '+JSON.stringify(timing));
fs.writeFileSync('reflect-recordings-report.json',JSON.stringify({total,stats,actualTransforms,backend:backend.kind,timing},null,2));
