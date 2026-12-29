// node tests/short-gate.cjs [path to unmodified js/app.js]
// Synthetic regression benchmark. No browser, microphone or dependencies.
const fs=require('node:fs'),assert=require('node:assert/strict');
function engine(path,early){
 const src=fs.readFileSync(path,'utf8');
 const code=src.slice(src.indexOf('function yin('),src.indexOf('function syncEcho('));
 return Function('early','compareOriginal',`"use strict";
 const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
 ${code}
 let calls=0, skipped=0;
 const spectrum=pitchSpectrum;
 pitchSpectrum=(...args)=>{calls++;return spectrum(...args)};
 const candidates=adaptiveCandidates;
 adaptiveCandidates=(w,sr,i,enabled)=>{
  const z=candidates(w,sr,i,enabled && (early || compareOriginal));
  if(!z.p&&!z.q&&!z.d&&z.e&&z.a&&z.level>=-76)skipped++;
  return z;
 };
 return {livePitch,resetLivePitch,stats:()=>[calls,skipped]}`)(early,!!process.argv[2]);
}
const app='js/app.js',full=engine(process.argv[2]||app,false),fast=engine(app,true);
let seed=17;
function rand(){seed=(1664525*seed+1013904223)>>>0;return seed/4294967296}
function fixtures(sr,f){
 const frames=[],buf=new Float32Array(8192);
 let phase=0;
 for(let j=0;j<64;j++){
  const k=Math.round(sr*.025);
  buf.copyWithin(0,k);
  for(let n=0;n<k;n++){
   const t=j+n/k, hz=f*(t<16?1:t<23?2:t<32?1.5:t<44?1+.015*Math.sin(t):1);
   phase+=2*Math.PI*hz/sr;
   const amp=t<3||t>=58?0:t<5?(t-3)*.1:t>=54?.2*10**(54-t):.2;
   const noise=(rand()-.5)*(t>=32&&t<38?.25:t>=44&&t<48?.8:.001);
   buf[buf.length-k+n]=amp*((t>=23&&t<32?0:Math.sin(phase))+.65*Math.sin(2*phase)+.35*Math.sin(3*phase)+noise);
  }
  frames.push(buf.slice());
 }
 return frames;
}
function run(e,frames,sr,i){
 e.resetLivePitch();
 const [c,g]=e.stats(),start=performance.now();
 const out=frames.map((x,j)=>e.livePitch(x,sr,false,i,25*j));
 const ms=performance.now()-start,[d,h]=e.stats();
 return {out,ms,fft:d-c,skip:h-g};
}
let frames=0,results=0,oldMs=0,newMs=0,fft=0,after=0,skips=0;
for(const [i,f] of Object.entries({'bb-trumpet':233,'bb-clarinet':175,oboe:294,bassoon:65,'f-horn':110,trombone:82,flute:392,tuba:55,'eb-clarinet':330,'bass-clarinet':98,'alto-sax':220,'tenor-sax':147,'baritone-sax':82,'c-trumpet':262,euphonium:110,piccolo:880,violin:440,viola:220,cello:110,'double-bass':55,other:330})){
 let row=[0,0,0,0,0];
 for(const sr of [44100,48000]){
  const xs=fixtures(sr,f);
  for(let r=-1;r<2;r++){
   const order=r%2?[fast,full]:[full,fast];
   const pair=order.map(e=>run(e,xs,sr,i));
   const [a,b]=r%2?pair.reverse():pair;
   assert.deepEqual(b.out,a.out,i+' '+sr);
   if(r===0){frames+=xs.length;results+=a.out.filter(Boolean).length}
   if(r<0)continue;
   oldMs+=a.ms;newMs+=b.ms;fft+=a.fft;after+=b.fft;skips+=b.skip;
   row=row.map((v,k)=>v+[a.ms,b.ms,a.fft,b.fft,b.skip][k]);
  }
 }
 console.log(i,row.map(Math.round));
}
assert(results>0 && after<fft && skips>0);
console.log({frames,results,oldMs,newMs,fft,after,skips});
