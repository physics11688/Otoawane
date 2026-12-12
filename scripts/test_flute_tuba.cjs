const fs=require('node:fs'),cp=require('node:child_process'),path=require('node:path');
const app=fs.readFileSync('js/app.js','utf8'),start=app.indexOf('function pitchSpectrum('),end=app.indexOf('function syncEcho(',start);
const api=new Function('const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));'+app.slice(start,end)+';return {detectPitch,pitchSpectrum,candidateWindPeriod,candidateAutocorrelation}')();
const dir='_pitch_test/expanded',rows=JSON.parse(fs.readFileSync(path.join(dir,'manifest.json'),'utf8')).filter(r=>['flute','tuba'].includes(r.instrument));
// Exclude only the previously identified Iowa ff Eb1 tuba recording from scoring.
// Its labelled pitch disagrees with all tested estimators; retain the raw audio.
const excluded=rows.filter(r=>r.instrument==='tuba'&&r.midi===27&&r.dynamics==='ff');
console.log('EXCLUDED '+JSON.stringify(excluded.map(r=>({file:r.file,note:r.note,reason:'label disputed; user-directed exclusion'}))));
function flute(w,sr,mode){
 const p=api.candidateWindPeriod(w,sr,.16,'flute',1);
 if(mode==='current')return p;
 const short=api.candidateWindPeriod(w,sr,.085,'flute',1);
 const relaxed=api.candidateWindPeriod(w,sr,.16,'flute',0);
 const loose=api.candidateWindPeriod(w,sr,.16,'flute',2);
 const y=api.candidateAutocorrelation(w,sr,.085,'flute');
 const valid=q=>q&&q.confidence>=.68,agree=(a,b)=>valid(a)&&valid(b)&&Math.abs(Math.log2(a.f/b.f))<.035;
 if(mode==='short')return short;
 if(mode==='fallback')return valid(p)?p:agree(short,relaxed)?short:agree(relaxed,loose)?relaxed:null;
 if(mode==='consensus'){
  if(valid(p)&&agree(p,short))return p;
  if(agree(short,relaxed)&&agree(short,y))return short;
  return valid(p)?p:agree(relaxed,loose)?relaxed:null;
 }
 if(mode==='octaveguard'){
  if(valid(p)&&valid(short)&&Math.abs(Math.abs(Math.log2(short.f/p.f))-1)<.035&&agree(short,relaxed)&&agree(short,y))return short;
  return valid(p)?p:agree(short,relaxed)?short:agree(relaxed,loose)?relaxed:null;
 }
 return p;
}
const groups={};
for(const row of rows.filter(r=>!excluded.includes(r))){
 const data=cp.execFileSync('ffmpeg',['-nostdin','-v','error','-i',path.join(dir,row.file),'-ac','1','-ar','48000','-f','f32le','pipe:1'],{maxBuffer:64*1024*1024}),x=new Float32Array(data.buffer,data.byteOffset,data.byteLength/4);
 let peak=0;for(const v of x)peak=Math.max(peak,Math.abs(v));
 const modes=row.instrument==='tuba'?['current','80','160','240','320','480']:['current','short','fallback','consensus','octaveguard'];
 let onset=-1;for(let i=0;i+480<=x.length;i+=480){let s=0;for(let k=i;k<i+480;k++)s+=x[k]*x[k];if(Math.sqrt(s/480)>Math.max(peak*.04,.0001)){onset=i;break}}
 if(onset<0)continue;
 const counts=Object.fromEntries(modes.map(m=>[m,{correct:0,wrong:0,missing:0,frames:0,errors:{},attack:{correct:0,wrong:0,missing:0},steady:{correct:0,wrong:0,missing:0}}]));
 for(let i=8192;i<=x.length;i+=4096){
 const w=x.subarray(i-8192,i);let s=0;for(const v of w)s+=v*v;if(Math.sqrt(s/w.length)<Math.max(peak*.04,.0001))continue;
 for(const mode of modes){
 let p;if(row.instrument==='flute')p=flute(w,48000,mode);else if(mode==='current')p=api.detectPitch(w,48000,false,'tuba');else{
 const seconds=Number(mode)/1000,b=x.subarray(Math.max(0,i-Math.round(48000*seconds)),i),a=api.candidateWindPeriod(b,48000,seconds,'tuba',0),y=api.candidateAutocorrelation(b,48000,seconds,'tuba');p=!a?y:!y?a:Math.abs(Math.log2(a.f/y.f))<.03?a:y.confidence>.91?y:a;
 }
 const r=counts[mode],phase=i-onset<48000*.30?'attack':'steady';r.frames++;let key='missing';if(p&&p.confidence>=.68){const m=69+12*Math.log2(p.f/440);key=Math.abs(m-row.midi)<.5?'correct':'wrong';if(key==='wrong'){const d=Math.round(m);r.errors[d]=(r.errors[d]||0)+1}}r[key]++;r[phase][key]++;
 }
 }
 console.log('NOTE '+JSON.stringify({instrument:row.instrument,note:row.note,midi:row.midi,counts}));
 for(const [mode,r] of Object.entries(counts)){const k=row.instrument+'/'+mode,g=groups[k]??={correct:0,wrong:0,missing:0,frames:0,attack:{correct:0,wrong:0,missing:0},steady:{correct:0,wrong:0,missing:0}};for(const key of ['correct','wrong','missing','frames'])g[key]+=r[key];for(const phase of ['attack','steady'])for(const key of ['correct','wrong','missing'])g[phase][key]+=r[phase][key]}
}
for(const [k,g] of Object.entries(groups))console.log('FOCUS '+k+' '+JSON.stringify(g));
