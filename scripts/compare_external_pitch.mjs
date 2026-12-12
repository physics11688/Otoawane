import fs from 'node:fs';
import cp from 'node:child_process';
import path from 'node:path';
import {performance} from 'node:perf_hooks';
import {PitchDetector} from 'pitchy';
import Pitchfinder from 'pitchfinder';
import swipe from '@audio/pitch-swipe';
const app=fs.readFileSync('js/app.js','utf8');
const detect=new Function('const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));'+app.slice(app.indexOf('function pitchSpectrum('),app.indexOf('function syncEcho('))+';return detectPitch')();
const sr=48000,N=8192,mpm=PitchDetector.forFloat32Array(N),yin=Pitchfinder.YIN({sampleRate:sr});
function swipeHz(v){return typeof v==='number'?v:Array.isArray(v)?v[0]:v?.freq??v?.frequency??v?.pitch??v?.f0??v?.hz??v?.f}
const modes={
 otoawane:(w,i)=>{const p=detect(w,sr,false,i);return p&&p.confidence>=.68?p.f:null},
 pitchy:w=>{const [f,c]=mpm.findPitch(w,sr);return c>=.8?f:null},
 yin:w=>yin(w),
 swipe:w=>swipeHz(swipe(w,{fs:sr,minFreq:27,maxFreq:4000}))
};
const sanity=Float32Array.from({length:N},(_,i)=>.4*Math.sin(2*Math.PI*440*i/sr));
for(const [name,fn] of Object.entries(modes)){const f=fn(sanity,'bb-trumpet');console.log('SANITY',name,f);if(!Number.isFinite(f)||Math.abs(f-440)>15)throw Error('Invalid detector adapter: '+name)}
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

const dir='_pitch_test/expanded',rows=JSON.parse(fs.readFileSync(path.join(dir,'manifest.json'),'utf8')).filter(r=>!(r.instrument==='tuba'&&r.midi===27&&r.dynamics==='ff'));
const conditions=['clean','weak','white20','white10','white5','breath10','wobble','amplitude','slowAttack','mixed'],groups={},details=[];
for(const row of rows){
 const b=cp.execFileSync('ffmpeg',['-nostdin','-v','error','-i',path.join(dir,row.file),'-ac','1','-ar',String(sr),'-f','f32le','pipe:1'],{maxBuffer:64*1024*1024}),x=new Float32Array(b.buffer,b.byteOffset,b.byteLength/4);
 let peak=0;for(const v of x)peak=Math.max(peak,Math.abs(v));
 let onset=0;for(let i=0;i+480<=x.length;i+=480){let q=0;for(let j=i;j<i+480;j++)q+=x[j]*x[j];if(Math.sqrt(q/480)>Math.max(peak*.04,.0001)){onset=i;break}}
 for(const condition of conditions){const y=perturb(x,condition,sr,onset),rs=Object.fromEntries(Object.keys(modes).map(k=>[k,{frames:0,correct:0,wrong:0,missing:0,octave:0,ms:0}]));
 for(let i=N;i<=x.length;i+=4096){const orig=x.subarray(i-N,i),w=y.subarray(i-N,i);let q=0;for(const v of orig)q+=v*v;if(Math.sqrt(q/N)<Math.max(peak*.04,.0001))continue;
 for(const [mode,fn] of Object.entries(modes)){const r=rs[mode];r.frames++;const t=performance.now(),f=fn(w,row.instrument);r.ms+=performance.now()-t;if(!Number.isFinite(f)||f<=0){r.missing++;continue}const m=69+12*Math.log2(f/440),d=Math.round(m)-row.midi;if(Math.abs(m-row.midi)<.5)r.correct++;else{r.wrong++;if(Math.abs(d)===12)r.octave++}}
 }
 for(const [mode,r] of Object.entries(rs)){const k=row.instrument+'/'+condition+'/'+mode,g=groups[k]??={frames:0,correct:0,wrong:0,missing:0,octave:0,ms:0};for(const key in g)g[key]+=r[key];details.push({file:row.file,instrument:row.instrument,condition,mode,...r})}
 }
 console.log('PROCESSED',row.file);
}
for(const [k,v] of Object.entries(groups))console.log('COMPARE '+k+' '+JSON.stringify(v));
fs.writeFileSync('external-pitch-report.json',JSON.stringify({groups,details,reference:'nominal MIDI, not measured f0',thresholds:{pitchy:.8,otoawane:.68,yin:'library default',swipe:'library default'}},null,2));
if(!details.length)throw Error('No test recordings');
