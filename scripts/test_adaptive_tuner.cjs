const fs=require('node:fs'),cp=require('node:child_process'),{performance}=require('node:perf_hooks');
const app=fs.readFileSync('js/app.js','utf8'),lib=fs.readFileSync('scripts/tuner-periodicity.cjs','utf8');
const api=new Function('const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));'+app.slice(app.indexOf('function pitchSpectrum('),app.indexOf('function syncEcho('))+lib+fs.readFileSync('scripts/adaptive-tuner.cjs','utf8')+';return {detectPitch,tunerPeriod,adaptiveCandidates,adaptiveTracker}')();
const valid=p=>p&&p.confidence>=.68,near=(a,b)=>valid(a)&&valid(b)&&Math.abs(Math.log2(a.f/b.f))<.025,note=p=>valid(p)?Math.round(69+12*Math.log2(p.f/440)):null;
function tracker(mode){let last=null,pending=null,count=0,absent=0;return (p,q)=>{
 if(mode==='current')return p;
 if(mode==='verify')return near(p,q)?p:null;
 if(mode==='rescue')return valid(p)?p:q;
 const c=near(p,q)?p:valid(p)?p:valid(q)?q:null;
 if(!valid(c)){if(++absent>=2){last=null;pending=null;count=0}return null}absent=0;
 const m=note(c);if(last!==null&&m===last){pending=null;count=0;return c}
 if(near(p,q)){last=m;pending=null;count=0;return c}
 if(pending===m)count++;else{pending=m;count=1}
 const need=last!==null&&Math.abs(m-last)===12?(mode==='track3'?3:2):2;
 if(count>=need){last=m;pending=null;count=0;return c}
 return null
}}
const decode=file=>{const b=cp.execFileSync('ffmpeg',['-nostdin','-v','error','-i',file,'-ac','1','-ar','48000','-f','f32le','pipe:1'],{maxBuffer:128*1024*1024});return new Float32Array(b.buffer,b.byteOffset,b.byteLength/4)};
const adaptiveModes=['short40','mid80','mid120','fast','stable','vote'];const modes=['current','verify','rescue','track2','track3',...adaptiveModes],totals={},speeds={};
function stat(key){return totals[key]??={correct:0,wrong:0,missing:0,octave:0,rest:0,falseRest:0,notes:0,hit:0,delaySum:0,jumps:0,jumpHit:0,shortNotes:0,shortHit:0}}
function timed(k,fn){const t=performance.now(),p=fn(),dt=performance.now()-t;(speeds[k]??=[]).push(dt);return p}
function run(x,events,i,source){
 const trackers=Object.fromEntries(modes.map(m=>[m,adaptiveModes.includes(m)?api.adaptiveTracker(m):tracker(m)])),hits=Object.fromEntries(modes.map(m=>[m,new Map()]));let idx=0;
 for(let end=8192;end<=x.length;end+=1920){const t=end/48000,w=x.subarray(end-8192,end);while(idx<events.length&&events[idx].end<=t)idx++;const e=events[idx],active=e&&e.start<=t&&t<e.end,stable=active&&t>=e.start+.085&&t<=e.end-.015;
 const p=timed(i+'/current',()=>api.detectPitch(w,48000,false,i)),q=timed(i+'/dual',()=>api.tunerPeriod(w,48000,i,'dual'));
 const z=timed(i+'/adaptive-total',()=>api.adaptiveCandidates(w,48000,i));
 for(const m of modes){const out=timed(i+'/'+m+'/state',()=>adaptiveModes.includes(m)?trackers[m](z):trackers[m](p,q)),s=stat(source+'/'+i+'/'+m),f=valid(out)?out.f:0;
 if(active&&f&&Math.abs(1200*Math.log2(f/e.f))<50&&!hits[m].has(idx))hits[m].set(idx,t-e.start);
 if(stable){if(!f)s.missing++;else if(Math.abs(1200*Math.log2(f/e.f))<50)s.correct++;else{s.wrong++;if(Math.abs(Math.abs(1200*Math.log2(f/e.f))-1200)<50)s.octave++}}
 else if(!active&&(!e||e.start-t>.17)&&(idx===0||t-events[idx-1].end>.17)){s.rest++;if(f)s.falseRest++}
 }}
 for(const m of modes){const s=stat(source+'/'+i+'/'+m);events.forEach((e,j)=>{const h=hits[m].get(j);if(e.end-e.start<.12){if(e.end-e.start>=.04){s.shortNotes++;if(h!==undefined)s.shortHit++}return}s.notes++;if(h!==undefined){s.hit++;s.delaySum+=h*1000}if(j&&Math.abs(Math.abs(1200*Math.log2(e.f/events[j-1].f))-1200)<50){s.jumps++;if(h!==undefined)s.jumpHit++}})}
}
const rows=JSON.parse(fs.readFileSync('scripts/itm-flute-manifest.json'));for(const r of rows){const events=fs.readFileSync('_pitch_test/continuous/'+r.id+'.txt','utf8').split(/\r?\n/).map(l=>l.split('\t')).map(a=>({start:+a[2],end:+a[3],f:+a[7]})).filter(e=>Number.isFinite(e.start)&&e.end>e.start&&e.f>0).sort((a,b)=>a.start-b.start);if(!events.length)throw Error('empty annotation '+r.id);run(decode('_pitch_test/continuous/'+r.id+'.wav'),events,'flute','ITM');console.log('ITM '+r.id+' '+events.length)}
// Controlled sequences constructed from actual isolated recordings, not natural scales.
// Use known note labels and explicit splice boundaries to quantify transition delay.
const dir='_pitch_test/expanded',manifest=JSON.parse(fs.readFileSync(dir+'/manifest.json')).filter(r=>!(r.instrument==='tuba'&&r.midi===27&&r.dynamics==='ff'));
for(const i of [...new Set(manifest.map(r=>r.instrument))]){
 const rr=manifest.filter(r=>r.instrument===i).sort((a,b)=>a.midi-b.midi),pair=rr.flatMap(a=>rr.filter(b=>b.midi===a.midi+12).map(b=>[a,b]))[0];if(!pair){console.log('NO_OCTAVE_PAIR '+i);continue}
 const cache=new Map();for(const r of pair){const x=decode(dir+'/'+r.file);let max=0;for(const v of x)max=Math.max(max,Math.abs(v));let onset=0;for(let k=0;k+480<x.length;k+=480){let e=0;for(let j=k;j<k+480;j++)e+=x[j]*x[j];if(Math.sqrt(e/480)>max*.04){onset=k;break}}const y=x.slice(onset,Math.min(x.length,onset+24000));if(y.length<12000)throw Error('short '+r.file);cache.set(r,y)}
 const chunks=[],events=[];let offset=0;for(const r of [pair[0],pair[1],pair[0],pair[1],pair[1],pair[0]]){const y=cache.get(r);chunks.push(y);events.push({start:offset/48000,end:(offset+y.length)/48000,f:440*2**((r.midi-69)/12)});offset+=y.length}const x=new Float32Array(offset);let k=0;for(const y of chunks){x.set(y,k);k+=y.length}run(x,events,i,'spliced');
}
for(const [k,v] of Object.entries(totals))console.log('SEQUENCE '+k+' '+JSON.stringify(v));
for(const [k,v] of Object.entries(speeds)){v.sort((a,b)=>a-b);const s={n:v.length,mean:v.reduce((a,b)=>a+b,0)/v.length,p50:v[Math.floor(v.length*.5)],p95:v[Math.floor(v.length*.95)],max:v.at(-1)};if(!(s.mean>0))throw Error('invalid timer '+k);console.log('SPEED '+k+' '+JSON.stringify(s))}
fs.writeFileSync('adaptive-report.json',JSON.stringify({totals,speeds:Object.fromEntries(Object.entries(speeds).map(([k,v])=>[k,{n:v.length,mean:v.reduce((a,b)=>a+b,0)/v.length,p95:v[Math.floor(v.length*.95)]}]))},null,2));
