
function adaptiveCandidates(w,sr,i){
 const min={'flute':245,'oboe':215,'bb-clarinet':135,'bb-trumpet':145,'bassoon':45,'f-horn':45,'trombone':40,'tuba':27}[i]||30;
 const win=ms=>w.subarray(Math.max(0,w.length-Math.round(sr*ms/1000)));
 const ms=Math.max(40,Math.ceil(4000/min)),short=win(ms),mid=win(Math.max(80,ms)),long=win(120);
 const p=detectPitch(w,sr,false,i),q=tunerPeriod(w,sr,i,'dual');
 const a=tunerPeriod(short,sr,i,'wave'),b=tunerPeriod(mid,sr,i,'wave'),c=detectPitch(mid,sr,false,i),d=detectPitch(long,sr,false,i);
 // Short-window spectral estimate and independent periodicity.
 const e=detectPitch(short,sr,false,i);
 let energy=0,old=0;for(let k=w.length-Math.min(w.length,Math.round(sr*.02));k<w.length;k++)energy+=w[k]*w[k];
 const n=Math.min(Math.round(sr*.02),Math.floor(w.length/2));for(let k=w.length-2*n;k<w.length-n;k++)old+=w[k]*w[k];
 return {p,q,a,b,c,d,e,ms,level:10*Math.log10(Math.max(1e-14,energy/n)),drop:energy/(old+1e-12)}
}
function adaptiveTracker(mode){
 let last=null,pending=null,count=0,empty=0;
 const ok=p=>p&&p.confidence>=.68,near=(p,q)=>ok(p)&&ok(q)&&Math.abs(Math.log2(p.f/q.f))<.025;
 const midi=p=>Math.round(69+12*Math.log2(p.f/440));
 return z=>{
  if(z.level<-76){last=null;pending=null;count=0;return null}
  const {p,q,a,b,c,d,e}=z;
  if(mode==='short40')return ok(e)?e:a;
  if(mode==='mid80')return ok(c)?c:b;
  if(mode==='mid120')return d;
  const votes=[{p:e,w:3},{p:a,w:2},{p:c,w:2},{p:b,w:1.5},{p:d,w:1},{p:p,w:1},{p:q,w:1}].filter(v=>ok(v.p));
  if(!votes.length){if(++empty>=2)last=null;pending=null;count=0;return null}empty=0;
  const clusters=[];for(const v of votes){let g=clusters.find(g=>near(g.p,v.p));if(!g){g={p:v.p,weight:0,items:[]};clusters.push(g)}g.weight+=v.w;g.items.push(v)}
  clusters.sort((a,b)=>b.weight-a.weight);let g=clusters[0];
  const fresh=near(e,a)||near(e,c)||near(a,c);
  const recent=ok(e)?e:a;
  if(mode==='fast'&&fresh&&ok(recent)){const h=clusters.find(g=>near(g.p,recent));if(h&&h.weight>=4)g=h}
  if(mode==='stable'&&last!==null){const h=clusters.find(g=>midi(g.p)===last);if(h&&h.weight>=g.weight-1.5&&!fresh)g=h}
  const chosen=g.items.find(v=>v.p===e)?.p||g.items.find(v=>v.p===c)?.p||g.p,m=midi(chosen);
  if(last===m){pending=null;count=0;return chosen}
  const octave=last!==null&&Math.abs(m-last)===12;
  const shortAgreement=near(chosen,e)&&(near(chosen,a)||near(chosen,c));
  if(mode==='fast'&&shortAgreement&&g.weight>=5){last=m;pending=null;count=0;return chosen}
  if(!octave&&g.weight>=5&&shortAgreement){last=m;pending=null;count=0;return chosen}
  if(octave&&shortAgreement&&near(chosen,b)&&g.weight>=7){last=m;pending=null;count=0;return chosen}
  if(pending===m)count++;else{pending=m;count=1}
  if(count>=2&&g.weight>=3.5){last=m;pending=null;count=0;return chosen}
  return null
 }
}
