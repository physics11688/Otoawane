const fs=require('node:fs'),cp=require('node:child_process'),path=require('node:path');
const app=fs.readFileSync('js/app.js','utf8'),start=app.indexOf('function pitchSpectrum('),end=app.indexOf('function syncEcho(',start);
const {performance}=require('node:perf_hooks');
const trial=new Function('const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));'+app.slice(start,end)+fs.readFileSync('scripts/tuner-periodicity.cjs','utf8')+';return tunerExperiment')();

const dir='_pitch_test/expanded',rows=JSON.parse(fs.readFileSync(path.join(dir,'manifest.json'),'utf8')).filter(r=>!(r.instrument==='tuba'&&r.midi===27&&r.dynamics==='ff'));
const modes=['current','wave','sign','dual','strict','rescue','verify','hybrid'],conditions=['clean','weak','white20','white10','white5','breath10','wobble','amplitude','slowAttack','mixed'];
let seed=0x1234abcd;function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
function perturb(x,condition,sr,onset){
 if(condition==='clean')return x;
 let rms=0;for(const v of x)rms+=v*v;rms=Math.sqrt(rms/x.length);
 const y=new Float32Array(x.length),noise=new Float32Array(x.length);let prev=0,nr=0;
 for(let i=0;i<x.length;i++){const a=(rand()+rand()+rand()-1.5);noise[i]=condition==='breath10'||condition==='mixed'?a-prev:a;prev=a;nr+=noise[i]*noise[i]}nr=Math.sqrt(nr/x.length);
 const snr=condition==='white20'?20:condition==='white10'||condition==='breath10'||condition==='mixed'?10:condition==='white5'?5:Infinity;
 const gain=rms/(nr||1)*10**(-snr/20);
 let pos=0;for(let i=0;i<x.length;i++){
  const t=i/sr;
  if(condition==='wobble'||condition==='mixed'){
   // Smooth +/-20-cent time warp: pitch remains inside the nominal semitone
   // if the source itself is in tune. Do not claim precise cent reference.
   pos+=2**((20*Math.sin(2*Math.PI*4.3*t))/1200);
  }else pos=i;
  const k=Math.floor(pos),a=pos-k;let v=k+1<x.length?x[k]*(1-a)+x[k+1]*a:0;
  if(condition==='weak')v*=.015;
  if(condition==='amplitude'||condition==='mixed')v*=.18+.82*(.5+.5*Math.sin(2*Math.PI*3.7*t));
  if(condition==='slowAttack')v*=Math.min(1,Math.max(0,(i-onset)/(sr*.25)));
  y[i]=v+gain*noise[i];
 }
 return y
}
const groups={},details=[];let processed=0;
for(const row of rows){
 const data=cp.execFileSync('ffmpeg',['-nostdin','-v','error','-i',path.join(dir,row.file),'-ac','1','-ar','48000','-f','f32le','pipe:1'],{maxBuffer:64*1024*1024}),x=new Float32Array(data.buffer,data.byteOffset,data.byteLength/4);
 let peak=0;for(const v of x)peak=Math.max(peak,Math.abs(v));
 let onset=0;for(let i=0;i+480<=x.length;i+=480){let s=0;for(let j=i;j<i+480;j++)s+=x[j]*x[j];if(Math.sqrt(s/480)>Math.max(peak*.04,.0001)){onset=i;break}}
 for(const condition of conditions){
  const y=perturb(x,condition,48000,onset),active=modes;
  const counters=Object.fromEntries(active.map(m=>[m,{correct:0,wrong:0,missing:0,octave:0,frames:0,ms:0}]));
  for(let i=8192;i<=x.length;i+=4096){
   const orig=x.subarray(i-8192,i),w=y.subarray(i-8192,i);let sq=0,level=0;for(let j=0;j<w.length;j++){sq+=orig[j]*orig[j];level+=w[j]*w[j]}
   if(Math.sqrt(sq/w.length)<Math.max(peak*.04,.0001))continue;
   for(const mode of active){const r=counters[mode];r.frames++;
    const tick=performance.now();const p=10*Math.log10(Math.max(1e-14,level/w.length))>-76?trial(w,48000,row.instrument,mode):null;
    r.ms+=performance.now()-tick;if(!p||p.confidence<.68){r.missing++;continue}const m=69+12*Math.log2(p.f/440),d=Math.round(m)-row.midi;if(Math.abs(m-row.midi)<.5)r.correct++;else{r.wrong++;if(Math.abs(d)===12)r.octave++}
   }
  }
  for(const [mode,r] of Object.entries(counters)){const key=row.instrument+'/'+condition+'/'+mode,g=groups[key]??={correct:0,wrong:0,missing:0,octave:0,frames:0};for(const k in g)g[k]+=r[k];details.push({instrument:row.instrument,note:row.note,condition,mode,...r})}
 }
 processed++;console.log('PROCESSED '+processed+'/'+rows.length+' '+row.instrument+' '+row.note);
}
for(const [k,v] of Object.entries(groups))console.log('ROBUST '+k+' '+JSON.stringify(v));
fs.writeFileSync('robust-report.json',JSON.stringify({groups,details,seed:'0x1234abcd',note:'Modified professional recordings; not recordings of beginners. Reference is nominal note, not measured f0.'},null,2));
if(!processed)process.exitCode=1;
// Separate negative controls: no pitched input should produce a stable note.
for(const condition of ['silence','white','breath','impulses']){const totals=Object.fromEntries(modes.map(m=>[m,0]));let count=0;for(const instrument of [...new Set(rows.map(r=>r.instrument))])for(let j=0;j<12;j++){let prev=0;const x=Float32Array.from({length:8192},(_,k)=>{const z=(rand()+rand()+rand()-1.5)*.03,v=condition==='silence'?0:condition==='white'?z:condition==='breath'?z-prev:(k%997<4?z:0);prev=z;return v});count++;for(const mode of modes){const q=trial(x,48000,instrument,mode);if(q&&q.confidence>=.68)totals[mode]++}}console.log('NEGATIVE '+condition+' '+JSON.stringify({count,totals}))}
