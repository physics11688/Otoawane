
// Independent experimental implementation inspired by public tuner patents,
// not a reproduction of a manufacturer's firmware.
function tunerPeriod(w,sr,instrument,mode='dual'){
 const ranges={flute:[245,3500],piccolo:[500,6500],oboe:[215,2200],'bb-clarinet':[135,3000],'eb-clarinet':[180,3500],'bass-clarinet':[55,2200],'bb-trumpet':[145,1800],'c-trumpet':[150,1900],'f-horn':[45,1800],trombone:[40,1500],euphonium:[35,1500],tuba:[27,1100],bassoon:[45,1500],'alto-sax':[125,1800],'tenor-sax':[80,1400],'baritone-sax':[55,1200],violin:[190,4000],viola:[125,2800],cello:[60,1800],'double-bass':[35,1200]};
 const [min,max]=ranges[instrument]||[30,4000],n=w.length;
 if(n<128)return null;
 // Band limit at the original sample rate before any decimation.
 const factor=Math.max(1,Math.floor(sr/Math.max(12000,max*5))),rate=sr/factor;
 const lp=1-Math.exp(-2*Math.PI*Math.min(sr*.42,Math.max(1600,max*2.3))/sr),hp=1-Math.exp(-2*Math.PI*min*.48/sr);
 const x=new Float32Array(Math.floor(n/factor));let low=0,l1=0,l2=0,raw=0,high=0,j=0,prev=0,crosses=0;
 for(let k=0;k<n;k++){const v=w[k];low+=hp*(v-low);l1+=lp*(v-low-l1);l2+=lp*(l1-l2);raw+=v*v;high+=(v-l2)*(v-l2);if(k&&v*prev<0)crosses++;prev=v;if(k%factor===factor-1)x[j++]=l2}
 let rms=0;for(const v of x)rms+=v*v;rms=Math.sqrt(rms/x.length);if(rms<1e-6)return null;
 // Quantize sign and positive/negative peak regions independently.
 const sign=new Int8Array(x.length),peak=new Int8Array(x.length);let state=0;
 for(let k=0;k<x.length;k++){const v=x[k]/rms;if(v>.12)state=1;else if(v<-.12)state=-1;sign[k]=state;peak[k]=v>.85?1:v<-.85?-1:0}
 const lo=Math.max(2,Math.floor(rate/max)),hi=Math.min(Math.ceil(rate/min),Math.floor(x.length*.40)),span=Math.min(x.length-hi-2,Math.round(rate*.095));
 if(span<64||lo>=hi)return null;
 const start=x.length-hi-span-2,vals=new Float64Array(hi+2),signs=new Float64Array(hi+2),peaks=new Float64Array(hi+2),waves=new Float64Array(hi+2);
 for(let lag=lo-1;lag<=hi+1;lag++){let ss=0,pp=0,pn=0,xy=0,pow=0,ns=0;
 for(let k=start;k<start+span;k+=2){const a=x[k],b=x[k+lag];ss+=sign[k]===sign[k+lag]?1:0;ns++;const u=peak[k],v=peak[k+lag];if(u||v){pn++;if(u===v)pp++}xy+=a*b;pow+=a*a+b*b}
 const sc=2*ss/ns-1,pc=pn?pp/pn:0,wc=pow?2*xy/pow:0;
 signs[lag]=sc;peaks[lag]=pc;waves[lag]=wc;vals[lag]=mode==='wave'?wc:mode==='sign'?sc:.25*sc+.25*pc+.5*wc
 }
 const candidates=[];for(let k=lo;k<=hi;k++){if(vals[k]<vals[k-1]||vals[k]<=vals[k+1])continue;const d=vals[k-1]-2*vals[k]+vals[k+1],delta=d?clamp(.5*(vals[k-1]-vals[k+1])/d,-.5,.5):0;const f=rate/(k+delta);if(f<min||f>max)continue;candidates.push({f,k,score:vals[k],sc:signs[k],pc:peaks[k],wc:waves[k]})}
 if(!candidates.length)return null;
 const best=Math.max(...candidates.map(q=>q.score)),limit=mode==='strict'?.065:.10;
 // Prefer the shortest near-equivalent repeating period, not a fixed note.
 const q=candidates.find(q=>q.score>=best-limit&&q.wc>=.48&&q.sc>=.28&&q.pc>=.28)||candidates.sort((a,b)=>b.score-a.score)[0];
 if(q.wc<.48||q.sc<.25||q.pc<.22)return null;
 // Noise evidence combines broadband residual and excessive zero crossings.
 // It only vetoes low-periodicity candidates; breath plus a periodic tone is valid.
 const noisy=high/Math.max(raw,1e-12)>.65&&crosses*sr/n>q.f*5;
 if(mode==='strict'&&noisy&&q.wc<.75)return null;
 const confidence=clamp(.50*q.wc+.25*q.sc+.25*q.pc,0,1);
 return confidence>=.68?{f:q.f,confidence}:null
}
function tunerExperiment(w,sr,i,mode){
 const p=detectPitch(w,sr,false,i);if(mode==='current')return p;
 if(mode==='wave'||mode==='sign'||mode==='dual'||mode==='strict')return tunerPeriod(w,sr,i,mode);
 const q=tunerPeriod(w,sr,i,'dual'),valid=a=>a&&a.confidence>=.68;
 if(mode==='rescue')return valid(p)?p:q;
 if(mode==='verify')return valid(p)&&valid(q)&&Math.abs(Math.log2(p.f/q.f))<.025?p:null;
 if(mode==='hybrid'){if(!valid(p))return q;if(!valid(q)||Math.abs(Math.log2(p.f/q.f))<.025)return p;const short=tunerPeriod(w.subarray(Math.max(0,w.length-Math.round(sr*.095))),sr,i,'dual');return valid(short)&&Math.abs(Math.log2(q.f/short.f))<.018&&q.confidence>.88&&p.confidence<.78?q:p}
 return p;
}
