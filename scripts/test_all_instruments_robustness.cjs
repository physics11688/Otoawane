const fs=require('node:fs'),cp=require('node:child_process'),path=require('node:path');
const app=fs.readFileSync('js/app.js','utf8'),start=app.indexOf('function pitchSpectrum('),end=app.indexOf('function syncEcho(',start);
const trial=new Function('const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));'+app.slice(start,end)+"\n// Robust flute candidates: tolerate broadband noise without treating a single\n// large spectral peak as proof of the fundamental. Periodicity corroborates.\nfunction robustFlute(buffer,sr,seconds=.16,mode='balanced',instrument='flute'){\n const n=Math.min(buffer.length,Math.round(sr*seconds));if(n<128)return null;\n const x=Float32Array.from(buffer.subarray(buffer.length-n));let mean=0;for(const v of x)mean+=v;mean/=n;let energy=0;\n for(let i=0;i<n;i++){x[i]-=mean;energy+=x[i]*x[i]}if(energy/n<1e-12)return null;\n const sp=pitchSpectrum(x,sr),width=sp.width,ranges={'flute':[245,3500],'oboe':[215,2200],'bb-clarinet':[135,3000],'bassoon':[50,1500],'bb-trumpet':[145,1800],'f-horn':[50,1800],'trombone':[45,1300],'tuba':[27,1100]},[min,max]=ranges[instrument]||[30,3500];\n const peaks=sp.peaks.filter(p=>p.f>=min*.85&&p.f<=Math.min(12000,sr*.46)&&p.a>=sp.peak*.035).sort((a,b)=>b.a-a.a).filter((p,i,all)=>!all.slice(0,i).some(q=>q.a>p.a*4&&Math.abs(p.f-q.f)<width*3.5)).slice(0,12);\n if(!peaks.length)return null;\n const top=peaks[0],candidates=[];\n for(const p of peaks.slice(0,6))for(let h=1;h<=8;h++){const f=p.f/h;if(f>=min&&f<=max&&!candidates.some(q=>Math.abs(q/f-1)<.007))candidates.push(f)}\n function fit(f){\n  const harmonics=new Map();for(const p of peaks){const h=Math.round(p.f/f);if(h<1||h>18)continue;const tol=Math.max(width*.75,p.f*.012),err=Math.abs(p.f-h*f);if(err>tol)continue;const weight=p.a*p.a*(1-.4*(err/tol)**2);if(!harmonics.has(h)||harmonics.get(h).weight<weight)harmonics.set(h,{p,weight})}\n  let sum=0,weighted=0,order=0,gcd=0,first=0;for(const [h,{p,weight}] of harmonics){sum+=weight;weighted+=weight*p.f/h;order+=weight*Math.log2(h);if(h===1)first=p.a/top.a;if(p.a>=top.a*.06)gcd=pitchGCD(gcd,h)}\n  if(!sum||gcd!==1)return null;\n  // Reject missing-fundamental hypotheses without genuinely independent partials.\n  const h=Math.round(top.f/f);if(h>1&&!Array.from(harmonics).some(([k,v])=>pitchGCD(k,h)===1&&v.p.a>=top.a*.06))return null;\n  const total=peaks.reduce((s,p)=>s+p.a*p.a,0);\n  return {f:weighted/sum,coverage:sum/total,order:order/sum,first}\n }\n function periodicity(f){const lag=sr/f,k=Math.floor(lag),a=lag-k;if(k<2||n-k<64)return 0;let cross=0,power=0;for(let i=Math.max(0,n-Math.round(sr*.10)-k);i<n-k-1;i+=3){const y=x[i+k]*(1-a)+x[i+k+1]*a;cross+=x[i]*y;power+=x[i]*x[i]+y*y}return power?2*cross/power:0}\n let best=null;\n for(const f of candidates){let r=fit(f);if(!r)continue;r=fit(r.f);if(!r||r.coverage<.40)continue;const corr=periodicity(r.f);if(corr<(mode==='noise'?.23:.38))continue;\n const score=.70*r.coverage+.30*corr-.025*r.order+.015*Math.sqrt(r.first);\n if(!best||score>best.score)best={...r,corr,score}}\n if(!best)return null;const confidence=clamp(.68*best.coverage+.32*best.corr,0,1);return confidence>=.68?{f:best.f,confidence}:null\n}\n\n// Off-harmonic spectral energy proxy: permit a rescue only with broadband\n// clutter and no contradiction from a reliable conventional estimate.\nfunction fluteNoiseEvidence(w,sr,f){\n const n=Math.min(w.length,Math.round(sr*.16)),x=w.subarray(w.length-n),sp=pitchSpectrum(x,sr);\n let total=0,out=0,count=0;const width=sp.width;\n for(const p of sp.peaks){\n  if(p.f<120||p.f>sr*.45)continue;\n  const h=Math.round(p.f/f),distance=Math.abs(p.f-h*f),a=p.a*p.a;\n  total+=a;\n  if(h<1||distance>Math.max(width*3,p.f*.025)){out+=a;if(p.a>=sp.peak*.025)count++}\n }\n return {fraction:total?out/total:0,count};\n}\n\nfunction robustTrial(w,sr,instrument,mode){\n const p=detectPitch(w,sr,false,instrument);\n if(mode==='current')return p;\n const r=robustFlute(w,sr,.16,mode==='noise'?'noise':'balanced',instrument);\n if(mode==='energy'||mode==='noise')return r;\n if(mode==='rescue')return p&&p.confidence>=.68?p:r;\n if(mode.startsWith('gated')){\n  if(p&&p.confidence>=.68)return p;\n  if(!r)return null;\n  const e=fluteNoiseEvidence(w,sr,r.f);\n  const limit=mode==='gated01'?.01:mode==='gated03'?.03:.06;\n  if(e.fraction<limit||e.count<6)return null;\n  return r;\n }\n if(mode==='agreement'){\n  if(!p||p.confidence<.68)return r;\n  if(!r||Math.abs(Math.log2(p.f/r.f))<.035)return p;\n  const s=robustFlute(w,sr,.085,'balanced',instrument);\n  if(s&&Math.abs(Math.log2(s.f/r.f))<.035&&r.confidence>p.confidence+.10)return r;\n  return p;\n }\n return p\n}"+';return robustTrial')();

