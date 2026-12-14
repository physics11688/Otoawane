const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process');
const app=fs.readFileSync('js/app.js','utf8'),start=app.indexOf('function pitchSIMD('),end=app.indexOf('function syncEcho(',start);
const api=new Function('const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));'+app.slice(start,end)+';return {detectPitch,livePitch,resetLivePitch,adaptiveCandidates}')();
const detect=api.detectPitch;
const dir='_pitch_test/iowa',rows=JSON.parse(fs.readFileSync(path.join(dir,'manifest.json'),'utf8'));
const exclusions=JSON.parse(fs.readFileSync(path.join(__dirname,'clarinet_test_exclusions.json'),'utf8'));
const excluded=new Set(exclusions.map(row=>row.note+':'+row.midi));
const legacy={correct:0,wrong:0,missing:0};const totals={files:0,correct:0,wrong:0,missing:0,octave:0,thirdHarmonic:0,frames:0},baseline={correct:0,wrong:0,missing:0};
for(const row of rows){
 if(excluded.has(row.note+':'+row.midi)){console.log('CLARINET_EXCLUDED '+JSON.stringify({note:row.note,file:row.file,midi:row.midi,reason:exclusions.find(x=>x.note===row.note&&x.midi===row.midi).reason}));continue;}
 api.resetLivePitch();
 const data=cp.execFileSync('ffmpeg',['-nostdin','-v','error','-i',path.join(dir,row.file),'-ac','1','-ar','48000','-f','f32le','pipe:1'],{maxBuffer:32*1024*1024}),x=new Float32Array(data.buffer,data.byteOffset,Math.floor(data.byteLength/4));
 let peak=0;for(const v of x)peak=Math.max(peak,Math.abs(v));const counts={correct:0,wrong:0,missing:0,octave:0,thirdHarmonic:0},errors={};
 for(let i=8192;i<=x.length;i+=4096){
  const b=x.subarray(i-8192,i);let rms=0;for(const v of b)rms+=v*v;rms=Math.sqrt(rms/b.length);
  if(rms<Math.max(peak*.04,.0001))continue;
  const old=detect(b,48000);if(!old)baseline.missing++;else if(Math.abs(69+12*Math.log2(old.f/440)-row.midi)<.5)baseline.correct++;else baseline.wrong++;const prev=detect(b,48000,false,'bb-clarinet');if(!prev)legacy.missing++;else if(Math.abs(69+12*Math.log2(prev.f/440)-row.midi)<.5)legacy.correct++;else legacy.wrong++;let sq=0;const n=Math.min(b.length,3456);for(let k=b.length-n;k<b.length;k++)sq+=b[k]*b[k];const db=20*Math.log10(Math.max(1e-7,Math.sqrt(sq/n)));const p=db>-76?api.livePitch(b,48000,false,'bb-clarinet',i/48):(api.resetLivePitch(),null);if(!p||p.confidence<.68){counts.missing++;const z=api.adaptiveCandidates(b,48000,'bb-clarinet');const candidates=Object.fromEntries(['p','q','a','b','c','d','e'].map(k=>[k,z[k]?{midi:69+12*Math.log2(z[k].f/440),confidence:z[k].confidence}:null]));console.log('CLARINET_MISSING '+JSON.stringify({note:row.note,file:row.file,expected:row.midi,ms:i/48,db,level:z.level,drop:z.drop,candidates}));continue}
  const m=69+12*Math.log2(p.f/440),delta=Math.round(m)-row.midi;
  if(Math.abs(m-row.midi)<.5)counts.correct++;
  else{counts.wrong++;if(Math.abs(delta)===12)counts.octave++;if(Math.abs(delta)===19)counts.thirdHarmonic++;errors[delta]=(errors[delta]||0)+1;}
 }
 const frames=counts.correct+counts.wrong+counts.missing;totals.files++;totals.frames+=frames;for(const k in counts)totals[k]+=counts[k];console.log('CLARINET_NOTE '+JSON.stringify({note:row.note,writtenMidi:row.midi+2,...counts,frames,errors}));
}
console.log('CLARINET_TOTAL '+JSON.stringify({...totals,accuracy:totals.correct/totals.frames,baseline,legacy,engine:'livePitch',hopSamples:4096}));
if(!totals.frames||totals.correct/totals.frames<.99)process.exitCode=1;
