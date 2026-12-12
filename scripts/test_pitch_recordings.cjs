// Run against the licensed, labelled real recordings generated for GitHub Pages.
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process');
const app=fs.readFileSync('js/app.js','utf8'),start=app.indexOf('function pitchSpectrum('),end=app.indexOf('function syncEcho(',start);
const detect=new Function('const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));'+app.slice(start,end)+';return detectPitch')();
let total=0,correct=0,wrong=0,missing=0,files=0;
for(const source of ['tinysol','goodsounds']){
 const dir=path.join('_site/assets/models/research',source),manifest=path.join(dir,'manifest.json');if(!fs.existsSync(manifest))continue;
 for(const row of JSON.parse(fs.readFileSync(manifest,'utf8'))){
  if(!Number.isFinite(row.midi))continue;
  const pcm=cp.execFileSync('ffmpeg',['-nostdin','-v','error','-i',path.join(dir,row.file),'-ac','1','-ar','48000','-f','f32le','pipe:1'],{maxBuffer:32*1024*1024}),x=new Float32Array(pcm.buffer,pcm.byteOffset,Math.floor(pcm.byteLength/4));
  let peak=0;for(let i=0;i<x.length;i++)peak=Math.max(peak,Math.abs(x[i]));let good=0,bad=0,none=0;
  for(let i=8192;i<=x.length;i+=4096){const b=x.subarray(i-8192,i);let rms=0;for(const v of b)rms+=v*v;rms=Math.sqrt(rms/b.length);if(rms<peak*.04||rms<.0001)continue;
   const p=detect(b,48000);total++;if(!p){missing++;none++;continue}const m=69+12*Math.log2(p.f/440);if(Math.abs(m-row.midi)<.5){correct++;good++}else{wrong++;bad++}}
  files++;console.log(source,row.instrument,row.note,'correct',good,'wrong',bad,'missing',none);
 }
}
console.log(JSON.stringify({files,total,correct,wrong,missing,accuracy:total?correct/total:null}));
if(!total){console.log('No labelled recording available; real-audio validation not performed.');process.exitCode=1}else if(correct/total<.9){console.log('Real-audio accuracy below 90%; inspect report.');process.exitCode=1}