const dir='_pitch_test/expanded',rows=JSON.parse(fs.readFileSync(path.join(dir,'manifest.json'),'utf8')).filter(r=>!(r.instrument==='tuba'&&r.midi===27&&r.dynamics==='ff'));
const modes=['current','rescue','gated01','gated03','gated06'],conditions=['clean','weak','white20','white10','white5','breath10','wobble','amplitude','slowAttack','mixed'];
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
  const counters=Object.fromEntries(active.map(m=>[m,{correct:0,wrong:0,missing:0,octave:0,frames:0}]));
  for(let i=8192;i<=x.length;i+=4096){
   const orig=x.subarray(i-8192,i),w=y.subarray(i-8192,i);let sq=0,level=0;for(let j=0;j<w.length;j++){sq+=orig[j]*orig[j];level+=w[j]*w[j]}
   if(Math.sqrt(sq/w.length)<Math.max(peak*.04,.0001))continue;
   for(const mode of active){const r=counters[mode];r.frames++;
    const p=10*Math.log10(Math.max(1e-14,level/w.length))>-76?trial(w,48000,row.instrument,mode):null;
    if(!p||p.confidence<.68){r.missing++;continue}const m=69+12*Math.log2(p.f/440),d=Math.round(m)-row.midi;if(Math.abs(m-row.midi)<.5)r.correct++;else{r.wrong++;if(Math.abs(d)===12)r.octave++}
   }
  }
  for(const [mode,r] of Object.entries(counters)){const key=row.instrument+'/'+condition+'/'+mode,g=groups[key]??={correct:0,wrong:0,missing:0,octave:0,frames:0};for(const k in g)g[k]+=r[k];details.push({instrument:row.instrument,note:row.note,condition,mode,...r})}
 }
 processed++;console.log('PROCESSED '+processed+'/'+rows.length+' '+row.instrument+' '+row.note);
}
for(const [k,v] of Object.entries(groups))console.log('ROBUST '+k+' '+JSON.stringify(v));
fs.writeFileSync('robust-report.json',JSON.stringify({groups,details,seed:'0x1234abcd',note:'Modified professional recordings; not recordings of beginners. Reference is nominal note, not measured f0.'},null,2));
if(!processed)process.exitCode=1;
