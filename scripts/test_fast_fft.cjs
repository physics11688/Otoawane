const fs=require('node:fs'),assert=require('node:assert/strict'),{performance}=require('node:perf_hooks');
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
function referenceSpectrum(x,rate){
 const n=2**Math.ceil(Math.log2(x.length*2)),re=new Float64Array(n),im=new Float64Array(n);
 for(let i=0;i<x.length;i++)re[i]=x[i]*(.5-.5*Math.cos(2*Math.PI*i/(x.length-1)));
 for(let i=1,j=0;i<n;i++){let bit=n>>1;for(;j&bit;bit>>=1)j^=bit;j^=bit;if(i<j){const q=re[i];re[i]=re[j];re[j]=q}}
 for(let len=2;len<=n;len*=2){const half=len/2,angle=-2*Math.PI/len,wr=Math.cos(angle),wi=Math.sin(angle);for(let i=0;i<n;i+=len){let ar=1,ai=0;for(let j=0;j<half;j++){const a=i+j,b=a+half,vr=re[b]*ar-im[b]*ai,vi=re[b]*ai+im[b]*ar;re[b]=re[a]-vr;im[b]=im[a]-vi;re[a]+=vr;im[a]+=vi;const next=ar*wr-ai*wi;ai=ar*wi+ai*wr;ar=next}}}
 const mag=new Float64Array(n/2);let peak=0;for(let i=1;i<mag.length;i++){mag[i]=Math.hypot(re[i],im[i]);peak=Math.max(peak,mag[i])}
 const peaks=[];for(let i=2;i<mag.length-1;i++)if(mag[i]>peak*.012&&mag[i]>=mag[i-1]&&mag[i]>mag[i+1]){const l=mag[i-1],c=mag[i],r=mag[i+1],den=l-2*c+r,shift=den?clamp(.5*(l-r)/den,-.5,.5):0;peaks.push({f:(i+shift)*rate/n,a:c})}
 return {peaks,peak,width:rate/x.length};
}

const app=fs.readFileSync('js/app.js','utf8');
const engine=new Function('const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));'+app.slice(app.indexOf('function pitchSIMD('),app.indexOf('// Pitch candidates'))+';return {pitchSpectrum,pitchSIMD,pitchSIMDButterflies,pitchFFTPlan}')();
const fast=engine.pitchSpectrum;const wasm=engine.pitchSIMD();assert(wasm,'SIMD module must validate in benchmark');
const inputs=[];for(const sr of [44100,48000])for(const n of [2048,3528,3840,7056,7680,8192])for(const hz of [32.7,65.4,146.8,261.63,442,932.3,1760,2500])inputs.push([Float32Array.from({length:n},(_,i)=>Math.sin(2*Math.PI*hz*i/sr)+.28*Math.sin(4*Math.PI*hz*i/sr)+.4*Math.sin(6*Math.PI*hz*i/sr)),sr]);
let maxHz=0,maxRel=0;for(const [x,sr] of inputs){const a=referenceSpectrum(x,sr),b=fast(x,sr);assert.equal(a.peaks.length,b.peaks.length);a.peaks.forEach((p,i)=>{maxHz=Math.max(maxHz,Math.abs(p.f-b.peaks[i].f));maxRel=Math.max(maxRel,Math.abs(p.a-b.peaks[i].a)/a.peak)})}assert(maxHz<1e-6&&maxRel<1e-9);
function time(fn){for(const x of inputs)fn(...x);const t=performance.now();for(let i=0;i<5;i++)for(const x of inputs)fn(...x);return performance.now()-t}
const originalMs=time(referenceSpectrum),simdMs=time(fast);engine.pitchSIMD.ready=null;const optimizedMs=time(fast);console.log(JSON.stringify({cases:inputs.length,maxHz,maxRel,originalMs,optimizedMs,speedup:originalMs/optimizedMs,simdMs,simdSpeedup:optimizedMs/simdMs}));

const wasmSaved=wasm;const fresh=()=>{engine.pitchSIMD.ready=wasmSaved;engine.pitchSIMDButterflies.lastMemory=null};
let state=12345;const rand=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296};
const extra=[];for(const sr of [32000,44100,48000,96000])for(const n of [127,255,1023,2049,3073,4095,4096,8191,8192,12000]){extra.push([Float32Array.from({length:n},(_,i)=>.3*Math.sin(i*2*Math.PI*440/sr)+.04*(rand()-.5)),sr]);extra.push([new Float32Array(n),sr])}
function equivalent(a,b){assert.equal(a.peaks.length,b.peaks.length);assert(Math.abs(a.peak-b.peak)<=1e-9*Math.max(1,a.peak));for(let i=0;i<a.peaks.length;i++){assert(Math.abs(a.peaks[i].f-b.peaks[i].f)<1e-5);assert(Math.abs(a.peaks[i].a-b.peaks[i].a)<1e-9*Math.max(1,a.peak))}}
for(const [x,sr] of extra){const ref=referenceSpectrum(x,sr);fresh();equivalent(ref,fast(x,sr));assert(engine.pitchSIMD());engine.pitchSIMD.ready=null;equivalent(ref,fast(x,sr))}
fresh();const [x,sr]=extra[10];engine.pitchSIMD.ready={memory:wasmSaved.memory,fft(){throw Error('injected trap')}};equivalent(referenceSpectrum(x,sr),fast(x,sr));assert.equal(engine.pitchSIMD(),null);
for(const n of [0,1])assert.equal(fast(new Float32Array(n),48000).peaks.length,0);
fresh();for(let i=0;i<32;i++){const x=Float32Array.from({length:3000+i},(_,j)=>Math.sin(j*.04));equivalent(referenceSpectrum(x,48000),fast(x,48000));assert(engine.pitchSIMD())}assert(engine.pitchFFTPlan.cache.size<=16);
console.log('FFT_REGRESSION '+JSON.stringify({extraCases:extra.length,forcedTrap:true,cacheBound:16,cacheEvictionCases:32}));
