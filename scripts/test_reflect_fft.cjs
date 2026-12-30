'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),{performance}=require('node:perf_hooks');
const reflect=require('../js/reflect-fft.js');globalThis.OtoReflectFFT=reflect;
const app=fs.readFileSync('js/app.js','utf8'),src=app.slice(app.indexOf('function pitchSIMD('),app.indexOf('function syncEcho('));
const make=code=>Function('const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));'+code+';return {pitchSpectrum,pitchFFTPlan,pitchSIMD,pitchSIMDButterflies,pitchReflectButterflies,packPitchStage,detectPitch,livePitch,resetLivePitch}')();
const legacySource=src.replace(/\/\/ The k and m-k bins[\s\S]*?if\(m>1\)\{const h=m\/2;mag\[h\]=Math.sqrt\(re\[h\]\*re\[h\]\+im\[h\]\*im\[h\]\);peak=Math.max\(peak,mag\[h\]\)\}/,
 'for(let k=1;k<m;k++){const j=m-k,er=(re[k]+re[j])*.5,ei=(im[k]-im[j])*.5,orr=(im[k]+im[j])*.5,oi=(re[j]-re[k])*.5;const r=er+cos[k]*orr-sin[k]*oi,v=ei+cos[k]*oi+sin[k]*orr;mag[k]=Math.sqrt(r*r+v*v);peak=Math.max(peak,mag[k])}');
