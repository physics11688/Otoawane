// Compare FFT peak arrays to an unoptimized transform, including odd lengths.
const fs=require('node:fs'),assert=require('node:assert/strict');
const code=fs.readFileSync('js/app.js','utf8');
const src=code.slice(code.indexOf('function pitchSIMD('),code.indexOf('// Pitch candidates'));
function spectrum(s,scalar){
 return Function('const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));'+s+
 (scalar?'pitchSIMD.ready=null;':'')+'return pitchSpectrum;')();
}
const original=src.replace('packPitchStage(plan,x,re,im);',`
 re.fill(0);im.fill(0);
 for(let i=0;i<x.length;i+=2){
  const j=plan.rev[i/2];re[j]=x[i]*plan.win[i];
  if(i+1<x.length)im[j]=x[i+1]*plan.win[i+1];
 }`).replace('for(let len=4;len<=m;len*=2){const half=len/2,stride=n/len','for(let len=2;len<=m;len*=2){const half=len/2,stride=n/len');
assert(original.includes('for(let len=2;len<=m;'));
const ref=spectrum(original,true),js=spectrum(src,true),simd=spectrum(src,false);
for(const n of [2,3,4,5,63,127,128,129,441,1764,1920,3528,3840,4096,4097,7056,7680,8192,9601,127,3840]){
 const x=Float32Array.from({length:n},(_,i)=>Math.sin(.031*i)+Math.cos(i*.23)+.03*Math.sin(i*i));
 for(const z of [x,new Float32Array(n)]){
  const expected=ref(z,48000);
  assert.deepEqual(js(z,48000),expected);
  assert.deepEqual(simd(z,48000),expected);
 }
}
console.log('FFT peak arrays matched scalar reference');
