const fs=require('node:fs'),cp=require('node:child_process'),path=require('node:path');
const app=fs.readFileSync('js/app.js','utf8'),start=app.indexOf('function pitchSpectrum('),end=app.indexOf('function syncEcho(',start);
const detect=new Function('const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));'+app.slice(start,end)+';return detectPitch')();
const dir='_pitch_test/expanded',rows=JSON.parse(fs.readFileSync(path.join(dir,'manifest.json'),'utf8'));
// Exclude only the previously identified Iowa ff Eb1 tuba recording from scoring.
// Its labelled pitch disagrees with all tested estimators; retain the raw audio.
const excluded=rows.filter(r=>r.instrument==='tuba'&&r.midi===27&&r.dynamics==='ff');
console.log('EXCLUDED '+JSON.stringify(excluded.map(r=>({file:r.file,note:r.note,reason:'label disputed; user-directed exclusion'}))));
const groups={},details=[];
for(const row of rows.filter(r=>!excluded.includes(r))){
 const b=cp.execFileSync('ffmpeg',['-nostdin','-v','error','-i',path.join(dir,row.file),'-ac','1','-ar','48000','-f','f32le','pipe:1'],{maxBuffer:64*1024*1024});
 const x=new Float32Array(b.buffer,b.byteOffset,Math.floor(b.byteLength/4));let peak=0;for(const v of x)peak=Math.max(peak,Math.abs(v));
 const r={instrument:row.instrument,dynamics:row.dynamics,note:row.note,correct:0,wrong:0,missing:0,octave:0,twelfth:0,frames:0};
 for(let i=8192;i<=x.length;i+=4096){const w=x.subarray(i-8192,i);let sq=0;for(const v of w)sq+=v*v;if(Math.sqrt(sq/w.length)<Math.max(peak*.04,.0001))continue;
 r.frames++;const p=detect(w,48000,false,row.instrument);if(!p||p.confidence<.68){r.missing++;continue}const m=69+12*Math.log2(p.f/440),d=Math.round(m)-row.midi;if(Math.abs(m-row.midi)<.5)r.correct++;else{r.wrong++;if(Math.abs(d)===12)r.octave++;if(Math.abs(d)===19)r.twelfth++}}
 details.push(r);const k=row.instrument+'/'+row.dynamics,g=groups[k]??={files:0,correct:0,wrong:0,missing:0,octave:0,twelfth:0,frames:0};g.files++;for(const key of ['correct','wrong','missing','octave','twelfth','frames'])g[key]+=r[key];
}
for(const [key,g] of Object.entries(groups))console.log('GROUP '+key+' '+JSON.stringify(g));
const total={files:0,correct:0,wrong:0,missing:0,octave:0,twelfth:0,frames:0};for(const g of Object.values(groups))for(const k in total)total[k]+=g[k];
console.log('EXPANDED_TOTAL '+JSON.stringify(total));fs.writeFileSync('pitch-report.json',JSON.stringify({total,groups,details,excluded},null,2));if(!total.frames)process.exitCode=1;