assert.notEqual(legacySource,src,'baseline must retain the pre-change magnitude loop');
const old=make(legacySource),paired=make(src),candidate=make(src);old.pitchSpectrum.reflectMode=paired.pitchSpectrum.reflectMode='legacy';candidate.pitchSpectrum.reflectMode='reflect';
assert(paired.pitchSIMD(),'expected WASM SIMD in CI');
let state=20261230;const random=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296};
let comparisons=0,maxRelativeBin=0,maxHz=0,maxRelPeak=0,transformCalls=0;
function checkSpectrum(a,b){
 assert.equal(a.peaks.length,b.peaks.length);
 maxRelPeak=Math.max(maxRelPeak,Math.abs(a.peak-b.peak)/Math.max(1,a.peak));
 assert(Math.abs(a.peak-b.peak)<=Math.max(1,a.peak)*1e-10);
 for(let i=0;i<a.peaks.length;i++){
  const h=Math.abs(a.peaks[i].f-b.peaks[i].f);maxHz=Math.max(maxHz,h);
  assert(h<1e-6);assert(Math.abs(a.peaks[i].a-b.peaks[i].a)<=Math.max(1,a.peak)*1e-10);
 }
}
const modes=['simd','relaxed'].filter(mode=>reflect.create(mode));assert(modes.includes('simd'));
for(const mode of modes){
 const backend=reflect.create(mode),native=backend.transform.bind(backend);
 backend.transform=(...a)=>{const out=native(...a);if(out)transformCalls++;return out};
 candidate.pitchReflectButterflies.backend=backend;
 for(const rate of [32000,44100,48000,96000])for(const n of [33,63,64,95,127,255,511,1023,2048,2049,3528,3840,4095,4096,4097,7056,7680,8192,8193,12000]){
  const signals=[
   Float32Array.from({length:n},(_,i)=>.4*Math.sin(i*2*Math.PI*440/rate)+.26*Math.sin(i*2*Math.PI*1320/rate)+.02*(random()-.5)),
   new Float32Array(n),
   Float32Array.from({length:n},(_,i)=>i===Math.floor(n/3)?1:0),
   Float32Array.from({length:n},()=>random()*2-1)
  ];
  for(const [kind,x] of signals.entries()){
   const m=2**Math.ceil(Math.log2(n));const plan=paired.pitchFFTPlan(2*m,n),ref=paired.pitchSIMDButterflies(plan,x),actual=backend.transform(plan,x,paired.packPitchStage);
   if(actual){
    let err=0,scale=1;for(let i=0;i<m;i++){
     err=Math.max(err,Math.abs(ref.re[i]-actual.re[i]),Math.abs(ref.im[i]-actual.im[i]));
     scale=Math.max(scale,Math.abs(ref.re[i]),Math.abs(ref.im[i]));
    }
    maxRelativeBin=Math.max(maxRelativeBin,err/scale);assert(err<=scale*1e-10);
   }else assert(!reflect.supportedSize(m));
   const before=old.pitchSpectrum(x,rate),after=candidate.pitchSpectrum(x,rate);
   // An isolated impulse has a perfectly flat spectrum: rounding can choose
   // different arbitrary local maxima. Validate its full transform above and
   // its amplitude here; never require arbitrary tie-break ordering.
   if(kind===2){assert(Math.abs(before.peak-after.peak)<=Math.max(1,before.peak)*1e-10)}
   else checkSpectrum(before,after);
   comparisons++;
  }
 }
}
assert(transformCalls>0,'must execute actual Reflect codelets');
candidate.pitchReflectButterflies.backend={transform(){throw Error('injected Reflect trap')}};
const probe=Float32Array.from({length:3840},(_,i)=>Math.sin(i*.09));
checkSpectrum(paired.pitchSpectrum(probe,48000),candidate.pitchSpectrum(probe,48000));
assert.equal(candidate.pitchReflectButterflies.backend,null);
candidate.pitchReflectButterflies.backend=reflect.create();
let frames=0,maxCents=0,presenceMismatch=0;
const instruments={'bb-trumpet':[155.56,440,880],'bb-clarinet':[146.83,440,932.33],'eb-clarinet':[220,659,1174],'bass-clarinet':[65.4,146.8,440],flute:[261.63,880,1760],oboe:[246.94,440,880],bassoon:[65.4,146.83,392],'f-horn':[110,261.63,440],trombone:[82.41,196,392],tuba:[32.7,55,110],euphonium:[65.4,130.81,329.63],'alto-sax':[138.59,261.63,659.25],'tenor-sax':[103.83,220,523.25],'baritone-sax':[65.41,146.83,440],piccolo:[523.25,1046.5,2093]};
const cases=[];
for(const [instrument,freqs] of Object.entries(instruments))for(const rate of [44100,48000])for(const hz of freqs){
 const x=Float32Array.from({length:8192},(_,i)=>{const t=i/rate;return Math.min(1,t/.025)*(.45*Math.sin(2*Math.PI*hz*t)+.23*Math.sin(4*Math.PI*hz*t+.4)+.12*Math.sin(6*Math.PI*hz*t+.8))+.004*(random()-.5)});
 cases.push({instrument,rate,x});
}
for(const {instrument,rate,x} of cases){
 old.resetLivePitch();candidate.resetLivePitch();
 for(let k=0;k<6;k++){
  const a=old.livePitch(x,rate,false,instrument,k*40),b=candidate.livePitch(x,rate,false,instrument,k*40);
  if(!!a!==!!b)presenceMismatch++;
  if(a&&b){const c=Math.abs(1200*Math.log2(a.f/b.f));maxCents=Math.max(maxCents,c);assert(c<.001);}
  frames++;
 }
}
assert.equal(presenceMismatch,0);
console.log('REFLECT_CORRECTNESS '+JSON.stringify({modes,comparisons,maxRelativeBin,maxHz,maxRelPeak,transformCalls,frames,presenceMismatch,maxCents,forcedTrap:true}));
function median(a){return a.slice().sort((x,y)=>x-y)[Math.floor(a.length/2)]}
function bench(engines,fn,reps,rounds=9){
 for(const e of engines)for(let i=0;i<Math.max(5,Math.round(reps/4));i++)fn(e);
 const times=engines.map(()=>[]);
 for(let r=0;r<rounds;r++)for(let j=0;j<engines.length;j++){
  const i=(r+j)%engines.length,t=performance.now();
  for(let k=0;k<reps;k++)fn(engines[i]);
  times[i].push((performance.now()-t)/reps);
 }
 return times.map(median);
}
const engines=[old,paired,candidate];
for(const n of [3528,3840,7056,7680,8192]){
 const x=Float32Array.from({length:n},(_,i)=>Math.sin(i*.031)+.3*Math.cos(i*.117));
 const ms=bench(engines,e=>e.pitchSpectrum(x,48000),350);
 console.log('REFLECT_SPECTRUM '+JSON.stringify({n,baselineUs:ms[0]*1000,pairedUs:ms[1]*1000,reflectUs:ms[2]*1000,totalSpeedup:ms[0]/ms[2],reflectOnlySpeedup:ms[1]/ms[2]}));
}
const ms=bench(engines,e=>{for(const {instrument,rate,x} of cases){e.resetLivePitch();for(let i=0;i<5;i++)e.livePitch(x,rate,false,instrument,i*40)}},1,5);
console.log('REFLECT_TUNER '+JSON.stringify({cases:cases.length,frames:cases.length*5,baselineMs:ms[0],pairedMs:ms[1],reflectMs:ms[2],totalSpeedup:ms[0]/ms[2],reflectOnlySpeedup:ms[1]/ms[2],backend:candidate.pitchReflectButterflies.backend.kind}));
