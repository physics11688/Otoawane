// node tests/sustain.cjs [instrument:mono-48000-f32le.raw ...]
const assert=require('node:assert/strict'),fs=require('node:fs');
const src=fs.readFileSync('js/app.js','utf8');
const engine=Function('const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));'+
 src.slice(src.indexOf('function pitchSIMD('),src.indexOf('function syncEcho('))+
 ';return {livePitch,baselinePitch,resetLivePitch,sustainRanges}')();
const {livePitch,baselinePitch,resetLivePitch,sustainRanges}=engine;
const median=a=>a.sort((a,b)=>a-b)[Math.floor(a.length/2)];
function bench(id,sr,x){
 const frames=[];
 for(let j=8192;j<=x.length;j+=Math.round(sr*.04))frames.push(x.subarray(j-8192,j));
 function run(f){
  resetLivePitch();
  const start=performance.now(),out=frames.map((w,k)=>f(w,sr,false,id,k*40));
  return {out,time:performance.now()-start};
 }
 const base=run(baselinePitch).out,trial=run(livePitch).out;
 let missing=0,shift=0,worst=0,changed=0;
 base.forEach((p,k)=>{
  const q=trial[k];
  if(!p||!q){if(p!==q)missing++;return}
  const diff=Math.abs(1200*Math.log2(p.f/q.f));
  if(diff>0)changed++;
  if(diff>50)shift++;
  worst=Math.max(worst,diff);
 });
 const ratios=[];
 for(let j=0;j<9;j++){
  const a=j%2?[livePitch,baselinePitch]:[baselinePitch,livePitch];
  const times=a.map(f=>run(f).time);
  ratios.push(times[j%2]/times[1-j%2]);
 }
 console.log(id,sr,frames.length,changed,missing,shift,worst.toFixed(2),median(ratios).toFixed(2));
 if(missing||shift||worst>5)process.exitCode=1;
}
console.log('profile Hz frames changed presenceMismatch over50c maxCents medianSpeedup');
for(const [i,[lo,hi]] of sustainRanges)for(const sr of [44100,48000]){
 let phase=0;
 const x=Float32Array.from({length:sr*3},(_,j)=>{
  const t=j/sr,f=lo*1.2*(t<1?1:t<1.5?2:t<2?3:t<2.5?1.5:1+.02*Math.sin(33*t));
  phase+=2*Math.PI*f/sr;
  return t<.12||t>2.9?0:.2*(Math.sin(phase)+.6*Math.sin(2*phase)+.3*Math.sin(3*phase));
 });
 bench(i,sr,x);
 const w=x.subarray(sr-8192,sr);
 resetLivePitch();
 for(const t of [0,40,80,120,160,400]){
  const p=livePitch(w,sr,false,i,t);
  if(t%160===0||t===400)assert.deepEqual(p,baselinePitch(w,sr,false,i));
 }
 assert.equal(livePitch(new Float32Array(8192),sr,false,i,440),null);
 assert.deepEqual(livePitch(w,sr,true,i,480),baselinePitch(w,sr,true,i));
}
for(const arg of process.argv.slice(2)){
 const [i,path]=arg.split(':');assert(sustainRanges.has(i));
 const b=fs.readFileSync(path);bench(i,48000,new Float32Array(b.buffer,b.byteOffset,b.length/4));
}
