
'use strict';const $=id=>document.getElementById(id), clamp=(x,a,b)=>Math.max(a,Math.min(b,x));let analysisLive=null,lastSpectrumPaint=-Infinity,lastSpectrumStats=-Infinity;
let clickWindows=[],lastCleanListen=-Infinity,lastStableEvidence=-Infinity,droneCleanFrom=-Infinity,lastFollowConfirmed=-Infinity,followCandidate=null;let ac,master,metroBus,droneBus,stream,source,analyser,buf,spec,raf=0,metroTimer=0,metroRunning=false,next=0,step=0,gridInterval=0,activeTab='metro',lastMidi=null,stableMidi=null,stableCount=0,droneOn=false,droneOsc=null,droneGain=null,droneMidi=null,listenAfter=0,lastFrame=0,lastValid=0,history=[],lastPitch=null,visualQueue=[],visualRaf=0,activeGrid=null,clickNodes=new Set(),tapTimes=[],metroPending=false,metroGeneration=0,micPending=null,micGeneration=0,dronePending=false,droneGeneration=0,previewGeneration=0, echoQueue=Promise.resolve();
// iOS: Web Audio defaults to an ambient audio session, which can be muted by the silent switch.
let audioNeedsReset=false,audioInterruptTimer=0,micContext=null,micSink=null,micStage='';
// Independent input/output selection; no guessed device names or IDs.
let inputSwitching=false,inputSwitchGeneration=0;
let routeInputId='',routeOutputId='',routeBusy=false,routeScan=0,routeInputs=[],routeOutputs=[],routeChanged=false;
function routeContextSupported(){return typeof (window.AudioContext||window.webkitAudioContext)?.prototype?.setSinkId==='function'}
function routeMediaSupported(){return typeof $('modelAudio')?.setSinkId==='function'}
function routeInputConstraints(){return {echoCancellation:metroRunning&&!$('follow').checked,noiseSuppression:false,autoGainControl:false,channelCount:1,...(routeInputId?{deviceId:{exact:routeInputId}}:{})}}
function routeOptions(select,devices,selected,label){
 const options=[new Option(label,'')];
 for(const [i,d] of devices.entries())if(d.deviceId&&d.deviceId!=='default')options.push(new Option(d.label||(select.id==='audioInput'?'マイク ':'出力機器 ')+(i+1),d.deviceId));
 if(selected&&!options.some(o=>o.value===selected)){const missing=new Option('選択した機器（未検出）',selected);missing.disabled=true;options.push(missing)}
 select.replaceChildren(...options);select.value=selected;
}
function routeTrackStatus(){
 const track=stream?.getAudioTracks()[0],settings=track?.getSettings?.()||{};
 const label=track?.label||routeInputs.find(d=>d.deviceId&&d.deviceId===settings.deviceId)?.label;
 $('audioInputStatus').textContent=track?'使用中（ブラウザ報告）：'+(label||'マイク名は取得できません')+(routeInputId&&settings.deviceId&&settings.deviceId!==routeInputId?' ／ 指定と異なる入力IDです':''):micPending?(micStage||'マイクを準備中…'):'マイク停止中。開始すると使用中の入力を表示します。';
 $('audioInput').disabled=inputSwitching||!!micPending||!routeInputs.some(d=>d.deviceId&&d.deviceId!=='default');
 $('audioRouteMic').disabled=inputSwitching;$('audioRouteMic').textContent=micPending?'準備をキャンセル':track?'マイクを停止':'マイクを開始・機器を確認';
}
function routeOutputStatus(){
 const supported=routeContextSupported(),select=$('audioOutput');
 select.disabled=routeBusy||!supported||(!routeOutputs.some(d=>d.deviceId&&d.deviceId!=='default')&&!routeOutputId);
 $('audioOutputPick').hidden=!supported||typeof navigator.mediaDevices?.selectAudioOutput!=='function';
 $('audioOutputPick').disabled=routeBusy;
 $('audioOutputStatus').textContent=!supported?'出力先は端末側で選択してください（このブラウザではWeb Audioの出力指定不可）。':routeOutputId?'指定：'+(routeOutputs.find(d=>d.deviceId===routeOutputId)?.label||'選択した出力機器')+'（実際の出力先は端末でも確認）'+(routeMediaSupported()?'':'。実録音は端末の設定に従います。'):'端末の現在の出力先に従います。';
}
async function refreshAudioRoutes(){
 const gen=++routeScan;
 try{
  if(!navigator.mediaDevices?.enumerateDevices){$('audioRouteNotice').textContent='機器一覧を取得できません。端末のオーディオ設定を使ってください。';return}
  const list=await navigator.mediaDevices.enumerateDevices();if(gen!==routeScan)return;
  routeInputs=list.filter(d=>d.kind==='audioinput'&&d.deviceId);
  routeOutputs=list.filter(d=>d.kind==='audiooutput'&&d.deviceId);
  routeOptions($('audioInput'),routeInputs,routeInputId,'端末の設定に従う');
  routeOptions($('audioOutput'),routeOutputs,routeOutputId,'端末の設定に従う');
  $('audioRouteNotice').textContent=stream?(routeInputs.some(d=>d.deviceId&&d.deviceId!=='default')?'入力を選ぶと自動でマイクを切り替えます。':'ブラウザから選べる個別の入力はありません。端末側で選択してください。'):routeInputs.some(d=>d.label)?'入力を選んでマイクを開始できます。':'マイクを開始すると、許可を取得して機器一覧を更新します。';
 }catch(e){if(gen===routeScan)$('audioRouteNotice').textContent='機器一覧を取得できません：'+e.message}
 finally{if(gen===routeScan){routeTrackStatus();routeOutputStatus()}}
}
async function applyContextOutput(ctx){
 if(typeof ctx.setSinkId!=='function'){if(routeOutputId)throw Error('このブラウザでは再生先を指定できません。');return}
 if((ctx.sinkId||'')!==routeOutputId)await ctx.setSinkId(routeOutputId);
}
async function applyModelOutput(){
 const element=$('modelAudio');
 if(typeof element.setSinkId==='function'&&(element.sinkId||'')!==routeOutputId)await element.setSinkId(routeOutputId);
}
async function chooseAudioOutput(id){
 if(routeBusy||!routeContextSupported())return;
 routeBusy=true;routeOutputStatus();const old=routeOutputId;routeOutputId=id;
 try{if(ac&&ac.state!=='closed')await applyContextOutput(ac);await applyModelOutput();$('audioRouteNotice').textContent='出力設定を変更しました。端末で実際の出力先を確認してください。'}
 catch(e){routeOutputId=old;try{if(ac&&ac.state!=='closed')await applyContextOutput(ac);await applyModelOutput()}catch{}$('audioRouteNotice').textContent='出力先を変更できません：'+e.message}
 finally{routeBusy=false;routeOptions($('audioOutput'),routeOutputs,routeOutputId,'端末の設定に従う');routeOutputStatus()}
}
async function switchAudioInput(id){
 if(inputSwitching||micPending){$('audioInput').value=routeInputId;return}
 if(id===routeInputId)return;
 const old=routeInputId,wasActive=!!stream;
 if(!wasActive){routeInputId=id;routeTrackStatus();return}
 const gen=++inputSwitchGeneration;
 inputSwitching=true;micButtons(false);
 try{
  stopMic();routeInputId=id;
  $('audioRouteNotice').textContent='入力マイクを切り替え中…';
  const ok=await startMic();
  if(gen!==inputSwitchGeneration||document.hidden)return;
  if(ok){$('audioRouteNotice').textContent='入力マイクを切り替えました。測定を再開しました。';return}
  routeInputId=old;
  const restored=await startMic();
  if(gen!==inputSwitchGeneration||document.hidden)return;
  $('audioRouteNotice').textContent=restored?'切り替えに失敗したため、元のマイクで測定を再開しました。':'切り替えと元のマイクへの復帰に失敗しました。入力機器を確認してください。';
 }finally{
  inputSwitching=false;micButtons(!!micPending);routeTrackStatus();
  routeOptions($('audioInput'),routeInputs,routeInputId,'端末の設定に従う');
 }
}
function initAudioRoutes(){
 $('audioInput').onchange=()=>switchAudioInput($('audioInput').value);
 $('audioOutput').onchange=()=>chooseAudioOutput($('audioOutput').value);
 $('audioOutputPick').onclick=async()=>{try{const device=await navigator.mediaDevices.selectAudioOutput();if(device?.deviceId){routeOutputs=routeOutputs.filter(d=>d.deviceId!==device.deviceId).concat(device);await chooseAudioOutput(device.deviceId)}}catch(e){$('audioRouteNotice').textContent='出力先の選択を完了できませんでした：'+e.message}};
 $('audioRouteRefresh').onclick=refreshAudioRoutes;
 $('routeHeadphones').onchange=()=>{$('follow').checked=$('routeHeadphones').checked;$('follow').onchange()};
 $('audioRouteMic').onclick=async()=>{if(inputSwitching)return;if(micPending){stopMic();return}if(stream){stopMic();await refreshAudioRoutes();return}const ok=await startMic();await refreshAudioRoutes();if(!ok)$('audioRouteNotice').textContent=$('micError').textContent||'マイクを開始できませんでした。'};
 $('iosAudioHelp').hidden=!(/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1));
 $('audioRoutes').addEventListener('toggle',()=>{if($('audioRoutes').open)refreshAudioRoutes()});
 navigator.mediaDevices?.addEventListener?.('devicechange',()=>{routeChanged=true;refreshAudioRoutes()});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshAudioRoutes()});
 routeOutputStatus();refreshAudioRoutes();
}

function setAudioSession(recording){try{const session=navigator.audioSession;if(session){const type=recording?'play-and-record':'playback';if(session.type!==type)session.type=type;}}catch{}}
function releaseAudioSession(){try{if(navigator.audioSession&&navigator.audioSession.type!=='auto')navigator.audioSession.type='auto'}catch{}}
function resetAudioContext(){const previous=ac;routeChanged=false;ac=master=metroBus=droneBus=null;audioNeedsReset=false;clearTimeout(audioInterruptTimer);clickCache.clear();clickWindows=[];lastCleanListen=lastStableEvidence=droneCleanFrom=lastFollowConfirmed=-Infinity;followCandidate=null;if(previous&&previous.state!=='closed')try{previous.close().catch(()=>{})}catch{}}
async function resumeAudio(ctx,prime=false){let timer;try{const resumed=ctx.state==='running'?Promise.resolve():ctx.resume();if(prime){const node=ctx.createBufferSource();node.buffer=ctx.createBuffer(1,128,ctx.sampleRate);node.connect(ctx.destination);node.onended=()=>node.disconnect();node.start(0)}await Promise.race([resumed,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('音声を開始できません。もう一度タップしてください。iPhoneでは消音モードも確認してください。')),3500)})]);if(ctx.state!=='running')throw Error('音声が一時停止しています。もう一度タップしてください。')}finally{clearTimeout(timer)}}
function ensureAudioContext(){if(!ac){const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)throw Error('このブラウザは音声再生に対応していません。');ac=new Audio({latencyHint:'interactive'});master=ac.createGain();master.gain.value=1;const limiter=ac.createWaveShaper();limiter.curve=outputLimitCurve();master.connect(limiter);limiter.connect(ac.destination);metroBus=ac.createGain();metroBus.gain.value=+$('metroVol').value/100;metroBus.connect(master);droneBus=ac.createGain();droneBus.gain.value=+$('droneVol').value/100;droneBus.connect(master);volumes();const ctx=ac;ctx.addEventListener('statechange',()=>{if(ctx!==ac)return;clearTimeout(audioInterruptTimer);if(ctx.state==='running'&&droneOn&&droneMidi!==null){updateDroneNote();return}if(droneOn&&droneMidi!==null&&!document.hidden&&(ctx.state==='suspended'||ctx.state==='interrupted')){outputInterrupts++;followWaiting('音声出力が中断されました。復帰を試みています…');try{ctx.resume().catch(()=>{})}catch{}}if(ctx.state==='closed'||ctx.state==='interrupted'||ctx.state==='suspended'){audioInterruptTimer=setTimeout(()=>{if(ctx!==ac||ctx.state==='running'||micPending||metroPending||dronePending||document.hidden)return;if(metroRunning||stream){stopMetro();audioNeedsReset=true;$('metroError').textContent='音声が中断されました。開始をもう一度押してください。';$('micError').textContent=$('metroError').textContent;if(droneOn)followWaiting('音声出力が中断されています。基準音をOFF→ONにして再開してください。');}},3500)}})}return ac}
function attachInputGraph(){const ctx=micContext;source=ctx.createMediaStreamSource(stream);analyser=ctx.createAnalyser();analyser.fftSize=8192;analyser.smoothingTimeConstant=.06;buf=new Float32Array(analyser.fftSize);spec=new Float32Array(analyser.frequencyBinCount);micSink=ctx.createGain();micSink.gain.value=0;source.connect(analyser);analyser.connect(micSink);micSink.connect(ctx.destination)}
function closeMicContext(){source?.disconnect();analyser?.disconnect();micSink?.disconnect();source=analyser=micSink=null;const ctx=micContext;micContext=null;if(ctx&&ctx.state!=='closed')try{ctx.close().catch(()=>{})}catch{}}
async function rebuildAudioWithInput(){const tracking=droneOn;stopOsc();droneMidi=null;dronePhase='listen';resetFollowEvidence();if(tracking)followWaiting();resetAudioContext();const ctx=ensureAudioContext();await resumeAudio(ctx,true);await applyContextOutput(ctx);return ctx}
async function audio(recording=false){const capture=!!stream||!!micPending;setAudioSession(capture);const idle=!metroRunning;try{if(ac&&idle&&(ac.state==='closed'||(ac.state!=='running'&&(audioNeedsReset||routeChanged||ac.state==='interrupted'))))return await rebuildAudioWithInput();const ctx=ensureAudioContext();await resumeAudio(ctx,true);await applyContextOutput(ctx);routeChanged=false;audioNeedsReset=false;return ctx}catch(e){audioNeedsReset=true;if(idle&&(!stream||stream.active)&&!document.hidden){try{return await rebuildAudioWithInput()}catch(retryError){audioNeedsReset=true;throw retryError}}throw e}}

function volumes(){ $('metroDroneVol').value=$('droneVol').value;$('metroDroneVolText').textContent=$('droneVol').value+'%';for(const [id,bus] of [['metroVol',metroBus],['droneVol',droneBus]]){const n=+$ (id).value;$(id+'Text').textContent=n+'%';if(bus){bus.gain.cancelScheduledValues(ac.currentTime);bus.gain.setTargetAtTime(n/100,ac.currentTime,.015)}}}
function bpmSet(n){$('bpm').value=clamp(Math.round(n),30,240);$('bpmText').textContent=$('bpm').value}function dots(){const e=$('dots');e.replaceChildren();for(let i=0;i<+$('beats').value;i++){const d=document.createElement('span');d.className='dot'+(i===0?' first':'');e.append(d)}}
// Deterministic, peak-normalized synthetic percussion. No external sound files.
const clickStyles={bright:['丸く短い木質の打音。拍の頭が分かりやすい。',.055],light:['基本拍と近い音域の、さらに短い木質音。',.041],electro:['短く切れる丸い電子ビープ。',.023],digital:['歯切れのよい電子メトロノーム風。',.018],lowbeep:['低めの短いポッという電子音。',.025],doubletone:['二つの周波数を重ねた短い電子打音。',.026],rim:['乾いた打音。高い成分を控えめに。',.048],cowbell:['低めの金属的な響き。',.067],wood:['木の共鳴を模した短い打音。',.057],clave:['軽い木質の響き。',.047],stick:['小さな木片を叩くような音。',.043],shaker:['柔らかい粒状音。',.052],bell:['小さなベルの余韻。',.085],soft:['低めで穏やかな短い電子パルス。',.027]};
const clickCache=new Map();
// Gentle peak protection, transparent below 0.82 full scale.
function outputLimitCurve(){const curve=new Float32Array(4097);for(let i=0;i<curve.length;i++){const x=2*i/(curve.length-1)-1;const a=Math.abs(x);curve[i]=Math.sign(x)*(a<=.95?a:.95+.049*Math.tanh((a-.95)/.049))}return curve}
// Damped resonant modes excited by a short smooth impact; filtered noise is deliberately limited.
// Distinct electronic click voices with band-limited partials and short tapered envelopes.
function electronicClick(kind,role,sr){
 const voices={electro:{hz:[1100],amp:[1],decay:.0055},digital:{hz:[1250,2500],amp:[1,.08],decay:.0045},lowbeep:{hz:[640],amp:[1],decay:.007},doubletone:{hz:[880,1320],amp:[1,.52],decay:.0065},soft:{hz:[620,1240],amp:[1,.06],decay:.0075}};
 const voice=voices[kind];if(!voice)return null;
 const duration=clickStyles[kind][1],out=new Float32Array(Math.ceil(sr*duration)),attack=.0015,release=.005;let peak=0;
 for(let i=0;i<out.length;i++){const t=i/sr;let v=0;for(let j=0;j<voice.hz.length;j++)v+=voice.amp[j]*Math.sin(2*Math.PI*voice.hz[j]*t);const env=Math.sin(Math.PI/2*Math.min(1,t/attack))**2*Math.exp(-t/voice.decay)*Math.sin(Math.PI/2*Math.max(0,Math.min(1,(duration-t)/release)))**2;out[i]=v*env;peak=Math.max(peak,Math.abs(out[i]))}
 const level=role===0?.82:.96;for(let i=0;i<out.length;i++)out[i]*=level/Math.max(peak,1e-6);return out;
}
function synthClick(kind,role,sr){
 const electronic=electronicClick(kind,role,sr);if(electronic)return electronic;
 // Short resonant impact, linear synthesis without saturation or a sustained plateau.
 const profiles={bright:[[900,1,15],[1350,.055,9]],light:[[900,1,9.5],[1350,.19,6],[1800,.025,4]],electro:[[760,1,16],[1520,.045,8]],rim:[[680,.65,10],[1060,1,8],[1550,.10,5]],cowbell:[[650,1,19],[980,.39,13],[1370,.07,8]],wood:[[780,1,16],[1190,.23,10],[1650,.055,6]],clave:[[990,1,11],[1480,.13,7]],stick:[[830,1,9],[1270,.17,6]],shaker:[[960,.035,8]],bell:[[720,1,25],[1320,.23,16],[1740,.06,10]],soft:[[620,1,17],[1240,.06,9]]};
 const length=clickStyles[kind][1],out=new Float32Array(Math.ceil(sr*length));let seed=123456789,lo=0,hi=0,noise=0,max=0;
 const noiseMix={bright:.004,light:.018,electro:0,rim:.075,cowbell:.009,wood:.015,clave:.023,stick:.060,shaker:1,bell:.005,soft:0}[kind];
 const al=1-Math.exp(-2*Math.PI*1500/sr),ah=1-Math.exp(-2*Math.PI*550/sr),smooth=1-Math.exp(-2*Math.PI*1700/sr);
 const attack=kind==='shaker'?.004:.0025,release=.009;
 for(let i=0;i<out.length;i++){const t=i/sr;seed=(Math.imul(seed,1664525)+1013904223)>>>0;lo+=al*(seed/2147483648-1-lo);hi+=ah*(lo-hi);noise+=smooth*(lo-hi-noise);let v=0;for(const [hz,a,ms] of profiles[kind])v+=a*Math.sin(2*Math.PI*hz*t)*Math.exp(-t/(ms/1000));v+=noiseMix*noise*Math.exp(-t/(kind==='shaker'?.013:.009));const env=Math.sin(Math.PI/2*Math.min(1,t/attack))**2*Math.sin(Math.PI/2*Math.max(0,Math.min(1,(length-t)/release)))**2;out[i]=v*env;max=Math.max(max,Math.abs(out[i]))}
 const level=role===0?.82:.96;for(let i=0;i<out.length;i++)out[i]*=level/Math.max(max,1e-6);return out;
}
// Prepare buffers before scheduling the first beat, not inside its playback deadline.
// Offline envelope gain, not sample clipping: adjacent block peaks bound every gain segment.
function boostClick(data,role,sr){const out=new Float32Array(data.length),block=Math.max(1,Math.round(sr*.002)),n=Math.ceil(data.length/block),peaks=new Float32Array(n),gains=new Float32Array(n+1),limit=role===0?.82:.96,drive=3.2;for(let i=0;i<data.length;i++){const k=Math.floor(i/block);peaks[k]=Math.max(peaks[k],Math.abs(data[i]))}for(let k=0;k<=n;k++){const peak=Math.max(peaks[k-1]||0,peaks[k]||0);gains[k]=drive/Math.pow(1+Math.pow(drive*peak/limit,6),1/6)}for(let i=0;i<data.length;i++){const k=Math.floor(i/block),f=(i%block)/block;const w=.5-.5*Math.cos(Math.PI*f);out[i]=data[i]*(gains[k]*(1-w)+gains[k+1]*w)}return out}
// Shape only the main beat, after loudness processing, so boost cannot restore its tail.
function shortenMainClick(data,kind,sr){
 const electronic=['electro','digital','lowbeep','doubletone','soft'].includes(kind);
 const duration=electronic?.018:.024,decay=electronic?.0045:.006;
 const n=Math.min(data.length,Math.ceil(sr*duration)),out=new Float32Array(n);
 let peak=0,target=0;for(const v of data)target=Math.max(target,Math.abs(v));
 for(let i=0;i<n;i++){const t=i/sr,remaining=(n-1-i)/sr;const env=Math.exp(-Math.max(0,t-.003)/decay)*Math.sin(Math.PI/2*Math.min(1,remaining/.004))**2;out[i]=data[i]*env;peak=Math.max(peak,Math.abs(out[i]))}
 if(peak>0){const gain=Math.min(.96,target)/peak;for(let i=0;i<n;i++)out[i]*=gain}return out;
}
function clickBuffer(kind,role,strong=$('clickBoost').checked){const key=kind+'|'+role+'|'+ac.sampleRate+'|'+strong;let buffer=clickCache.get(key);if(!buffer){let data=synthClick(kind,role,ac.sampleRate);if(strong)data=boostClick(data,role,ac.sampleRate);if(role===1)data=shortenMainClick(data,kind,ac.sampleRate);buffer=ac.createBuffer(1,data.length,ac.sampleRate);buffer.getChannelData(0).set(data);clickCache.set(key,buffer)}return buffer}
function readGrid(){return {sub:+$('sub').value,beats:+$('beats').value,main:$('clickTone').value,weak:$('subTone').value,accent:$('accent').checked,strong:$('clickBoost').checked}}
function gridKey(g){return [g.sub,g.beats,g.main,g.weak,g.accent,g.strong].join('|')}
function prepareClicks(grid=readGrid()){clickBuffer(grid.main,1,grid.strong);clickBuffer(grid.weak,0,grid.strong)}
// Guard microphone samples from scheduled click output and its acoustic tail.
function recordClickWindow(t,duration){const lag=clamp(Math.max((ac.baseLatency||0)+(ac.outputLatency||0),ac.currentTime-outputClock()),.02,.20);clickWindows.push({start:t-.015,end:t+duration+lag+.045,scheduled:t});clickWindows=clickWindows.filter(w=>w.end>ac.currentTime-.4)}
function cleanTailSeconds(windows,now,maxSpan){let span=maxSpan;for(const w of windows){if(w.start>now)continue;if(w.end>=now)return 0;span=Math.min(span,now-w.end)}return Math.max(0,span)}
function outputLag(){return clamp(Math.max((ac.baseLatency||0)+(ac.outputLatency||0),ac.currentTime-outputClock()),.02,.20)}
function speakerPitchWindow(){if($('follow').checked||!ac)return null;const now=ac.currentTime,maxSpan=Math.min(buf.length/micContext.sampleRate,.17);let span=metroRunning&&+$('metroVol').value>0?cleanTailSeconds(clickWindows,now,maxSpan):maxSpan;if(Number.isFinite(droneCleanFrom))span=Math.min(span,now-droneCleanFrom);if(span<.046)return false;return span<maxSpan-.001?buf.subarray(buf.length-Math.min(buf.length,Math.floor(span*micContext.sampleRate))):null}
function resetFollowEvidence(){followCandidate=null;lastFollowConfirmed=-Infinity;followHeld=false}
function advanceFollowCandidate(candidate,m,t,confidence,pitch=m){if(confidence<.74||Math.abs(pitch-m)>.49)return null;if(!candidate||candidate.m!==m||t-candidate.last>200||Math.abs(pitch-candidate.mean)>.42)return {m,first:t,last:t,count:1,mean:pitch};if(t-candidate.last<20)return candidate;return {...candidate,last:t,count:candidate.count+1,mean:candidate.mean+(pitch-candidate.mean)/(candidate.count+1)}}
function followConfirmed(candidate){return !!candidate&&candidate.count>=3&&candidate.last-candidate.first>=75}
function followWaiting(message='次の音を自動検出中…'){if($('droneStatus').textContent!==message)$('droneStatus').textContent=message}
function clearPitchEvidence(){stableMidi=null;stableCount=0;lastStableEvidence=-Infinity;lastMidi=lastPitch=null;clearDisplay()}
function waitForCleanAudio(t){if(t-lastCleanListen<650)return;if(t-lastStableEvidence>650){clearPitchEvidence();if(droneOn&&dronePhase!=='sound'){if(t-lastFollowConfirmed>900){stopOsc();droneMidi=null;dronePhase='listen';followCandidate=null}followWaiting('クリック音・基準音を除外中。細分拍が多いときはイヤホンを使用してください。')}}}
function clickAt(t,accent,weak,spacing=Infinity,grid=readGrid()){const buffer=clickBuffer(weak?grid.weak:grid.main,weak?0:1,grid.strong),level=accent&&!weak?1.03:1;const o=ac.createBufferSource(),g=ac.createGain();o.buffer=buffer;o.connect(g);g.connect(metroBus);clickNodes.add(o);o.onended=()=>{clickNodes.delete(o);o.disconnect();g.disconnect()};const duration=Math.min(buffer.duration,spacing*.94);recordClickWindow(t,duration);g.gain.setValueAtTime(level,t);if(duration<buffer.duration){g.gain.setValueAtTime(level,t+Math.max(0,duration-.009));g.gain.linearRampToValueAtTime(0,t+duration)}o.start(t);if(duration<buffer.duration)o.stop(t+duration)}
function outputClock(){const now=ac.currentTime;try{const stamp=ac.getOutputTimestamp?.(),wall=performance.now();if(stamp&&Number.isFinite(stamp.contextTime)&&stamp.contextTime>=0&&stamp.performanceTime>0&&Math.abs(wall-stamp.performanceTime)<1000){const estimate=stamp.contextTime+(wall-stamp.performanceTime)/1000;if(estimate>=now-.8&&estimate<=now+.05)return Math.max(0,Math.min(now,estimate))}}catch{}return Math.max(0,now-clamp((ac.baseLatency||0)+(ac.outputLatency||0),0,.8))}
function lightBeat(beat){[...$('dots').children].forEach((d,i)=>d.classList.toggle('on',i===beat))}
function drawBeatClock(){visualRaf=0;if(!metroRunning)return;const t=outputClock();let beat=null;while(visualQueue.length&&visualQueue[0].time<=t){beat=visualQueue.shift().beat}if(beat!==null)lightBeat(beat);visualRaf=requestAnimationFrame(drawBeatClock)}
function queueBeat(time,beat){visualQueue.push({time,beat});if(!visualRaf)visualRaf=requestAnimationFrame(drawBeatClock)}
function clearClicks(){if(ac)clickWindows=clickWindows.filter(w=>w.scheduled<=ac.currentTime+.012&&w.end>ac.currentTime-.4);else clickWindows=[];cancelAnimationFrame(visualRaf);visualRaf=0;visualQueue.length=0;for(const n of clickNodes){try{n.stop()}catch{}n.disconnect()}clickNodes.clear()}
function invalidateAnalysis(){analysisLive=null;history=[];spectralHistory=[];latestSpectrum=null;resetAttack();drawAnalysis(null,null,null);refreshReference()}
function stopMetro(){metroGeneration++;metroRunning=false;activeGrid=null;gridInterval=0;clearInterval(metroTimer);metroTimer=0;clearClicks();[...$('dots').children].forEach(d=>d.classList.remove('on'));$('metroStart').textContent='開始';$('previewClick').disabled=false;listenAfter=performance.now()+100;syncEcho();if(!stream&&!micPending&&!metroPending){setAudioSession(false);}}
// A changed subdivision starts a new measure. Never advance the new grid before its downbeat has been queued.
function scheduleGridStep(grid,dt){const beat=Math.floor(step/grid.sub)%grid.beats,weak=step%grid.sub!==0;clickAt(next,beat===0&&!weak&&grid.accent,weak,dt,grid);if(!weak)queueBeat(next,beat);step=(step+1)%(grid.beats*grid.sub);next+=dt}
// Output latency is used for display only; scheduling uses the audio rendering clock.
function beginGrid(grid){clearClicks();lightBeat(-1);prepareClicks(grid);activeGrid=grid;step=0;gridInterval=60/(+$('bpm').value)/grid.sub;next=ac.currentTime+.035;scheduleGridStep(grid,gridInterval)}
function restartGrid(){if(!metroRunning)return;const grid=readGrid();if(activeGrid&&gridKey(grid)===gridKey(activeGrid))return;beginGrid(grid);scheduler()}
// Keep the original beat phase after a late callback. Never emit a burst of missed clicks.
function advanceLateGrid(time,position,dt,total,earliest){const missed=time<earliest?Math.max(0,Math.ceil((earliest-time)/dt-1e-9)):0;return {time:time+missed*dt,position:(position+missed)%total,missed}}
function scheduler(){if(!metroRunning||ac.state!=='running'||!activeGrid)return;const grid=activeGrid,dt=60/(+$('bpm').value)/grid.sub;const now=ac.currentTime;if(gridInterval!==dt){next=next-gridInterval+dt;gridInterval=dt}const adjusted=advanceLateGrid(next,step,dt,grid.beats*grid.sub,now+.008);next=adjusted.time;step=adjusted.position;while(next<now+.30){scheduleGridStep(grid,dt)}}
$('metroStart').onclick=async()=>{if(metroRunning){stopMetro();return}if(metroPending)return;metroPending=true;const gen=++metroGeneration;$('metroStart').disabled=true;$('metroStart').textContent='準備中…';$('metroError').textContent='';try{await audio();if(gen!==metroGeneration||document.hidden)return;previewGeneration++;clearClicks();invalidateAnalysis();metroRunning=true;if(stream){clearPitchEvidence();lastCleanListen=performance.now();if(droneOn&&!$('follow').checked)reacquire()}beginGrid(readGrid());scheduler();metroTimer=setInterval(scheduler,20);$('metroStart').textContent='停止';$('previewClick').disabled=true}catch(e){stopMetro();$('metroError').textContent=e.message}finally{metroPending=false;$('metroStart').disabled=false;if(!metroRunning)$('metroStart').textContent='開始'}};
$('previewClick').onclick=async()=>{if(metroRunning||metroPending)return;const gen=++previewGeneration;try{await audio();if(gen!==previewGeneration||metroRunning||metroPending)return;clearClicks();listenAfter=performance.now()+950;invalidateAnalysis();clearDisplay();lastPitch=lastMidi=null;prepareClicks();const t=ac.currentTime+.065;clickAt(t,$('accent').checked,false,.20);clickAt(t+.20,false,true,.20);clickAt(t+.40,false,false,.20);clickAt(t+.60,false,true,.20)}catch(e){$('metroError').textContent=e.message}};
$('clickTone').onchange=()=>{$('clickHint').textContent=clickStyles[$('clickTone').value][0];restartGrid()};$('subTone').onchange=()=>{$('subHint').textContent=clickStyles[$('subTone').value][0];restartGrid()};$('accent').onchange=restartGrid;$('clickBoost').onchange=restartGrid;
$('bpm').oninput=()=>bpmSet(+$('bpm').value);$('minus').onclick=()=>bpmSet(+$('bpm').value-1);$('plus').onclick=()=>bpmSet(+$('bpm').value+1);$('beats').onchange=()=>{dots();restartGrid()};$('sub').oninput=$('sub').onchange=restartGrid;$('tap').onclick=()=>{const now=performance.now(),gap=now-tapTimes.at(-1);if(tapTimes.length&&(gap>2200||gap<200))tapTimes=[];tapTimes.push(now);tapTimes=tapTimes.slice(-6);if(tapTimes.length>1)bpmSet(60000*(tapTimes.length-1)/(now-tapTimes[0]))};$('metroVol').oninput=$('droneVol').oninput=volumes;dots();
function name(m){return spelledTunerNote(m).english}function a4(){return clamp(Number($('a4').value)||442,415,466)}function freq(m){return a4()*2**((m-69)/12)}function midi(f){return 69+12*Math.log2(f/a4())}
// YIN difference function with cumulative mean normalization, threshold and interpolation.
function yin(samples,sr,minHz=30){const half=Math.floor(samples.length/2),lo=Math.max(2,Math.floor(sr/4200)),hi=Math.min(half-2,Math.floor(sr/minHz));let sum=0;const d=new Float64Array(hi+2);d[0]=1;let tau=-1;for(let t=1;t<=hi+1;t++){let v2=0;for(let j=0;j<half;j++){const v=samples[j]-samples[j+t];v2+=v*v}sum+=v2;d[t]=sum?v2*t/sum:1;if(t>=lo+1&&d[t-1]<.15&&d[t]>=d[t-1]){tau=t-1;break}}if(tau<0)return null;const l=d[tau-1],c=d[tau],r=d[tau+1],den=l-2*c+r,shift=den?clamp(.5*(l-r)/den,-.5,.5):0;return {f:sr/(tau+shift),confidence:clamp(1-c,0,1)}}
// A longer period needs spectral evidence, not just a smaller interpolation residual.
// Optional SIMD butterfly kernel. Synchronous setup; fallback is always available.
function pitchSIMD(){
 if(pitchSIMD.ready!==undefined)return pitchSIMD.ready;
 try{
  const bytes=new Uint8Array([0,97,115,109,1,0,0,0,1,9,1,96,5,127,127,127,127,127,0,3,2,1,0,5,3,1,0,8,7,16,2,6,109,101,109,111,114,121,2,0,3,102,102,116,0,0,10,200,2,1,197,2,2,7,127,6,123,65,4,33,5,2,64,3,64,32,5,32,4,75,13,1,32,5,65,1,118,33,6,65,0,33,7,2,64,3,64,32,7,32,4,79,13,1,65,0,33,8,2,64,3,64,32,8,32,6,79,13,1,32,7,32,8,106,33,9,32,9,32,6,106,33,10,32,6,65,2,107,32,8,106,33,11,32,2,32,11,65,3,116,106,253,0,4,0,33,12,32,3,32,11,65,3,116,106,253,0,4,0,33,13,32,0,32,10,65,3,116,106,253,0,4,0,33,14,32,1,32,10,65,3,116,106,253,0,4,0,33,15,32,14,32,12,253,242,1,32,15,32,13,253,242,1,253,241,1,33,16,32,14,32,13,253,242,1,32,15,32,12,253,242,1,253,240,1,33,17,32,0,32,10,65,3,116,106,32,0,32,9,65,3,116,106,253,0,4,0,32,16,253,241,1,253,11,4,0,32,0,32,9,65,3,116,106,32,0,32,9,65,3,116,106,253,0,4,0,32,16,253,240,1,253,11,4,0,32,1,32,10,65,3,116,106,32,1,32,9,65,3,116,106,253,0,4,0,32,17,253,241,1,253,11,4,0,32,1,32,9,65,3,116,106,32,1,32,9,65,3,116,106,253,0,4,0,32,17,253,240,1,253,11,4,0,32,8,65,2,106,33,8,12,0,11,11,32,7,32,5,106,33,7,12,0,11,11,32,5,65,1,116,33,5,12,0,11,11,11]);
  if(typeof WebAssembly==='undefined'||!WebAssembly.validate(bytes))return pitchSIMD.ready=null;
  return pitchSIMD.ready=new WebAssembly.Instance(new WebAssembly.Module(bytes)).exports;
 }catch{return pitchSIMD.ready=null}
}
// The FFT is padded to >= 2*x.length. Bit reversal puts the padded
// half in odd slots, so stage one is just a duplication (u+0,u-0).
function packPitchStage(plan,x,r,q){
 const {rev,win}=plan;
 r.fill(0);q.fill(0);
 for(let i=0;i<x.length;i+=2){
  const j=rev[i/2];
  r[j]=r[j+1]=x[i]*win[i];
  if(i+1<x.length)q[j]=q[j+1]=x[i+1]*win[i+1];
 }
}
function pitchSIMDButterflies(plan,x){
 const wasm=pitchSIMD();if(!wasm)return false;
 const {m,cos,sin}=plan;
 if(m<2)return false;
 try{
  const size=4*m*8,mem=wasm.memory;
  if(mem.buffer.byteLength<size)mem.grow(Math.ceil((size-mem.buffer.byteLength)/65536));
  const r=new Float64Array(mem.buffer,0,m),q=new Float64Array(mem.buffer,m*8,m),c=new Float64Array(mem.buffer,m*16,m),s=new Float64Array(mem.buffer,m*24,m);
  packPitchStage(plan,x,r,q);
  if(pitchSIMDButterflies.lastSize!==m||pitchSIMDButterflies.lastMemory!==mem){for(let len=4;len<=m;len*=2){const half=len/2,stride=2*m/len;for(let j=0;j<half;j++){c[half-2+j]=cos[j*stride];s[half-2+j]=sin[j*stride]}}pitchSIMDButterflies.lastSize=m;pitchSIMDButterflies.lastMemory=mem}
  wasm.fft(0,m*8,m*16,m*24,m);return {re:r,im:q};
 }catch{pitchSIMD.ready=null;pitchSIMDButterflies.lastMemory=null;return false}
}
// Optional, separately compiled Reflect-8 backend. Never require relaxed SIMD:
// feature detection, validation and an existing-kernel fallback are mandatory.
function pitchReflectButterflies(plan,x){
 if(!globalThis.OtoReflectFFT?.supportedSize(plan.m))return false;
 try{
  if(pitchReflectButterflies.backend===undefined)pitchReflectButterflies.backend=globalThis.OtoReflectFFT.create();
  return pitchReflectButterflies.backend?.transform(plan,x,packPitchStage)||false;
 }catch{
  pitchReflectButterflies.backend=null;
  pitchSpectrum.reflectSizes?.clear();
  return false;
 }
}
// Preflight only before audio starts. Compare actual packed transforms and only
// enable a candidate when it is numerically equivalent AND measurably faster.
// Yield between batches; no compilation, calibration, or measurement on live frames.
async function calibratePitchReflect(canRun){
 if(!globalThis.OtoReflectFFT||!canRun()||!pitchSIMD())return;
 const selected=pitchSpectrum.reflectSizes??=new Set();
 const pause=()=>new Promise(resolve=>setTimeout(resolve,0));
 for(const m of [4096,8192]){
  await pause();if(!canRun())return;
  const length=Math.floor(m*.94),plan=pitchFFTPlan(m*2,length),
   x=Float32Array.from({length},(_,i)=>Math.sin(i*.031)+.3*Math.cos(i*.117));
  const legacy=pitchSIMDButterflies(plan,x),candidate=pitchReflectButterflies(plan,x);
  if(!legacy||!candidate)continue;
  let error=0,scale=1;
  for(let i=0;i<m;i++){
   error=Math.max(error,Math.abs(legacy.re[i]-candidate.re[i]),Math.abs(legacy.im[i]-candidate.im[i]));
   scale=Math.max(scale,Math.abs(legacy.re[i]),Math.abs(legacy.im[i]));
  }
  if(!(error<=scale*1e-10))continue;
  const f=[()=>pitchSIMDButterflies(plan,x),()=>pitchReflectButterflies(plan,x)];
  // Warm up and time alternating batches, allowing user interaction between them.
  const times=[[],[]];let aborted=false;
  for(let round=-2;round<5&&!aborted;round++){
   for(let k=0;k<2;k++){
    await pause();if(!canRun()){aborted=true;break}
    const j=(round+k+2)%2,t=performance.now();
    for(let i=0;i<12;i++)if(!f[j]()){aborted=true;break}
    if(round>=0)times[j].push(performance.now()-t);
   }
  }
  if(aborted)return;
  const median=a=>a.sort((a,b)=>a-b)[2];
  const old=median(times[0]),next=median(times[1]);
  if(old>0&&next>0&&next<=old*.95)selected.add(m);
 }
}
function pitchFFTPlan(n,length){
 const cache=pitchFFTPlan.cache??=new Map(),key=n+'/'+length;
 if(cache.has(key))return cache.get(key);
 const m=n/2,rev=new Uint32Array(m),cos=new Float64Array(m),sin=new Float64Array(m),win=new Float64Array(length);
 for(let i=1,j=0;i<m;i++){let bit=m>>1;for(;j&bit;bit>>=1)j^=bit;j^=bit;rev[i]=j}
 for(let i=0;i<m;i++){cos[i]=Math.cos(-2*Math.PI*i/n);sin[i]=Math.sin(-2*Math.PI*i/n)}
 for(let i=0;i<length;i++)win[i]=.5-.5*Math.cos(2*Math.PI*i/(length-1));
 const plan={m,rev,cos,sin,win,re:new Float64Array(m),im:new Float64Array(m),mag:new Float64Array(m)};
 if(cache.size>=16)cache.delete(cache.keys().next().value);
 cache.set(key,plan);return plan;
}
function pitchSpectrum(x,rate){
 if(x.length<2||!Number.isFinite(rate)||rate<=0)return {peaks:[],peak:0,width:x.length?rate/x.length:0};
 const n=2**Math.ceil(Math.log2(x.length*2)),plan=pitchFFTPlan(n,x.length),{m,cos,sin,mag}=plan;
 // Consume SIMD views synchronously before the next call reuses memory.
 const wantsReflect=pitchSpectrum.reflectMode==='reflect'||(pitchSpectrum.reflectMode!=='legacy'&&pitchSpectrum.reflectSizes?.has(m));
 const simd=(wantsReflect&&pitchReflectButterflies(plan,x))||pitchSIMDButterflies(plan,x),{re,im}=simd||plan;
 if(!simd){
  packPitchStage(plan,x,re,im);
  for(let len=4;len<=m;len*=2){const half=len/2,stride=n/len;for(let i=0;i<m;i+=len){for(let j=0;j<half;j++){const a=i+j,b=a+half,k=j*stride,ar=cos[k],ai=sin[k],vr=re[b]*ar-im[b]*ai,vi=re[b]*ai+im[b]*ar;re[b]=re[a]-vr;im[b]=im[a]-vi;re[a]+=vr;im[a]+=vi}}}
 }
 let peak=0;mag[0]=0;
 // The k and m-k bins share the same E and W*O; recover both magnitudes
 // together instead of repeating the complex rotation for the conjugate pair.
 for(let k=1,j=m-1;k<j;k++,j--){const er=(re[k]+re[j])*.5,ei=(im[k]-im[j])*.5,orr=(im[k]+im[j])*.5,oi=(re[j]-re[k])*.5;
 const tr=cos[k]*orr-sin[k]*oi,ti=cos[k]*oi+sin[k]*orr;
 const r=er+tr,v=ei+ti,rr=er-tr,vv=ei-ti;
 mag[k]=Math.sqrt(r*r+v*v);mag[j]=Math.sqrt(rr*rr+vv*vv);peak=Math.max(peak,mag[k],mag[j])}
 if(m>1){const h=m/2;mag[h]=Math.sqrt(re[h]*re[h]+im[h]*im[h]);peak=Math.max(peak,mag[h])}
 const peaks=[];for(let i=2;i<mag.length-1;i++)if(mag[i]>peak*.012&&mag[i]>=mag[i-1]&&mag[i]>mag[i+1]){const l=mag[i-1],c=mag[i],r=mag[i+1],den=l-2*c+r,shift=den?clamp(.5*(l-r)/den,-.5,.5):0;peaks.push({f:(i+shift)*rate/n,a:c})}
 return {peaks,peak,width:rate/x.length};
}
// Pitch candidates come from the observed partials; score their harmonic fit
// and normalized time-domain periodicity independently. No fixed note/octave bias.
// Compare against all earlier peaks (including rejected ones). Once 18
// survive, neither weaker peaks nor their order can change the result.
function selectPitchPeaks(sorted,width){
 sorted.sort((a,b)=>b.a-a.a);
 const kept=[];
 outer:for(let i=0;i<sorted.length;i++){
  const p=sorted[i];
  for(let j=0;j<i&&sorted[j].a>p.a*5;j++)
   if(Math.abs(p.f-sorted[j].f)<width*3.2)continue outer;
  kept.push(p);
  if(kept.length===18)break;
 }
 return kept;
}
function pitchGCD(a,b){while(b){const r=a%b;a=b;b=r}return a}
function fundamentalPeriod(buffer,sr,seconds=.16){
 const factor=Math.max(1,Math.floor(sr/22000)),rate=sr/factor,n=Math.min(Math.floor(buffer.length/factor),Math.round(rate*seconds)),x=new Float32Array(n),offset=buffer.length-n*factor;
 if(n<128)return null;let mean=0;for(let i=0;i<n;i++){let v=0;for(let j=0;j<factor;j++)v+=buffer[offset+i*factor+j];x[i]=v/factor;mean+=x[i]}mean/=n;let energy=0;for(let i=0;i<n;i++){x[i]-=mean;energy+=x[i]*x[i]}if(energy/n<1e-10)return null;
 const spectrum=pitchSpectrum(x,rate),width=spectrum.width;
 const peaks=selectPitchPeaks(spectrum.peaks.filter(p=>p.f>=28&&p.f<=Math.min(8500,rate*.46)&&p.a>=spectrum.peak*.018),width);
 if(!peaks.length)return null;
 const total=peaks.reduce((s,p)=>s+p.a,0),candidates=[];
 for(const p of peaks.slice(0,8))for(let h=1;h<=12;h++){const f=p.f/h;if(f>=30&&f<=3500&&!candidates.some(q=>Math.abs(q/f-1)<.008))candidates.push(f)}
 function fit(f){
  let sum=0,weighted=0,order=0,gcd=0,strong=0,matched=0;
  for(const p of peaks){const h=Math.round(p.f/f);if(h<1||h>24)continue;const err=Math.abs(p.f-h*f),tol=Math.max(width*.65,p.f*.018);if(err>tol)continue;
   const w=p.a*(1-.35*(err/tol)**2);sum+=w;weighted+=w*p.f/h;order+=w*Math.log2(h);matched++;if(p.a>=spectrum.peak*.025){gcd=pitchGCD(gcd,h);strong++}
  }
  if(!sum||!strong||gcd!==1)return null;
  return {f:weighted/sum,coverage:sum/total,order:order/sum,matched};
 }
 function periodicity(f){const lag=rate/f,k=Math.floor(lag),a=lag-k;if(k<2||n-k<64)return 0;let cross=0,power=0;const begin=Math.max(0,n-Math.round(rate*.095)-k);for(let i=begin;i<n-k-1;i+=2){const y=x[i+k]*(1-a)+x[i+k+1]*a;cross+=x[i]*y;power+=x[i]*x[i]+y*y}return power?2*cross/power:0}
 const fits=[];
 for(const f of candidates){let r=fit(f);if(!r||r.coverage<.54)continue;r=fit(r.f);if(!r||r.coverage<.54)continue;const corr=periodicity(r.f);if(corr<.48)continue;const score=.72*r.coverage+.28*corr-.014*r.order;fits.push({...r,corr,score})}
 fits.sort((a,b)=>b.score-a.score);if(!fits.length)return null;
 const best=fits[0],confidence=clamp(.58*best.coverage+.42*best.corr,0,1);
 if(confidence<.64)return null;
 return {f:best.f,confidence}
}
// Clarinet uses full-rate partials (no downsampling aliases), a physical range and a low-register odd-partial preference.
function clarinetPeriod(buffer,sr,seconds,instrument){
 const minHz=instrument==='bass-clarinet'?55:instrument==='eb-clarinet'?180:135,maxHz=instrument==='bass-clarinet'?2200:3000;const factor=1,rate=sr/factor,n=Math.min(Math.floor(buffer.length/factor),Math.round(rate*seconds)),x=new Float32Array(n),offset=buffer.length-n*factor;
 if(n<128)return null;let mean=0;for(let i=0;i<n;i++){let v=0;for(let j=0;j<factor;j++)v+=buffer[offset+i*factor+j];x[i]=v/factor;mean+=x[i]}mean/=n;let energy=0;for(let i=0;i<n;i++){x[i]-=mean;energy+=x[i]*x[i]}if(energy/n<1e-10)return null;
 const spectrum=pitchSpectrum(x,rate),width=spectrum.width;
 const peaks=selectPitchPeaks(spectrum.peaks.filter(p=>p.f>=minHz*.85&&p.f<=Math.min(12000,rate*.46)&&p.a>=spectrum.peak*.018),width);
 if(!peaks.length)return null;
 const total=peaks.reduce((s,p)=>s+p.a,0),candidates=[];
 for(const p of peaks.slice(0,8))for(let h=1;h<=12;h++){const f=p.f/h;if(f>=minHz&&f<=maxHz&&!candidates.some(q=>Math.abs(q/f-1)<.008))candidates.push(f)}
 function fit(f){
  let sum=0,weighted=0,order=0,gcd=0,strong=0,matched=0,odd=0,first=0;const harmonics=new Map();
  for(const p of peaks){const h=Math.round(p.f/f);if(h<1||h>24)continue;const err=Math.abs(p.f-h*f),tol=Math.max(width*.55,p.f*.009);if(err>tol)continue;
   const w=p.a*(1-.35*(err/tol)**2);if(!harmonics.has(h)||harmonics.get(h).w<w)harmonics.set(h,{p,w});
  }
  for(const [h,{p,w}] of harmonics){sum+=w;weighted+=w*p.f/h;order+=w*Math.log2(h);matched++;if(h%2)odd+=w;if(h===1)first=p.a/spectrum.peak;if(p.a>=spectrum.peak*.04){gcd=pitchGCD(gcd,h);strong++}}if(!sum||!strong||gcd!==1)return null;
  return {f:weighted/sum,coverage:sum/total,order:order/sum,matched,odd:odd/sum,first};
 }
 function periodicity(f){const lag=rate/f,k=Math.floor(lag),a=lag-k;if(k<2||n-k<64)return 0;let cross=0,power=0;const begin=Math.max(0,n-Math.round(rate*.095)-k);for(let i=begin;i<n-k-1;i+=3){const y=x[i+k]*(1-a)+x[i+k+1]*a;cross+=x[i]*y;power+=x[i]*x[i]+y*y}return power?2*cross/power:0}
 const fits=[];
 for(const f of candidates){let r=fit(f);if(!r||r.coverage<.54)continue;r=fit(r.f);if(!r||r.coverage<.54)continue;const corr=periodicity(r.f);if(corr<.48)continue;const low=r.f<(instrument==='bass-clarinet'?175:instrument==='eb-clarinet'?460:350);const score=.72*r.coverage+.28*corr-.014*r.order+(low?.012*r.odd:0)+.008*Math.sqrt(r.first);fits.push({...r,corr,score})}
 fits.sort((a,b)=>b.score-a.score);if(!fits.length)return null;
 const best=fits[0],confidence=clamp(.58*best.coverage+.42*best.corr,0,1);
 if(confidence<.64)return null;
 return {f:best.f,confidence}
}
function isClarinet(instrument){return ['bb-clarinet','eb-clarinet','bass-clarinet'].includes(instrument)}
function candidateWindPeriod(buffer,sr,seconds,instrument,variant=0){
 const minHz=instrument==='flute'?245:instrument==='oboe'?215:instrument==='tuba'?27:30,maxHz=instrument==='flute'?3500:instrument==='oboe'?2200:1100;const factor=1,rate=sr/factor,n=Math.min(Math.floor(buffer.length/factor),Math.round(rate*seconds)),x=new Float32Array(n),offset=buffer.length-n*factor;
 if(n<128)return null;let mean=0;for(let i=0;i<n;i++){let v=0;for(let j=0;j<factor;j++)v+=buffer[offset+i*factor+j];x[i]=v/factor;mean+=x[i]}mean/=n;let energy=0;for(let i=0;i<n;i++){x[i]-=mean;energy+=x[i]*x[i]}if(energy/n<1e-10)return null;
 const spectrum=pitchSpectrum(x,rate),width=spectrum.width;
 const peaks=selectPitchPeaks(spectrum.peaks.filter(p=>p.f>=minHz*.85&&p.f<=Math.min(12000,rate*.46)&&p.a>=spectrum.peak*.018),width);
 if(!peaks.length)return null;
 const total=peaks.reduce((s,p)=>s+p.a,0),candidates=[];
 for(const p of peaks.slice(0,8))for(let h=1;h<=12;h++){const f=p.f/h;if(f>=minHz&&f<=maxHz&&!candidates.some(q=>Math.abs(q/f-1)<.008))candidates.push(f)}
 function fit(f){
  let sum=0,weighted=0,order=0,gcd=0,strong=0,matched=0,odd=0,first=0;const harmonics=new Map();
  for(const p of peaks){const h=Math.round(p.f/f);if(h<1||h>24)continue;const err=Math.abs(p.f-h*f),tol=Math.max(width*(instrument==='tuba'?.75:.55),p.f*(variant===2?.018:.009));if(err>tol)continue;
   const w=p.a*(1-.35*(err/tol)**2);if(!harmonics.has(h)||harmonics.get(h).w<w)harmonics.set(h,{p,w});
  }
  for(const [h,{p,w}] of harmonics){sum+=w;weighted+=w*p.f/h;order+=w*Math.log2(h);matched++;if(h%2)odd+=w;if(h===1)first=p.a/spectrum.peak;if(p.a>=spectrum.peak*(variant===1?.075:variant===2?.025:.04)){gcd=pitchGCD(gcd,h);strong++}}if(!sum||!strong||gcd!==1)return null;
  return {f:weighted/sum,coverage:sum/total,order:order/sum,matched,odd:odd/sum,first};
 }
 function periodicity(f){const lag=rate/f,k=Math.floor(lag),a=lag-k;if(k<2||n-k<64)return 0;let cross=0,power=0;const begin=Math.max(0,n-Math.round(rate*.095)-k);for(let i=begin;i<n-k-1;i+=3){const y=x[i+k]*(1-a)+x[i+k+1]*a;cross+=x[i]*y;power+=x[i]*x[i]+y*y}return power?2*cross/power:0}
 const fits=[];
 for(const f of candidates){let r=fit(f);if(!r||r.coverage<.54)continue;r=fit(r.f);if(!r||r.coverage<.54)continue;const corr=periodicity(r.f);if(corr<.48)continue;const score=.72*r.coverage+.28*corr-(variant===1?.035:.014)*r.order+(instrument==='flute'?.025:instrument==='oboe'?.012:.004)*Math.sqrt(r.first);fits.push({...r,corr,score})}
 fits.sort((a,b)=>b.score-a.score);if(!fits.length)return null;
 const best=fits[0],confidence=clamp(.58*best.coverage+.42*best.corr,0,1);
 if(confidence<.64)return null;
 return {f:best.f,confidence}
}

function candidateAutocorrelation(buffer,sr,seconds,instrument){
 const min=instrument==='flute'?245:instrument==='oboe'?215:27,max=instrument==='flute'?3500:instrument==='oboe'?2200:1100;
 const n=Math.min(buffer.length,Math.round(sr*seconds)),x=buffer.subarray(buffer.length-n),maxLag=Math.min(Math.ceil(sr/min),Math.floor(n*.55)),minLag=Math.max(2,Math.floor(sr/max)),span=n-maxLag-2;
 if(span<100)return null;const vals=new Float64Array(maxLag+2);let sum=0;
 // One look-ahead sample confirms a local minimum. The first error
 // below .10 always wins; otherwise keep the earliest global minimum.
 let best=null;
 for(let j=1;j<=maxLag+1;j++){
  let e=0;
  for(let t=0;t<span;t+=3){const d=x[t]-x[t+j];e+=d*d}
  sum+=e;vals[j]=sum?e*j/sum:1;
  const k=j-1;
  if(k<minLag)continue;
  const a=vals[k-1],b=vals[k],c=vals[j];
  if(b<a&&b<=c&&(!best||b<best.error)){
   const d=a-2*b+c,delta=d?clamp((a-c)/2/d,-.5,.5):0;
   best={f:sr/(k+delta),error:b};
   if(b<.10)break;
  }
 }
 return best&&best.error<.33?{f:best.f,confidence:1-best.error}:null;
}

function bandPitch(w,sr,instrument,mode){
 const n=w.length, min=instrument==='oboe'?215:145,max=instrument==='oboe'?2200:1800;
 const sp=pitchSpectrum(w,sr),width=sp.width,top=sp.peak;
 const peaks=sp.peaks.filter(p=>p.f>=min*.85&&p.f<=Math.min(11000,sr*.45)&&p.a>=top*.035).sort((a,b)=>b.a-a.a).slice(0,24);
 if(!peaks.length)return null;
 const candidates=[];for(const p of peaks.slice(0,10))for(let h=1;h<=16;h++){let f=p.f/h;if(f>=min&&f<=max&&!candidates.some(q=>Math.abs(q/f-1)<.006))candidates.push(f)}
 // Compare spectral evidence for integer harmonics, allowing a weak fundamental.
 function fit(f){const bins=new Map();for(const p of peaks){const h=Math.round(p.f/f),tol=Math.max(width*.8,p.f*.008),err=Math.abs(p.f-h*f);if(h<1||h>24||err>tol)continue;const weight=p.a*p.a*(1-.5*(err/tol)**2);if(!bins.has(h)||bins.get(h).weight<weight)bins.set(h,{p,weight})}
 let sum=0,weighted=0,gcd=0,order=0,odd=0;
 for(const [h,{p,weight}] of bins){sum+=weight;weighted+=weight*p.f/h;order+=weight*Math.log2(h);if(h%2)odd+=weight;if(p.a>=top*.06)gcd=pitchGCD(gcd,h)}
 if(!sum||gcd!==1)return null;return {f:weighted/sum,energy:sum,order:order/sum,odd:odd/sum,count:bins.size}}
 const total=peaks.reduce((s,p)=>s+p.a*p.a,0);let best=null;
 for(const f of candidates){let q=fit(f);if(!q)continue;q=fit(q.f);if(!q)continue;const coverage=q.energy/total;if(coverage<.45)continue;
 const score=coverage-(mode==='spectralStrong'?.055:.025)*q.order;
 if(!best||score>best.score)best={...q,coverage,score}}
 if(!best)return null;
 // Lag correlation is evaluated after a low-pass filter, not on aliased samples.
 let y=w;if(mode==='filtered'||mode==='filteredHybrid'){
  y=new Float32Array(n);const cutoff=Math.min(8000,Math.max(1800,best.f*8)),a=1-Math.exp(-2*Math.PI*cutoff/sr);let v=0,z=0;
  for(let i=0;i<n;i++){v+=a*(w[i]-v);z+=a*(v-z);y[i]=z}
 }
 const lag=sr/best.f,k=Math.floor(lag),a=lag-k;let xy=0,power=0;for(let i=Math.max(0,n-Math.round(sr*.10)-k);i<n-k-1;i+=2){const b=y[i+k]*(1-a)+y[i+k+1]*a;xy+=y[i]*b;power+=y[i]*y[i]+b*b}
 const corr=power?2*xy/power:0;if(corr<.24)return null;
 const confidence=clamp(.68*best.coverage+.32*corr,0,1);
 return confidence>=.68?{f:best.f,confidence}:null
}

function baselinePitch(buffer,sr,shortOnly=false,instrument=''){
 const seconds=shortOnly?.085:.16;
 if(isClarinet(instrument))return clarinetPeriod(buffer,sr,seconds,instrument);
 // Keep the original detector for shortened speaker-mode analysis windows.
 if(!shortOnly){
  if(instrument==='flute')return candidateWindPeriod(buffer,sr,seconds,instrument,1);
  if(instrument==='oboe'||instrument==='bb-trumpet')return bandPitch(buffer,sr,instrument,'filtered');
  if(instrument==='tuba'){
   const p=candidateWindPeriod(buffer,sr,seconds,instrument,0),y=candidateAutocorrelation(buffer,sr,seconds,instrument);
   if(!p)return y;if(!y)return p;if(Math.abs(Math.log2(p.f/y.f))<.03)return p;return y.confidence>.91?y:p;
  }
 }
 return fundamentalPeriod(buffer,sr,seconds)
}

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


function shortPitchAgreement(e,a){
 return e && a && e.confidence>=.68 && a.confidence>=.68 && Math.abs(Math.log2(e.f/a.f))<.025;
}
function adaptiveCandidates(w,sr,i,allowEarly=false){
 const min={'flute':245,'oboe':215,'bb-clarinet':135,'bb-trumpet':145,'bassoon':45,'f-horn':45,'trombone':40,'tuba':27}[i]||30;
 const win=ms=>w.subarray(Math.max(0,w.length-Math.round(sr*ms/1000)));
 const ms=Math.max(40,Math.ceil(4000/min)),short=win(ms),mid=win(Math.max(80,ms)),long=win(120);
 let energy=0,old=0;for(let k=w.length-Math.min(w.length,Math.round(sr*.02));k<w.length;k++)energy+=w[k]*w[k];
 const n=Math.min(Math.round(sr*.02),Math.floor(w.length/2));for(let k=w.length-2*n;k<w.length-n;k++)old+=w[k]*w[k];
 const level=10*Math.log10(Math.max(1e-14,energy/n)),drop=energy/(old+1e-12);
 const a=tunerPeriod(short,sr,i,'wave'),e=baselinePitch(short,sr,false,i);
 // In fast and clarinet-fast modes e anchors the first cluster. Agreement
 // with a guarantees weight 3+2, freshness and the choice of e, even on
 // octave jumps. Keep the real tracker in the loop for state transitions.
 if(allowEarly && i!=='flute' && level>=-76 && shortPitchAgreement(e,a))
  return {p:null,q:null,a,b:null,c:null,d:null,e,ms,level,drop};
 const cache=new Map([[short.length,e]]);
 const base=x=>{if(!cache.has(x.length))cache.set(x.length,baselinePitch(x,sr,false,i));const v=cache.get(x.length);return v?{...v}:v};
 const b=mid.length===short.length?(a?{...a}:a):tunerPeriod(mid,sr,i,'wave');
 const c=base(mid);
 // Stable flute tracking also needs mid-window agreement for octave
 // jumps. These four votes weigh 8.5 vs at most 3 remaining.
 if(allowEarly && i==='flute' && level>=-76 && shortPitchAgreement(e,a)
    && shortPitchAgreement(e,b) && shortPitchAgreement(e,c))
  return {p:null,q:null,a,b,c,d:null,e,ms,level,drop};
 return {p:base(w),q:tunerPeriod(w,sr,i,'dual'),a,b,c,d:base(long),e,ms,level,drop}
}
function adaptiveTracker(mode){
 let last=null,pending=null,count=0,empty=0;
 const ok=p=>p&&p.confidence>=.68,near=(p,q)=>ok(p)&&ok(q)&&Math.abs(Math.log2(p.f/q.f))<.025;
 const midi=p=>Math.round(69+12*Math.log2(p.f/440));
 return z=>{
  if(z.level<-76){
   // Allow one measured release frame, never a held/stale pitch, after a confirmed clarinet note.
   if(mode==='clarinet-fast'&&last!==null&&empty===0&&z.level>=-86&&ok(z.p)&&z.p.confidence>=.80&&midi(z.p)===last&&[z.b,z.c,z.d,z.q].some(v=>near(z.p,v)&&midi(v)===last)){
    empty=1;pending=null;count=0;return z.p;
   }
   last=null;pending=null;count=0;empty=0;return null;
  }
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
  if((mode==='fast'||mode==='clarinet-fast')&&fresh&&ok(recent)){const h=clusters.find(g=>near(g.p,recent));if(h&&h.weight>=4)g=h}
  if(mode==='stable'&&last!==null){const h=clusters.find(g=>midi(g.p)===last);if(h&&h.weight>=g.weight-1.5&&!fresh)g=h}
  const chosen=g.items.find(v=>v.p===e)?.p||g.items.find(v=>v.p===c)?.p||g.p,m=midi(chosen);
  if(last===m){pending=null;count=0;return chosen}
  // On initial clarinet lock, accept independent long/mid-window consensus even if the short window is weak.
  if(mode==='clarinet-fast'&&last===null&&g.weight>=5&&near(chosen,p)&&near(chosen,q)&&near(chosen,c)){last=m;pending=null;count=0;return chosen}
  const octave=last!==null&&Math.abs(m-last)===12;
  const shortAgreement=near(chosen,e)&&(near(chosen,a)||near(chosen,c));
  if((mode==='fast'||mode==='clarinet-fast')&&shortAgreement&&g.weight>=5){last=m;pending=null;count=0;return chosen}
  if(!octave&&g.weight>=5&&shortAgreement){last=m;pending=null;count=0;return chosen}
  if(octave&&shortAgreement&&near(chosen,b)&&g.weight>=7){last=m;pending=null;count=0;return chosen}
  if(pending===m)count++;else{pending=m;count=1}
  if(count>=2&&g.weight>=3.5){last=m;pending=null;count=0;return chosen}
  return null
 }
}


// v74: live tracking is isolated from single-frame model analysis and speaker guard.
const adaptiveInstruments=new Set(['flute','oboe','bb-clarinet','bb-trumpet','bassoon','f-horn','trombone']);
let livePitchTracker=null,livePitchKey='',livePitchTime=-Infinity;
function detectPitch(buffer,sr,shortOnly=false,instrument=''){
 return baselinePitch(buffer,sr,shortOnly,instrument);
}
// Live sustain only. Bounds select acceleration, never reject a note.
const sustainRanges=new Map(Object.entries({
 'alto-sax':[130,950],'tenor-sax':[95,750],'baritone-sax':[60,490],
 euphonium:[55,600],violin:[190,1500],viola:[125,1100],cello:[62,750],'double-bass':[38,390]
}));
let sustainAnchor=null;
function sustainEstimate(x,sr,p,i){
 const lag=sr/p.f,k=Math.round(lag),n=x.length;
 const span=Math.round(Math.max(.045*sr,lag*3));
 if(k<12||span+k+2>n)return null;
 const step=Math.max(1,Math.floor(sr/16000));
 let l=0,m=0,r=0,power=0,half=0,third=0;
 const h=Math.round(lag/2),q=Math.round(lag/3);
 for(let j=n-1;j>=n-span;j-=step){
  const a=x[j],b=j-k;
  power+=a*a;
  l+=(a-x[b+1])**2;m+=(a-x[b])**2;r+=(a-x[b-1])**2;
  half+=(a-x[j-h])**2;third+=(a-x[j-q])**2;
 }
 // Reject weak, aperiodic, octave-ambiguous or poorly localized peaks.
 if(power<span/step*1e-7||m>.035*power||Math.min(half,third)<.25*power)return null;
 const d=l+r-2*m;
 if(!(d>0))return null;
 const delta=(l-r)/(2*d);
 if(Math.abs(delta)>.95)return null;
 // Compare at a multi-period lag across the analysis window. This
 // catches slow modulation that a single-period test can miss.
 const cycles=Math.max(2,Math.round(.04*p.f)),offset=Math.round(cycles*lag);
 let left=0,mid=0,right=0,total=0;
 for(let j=n-1;j>=Math.max(offset+1,n-Math.round(sr*.16)+offset+1);j-=step*2){
  const v=x[j],b=j-offset;
  total+=v*v;
  left+=(v-x[b+1])**2;mid+=(v-x[b])**2;right+=(v-x[b-1])**2;
 }
 const bowed=i==='violin'||i==='viola'||i==='cello';
 const limit=i==='double-bass' ? .003 : bowed ? .04 : .015;
 if(!total||mid>limit*total||left+right<=2*mid)return null;
 const shift=(left-right)/(2*(left+right-2*mid));
 if(Math.abs(shift)>2)return null;
 const f=cycles*sr/(offset+shift);
 if(!(Math.abs(1200*Math.log2(f/p.f))<3))return null;
 return {f,confidence:Math.min(p.confidence,1-m/(2*power))};
}
function sustainLive(x,sr,i,t){
 const s=sustainAnchor;
 const continuous=s&&s.i===i&&s.sr===sr&&t>s.t&&t-s.t<=130;
 // Back off on vibrato and attacks instead of paying for two detectors.
 let wait=continuous?Math.max(0,s.wait-1):0;
 if(continuous&&!s.wait&&s.used<3){
  const y=sustainEstimate(x,sr,s.p,i);
  if(y){s.used++;return y}
  wait=3;
 }
 const p=baselinePitch(x,sr,false,i),[lo,hi]=sustainRanges.get(i);
 sustainAnchor=p&&p.confidence>=.88&&p.f>=lo&&p.f<=hi?{p,sr,i,t,used:0,wait}:null;
 return p;
}
function resetLivePitch(){sustainAnchor=null;livePitchTracker=null;livePitchKey='';livePitchTime=-Infinity}
function livePitch(buffer,sr,shortOnly,instrument,t){
 if(!shortOnly&&sustainRanges.has(instrument)){
  livePitchTracker=null;livePitchKey='';livePitchTime=-Infinity;
  return sustainLive(buffer,sr,instrument,t);
 }
 sustainAnchor=null;
 if(shortOnly||(!adaptiveInstruments.has(instrument)&&instrument!=='tuba')){resetLivePitch();return baselinePitch(buffer,sr,shortOnly,instrument)}
 const key=instrument+'/'+sr;
 if(key!==livePitchKey||t-livePitchTime>250){livePitchTracker=adaptiveTracker(instrument==='flute'?'stable':instrument==='bb-clarinet'?'clarinet-fast':'fast');livePitchKey=key}
 livePitchTime=t;
 if(instrument==='tuba'){
  // No redundant 149/149/120/170 ms calculations: retain existing detector;
  // independent wave/peak correlation may recover a missing pitch.
  const p=baselinePitch(buffer,sr,false,instrument);if(p&&p.confidence>=.68)return p;
  return tunerPeriod(buffer,sr,instrument,'dual');
 }
 return livePitchTracker(adaptiveCandidates(buffer,sr,instrument,true));
}

function detectPitchLong(buffer,sr){return fundamentalPeriod(buffer,sr,.17)}
function syncEcho(){const track=stream?.getAudioTracks()[0];if(metroRunning||droneOn)return;if(!track||!track.applyConstraints)return;const enabled=metroRunning&&!$('follow').checked;echoQueue=echoQueue.catch(()=>{}).then(async()=>{if(track!==stream?.getAudioTracks()[0]||track.readyState==='ended')return;if(enabled!==(metroRunning&&!$('follow').checked))return;if(track.getSettings?.().echoCancellation===enabled)return;try{await track.applyConstraints({echoCancellation:enabled,noiseSuppression:false,autoGainControl:false,channelCount:1});}catch{}})}
function micButtons(pending){$('audioInput').disabled=inputSwitching||pending||!routeInputs.some(d=>d.deviceId&&d.deviceId!=='default');$('audioRouteMic').disabled=inputSwitching;$('audioRouteMic').textContent=pending?'準備をキャンセル':stream?'マイクを停止':'マイクを開始・機器を確認';for(const id of ['micStart','toneMic']){$(id).disabled=inputSwitching;$(id).textContent=pending?'準備をキャンセル':stream?'マイクを停止':'マイクを開始'}}
function micStartStatus(message){micStage=message;$('micState').textContent=message;$('analysisStatus').textContent=message;$('audioInputStatus').textContent=message;$('audioRouteNotice').textContent=message}
function micStartError(e,stage){
 if(e.name==='NotAllowedError')return 'マイクの使用が許可されていません。Safariのマイク設定を確認してください。';
 if(routeInputId&&['NotFoundError','OverconstrainedError'].includes(e.name))return '指定したマイクを使用できません。音声設定で入力を選び直してください。';
 if(e.name==='NotReadableError')return 'マイクを使用できません。他の録音や通話を終了して再試行してください。';
 return stage+'：'+(e.message||e.name||String(e));
}
async function requestMicStream(){
 try{return await navigator.mediaDevices.getUserMedia({audio:routeInputConstraints(),video:false})}
 catch(e){if(!routeInputId&&['OverconstrainedError','TypeError'].includes(e.name))return navigator.mediaDevices.getUserMedia({audio:true,video:false});throw e}
}
async function startMic(){
 if(micPending)return micPending;
 if(stream&&micContext?.state==='running')return true;
 if(stream)stopMic();
 const gen=++micGeneration;micButtons(true);$('micError').textContent='';micStartStatus('マイクの使用許可を確認中…');
 // Initiate both operations in the tap, before awaiting either one.
 let capture,ctx,unlock;
 try{
  if(!navigator.mediaDevices?.getUserMedia)throw Error('マイクはHTTPSまたはlocalhostで開いてください。');
  setAudioSession(true);
  const Audio=window.AudioContext||window.webkitAudioContext;
  if(!Audio)throw Error('このブラウザは音声解析に対応していません。');
  ctx=new Audio();micContext=ctx;
  unlock=resumeAudio(ctx,false).catch(()=>null);
  capture=requestMicStream();
 }catch(e){stopMic();const msg=micStartError(e,'マイクの準備');$('micError').textContent=$('analysisStatus').textContent=$('audioRouteNotice').textContent=msg;return false}
 const task=(async()=>{
  let candidate=null,stage='マイクの使用許可';
  try{
   candidate=await capture;
   if(gen!==micGeneration||ctx!==micContext||document.hidden){candidate.getTracks().forEach(t=>t.stop());if(gen===micGeneration)stopMic();return false}
   stream=candidate;stage='マイク入力の開始';micStartStatus('マイク入力の処理を開始中…');
   attachInputGraph();
   await unlock;
   if(gen!==micGeneration||ctx!==micContext)return false;
   if(ctx.state!=='running')await resumeAudio(ctx,false);
   if(gen!==micGeneration||ctx!==micContext||document.hidden){if(gen===micGeneration)stopMic();return false}
   for(const track of candidate.getTracks())track.addEventListener('ended',()=>{if(stream===candidate){stopMic();$('micError').textContent=$('analysisStatus').textContent=$('audioRouteNotice').textContent='マイク接続が終了しました。再度開始してください。'}});
   ctx.addEventListener('statechange',()=>{if(ctx!==micContext||!stream||micPending)return;if(ctx.state==='running'){ $('micState').textContent='マイク ON';return}if(document.hidden)return;$('micState').textContent='マイク一時停止';$('micError').textContent=$('audioRouteNotice').textContent='入力が中断されました。マイクを停止して開始し直してください。'});
   $('micState').textContent='マイク ON';$('analysisStatus').textContent='音を出してください';$('audioRouteNotice').textContent='マイクを開始しました。';
   listenAfter=performance.now()+250;lastFrame=0;cancelAnimationFrame(raf);raf=requestAnimationFrame(frame);
   void refreshAudioRoutes();if(toneVisible())void startEnvelope().catch(e=>{$('attackStatus').textContent='発音測定を開始できません：'+e.message});
   return true;
  }catch(e){if(candidate&&stream!==candidate)candidate.getTracks().forEach(t=>t.stop());if(gen===micGeneration){stopMic();const msg=micStartError(e,stage);$('micError').textContent=$('analysisStatus').textContent=$('audioRouteNotice').textContent=msg}return false}
 })();
 micPending=task;
 try{return await task}finally{if(micPending===task){micPending=null;micStage='';micButtons(false);routeTrackStatus()}}
}
function stopMic(){resetLivePitch();globalThis.practiceStop?.();analysisLive=null;micGeneration++;micPending=null;micStage='';stopEnvelope();if(stream)stream.getTracks().forEach(t=>t.stop());stream=null;setAudioSession(false);if(!metroRunning)audioNeedsReset=true;closeMicContext();routeTrackStatus();cancelAnimationFrame(raf);stopDrone();lastMidi=stableMidi=lastPitch=null;stableCount=0;history=[];spectralHistory=[];latestSpectrum=null;$('micState').textContent='マイク停止';micButtons(!!micPending);$('analysisStatus').textContent='マイク停止中';clearDisplay();drawAnalysis(null,null,null);refreshReference()}
$('micStart').onclick=$('toneMic').onclick=()=>{if(!inputSwitching)return stream||micPending?stopMic():startMic()};
let dronePhase='listen',phaseAt=0,quietReady=0,quietEnd=0,followHeld=false,droneStarts=0,droneStops=0,outputInterrupts=0,lastDiagnostic=0;
function stopOsc(){if(droneOsc){droneStops++;const o=droneOsc,g=droneGain,now=ac.currentTime;g.gain.cancelScheduledValues(now);g.gain.setTargetAtTime(0,now,.006);if(dronePhase==='sound')droneCleanFrom=Math.max(droneCleanFrom,now+outputLag()+.06);try{o.stop(now+.04)}catch{};o.onended=()=>{o.disconnect();g.disconnect()};droneOsc=droneGain=null}}
function playDrone(m){if(!ac||!droneOn)return;if(!droneOsc){droneStarts++;droneOsc=ac.createOscillator();droneGain=ac.createGain();droneOsc.type='sine';droneOsc.frequency.value=freq(m);droneGain.gain.value=0;droneOsc.connect(droneGain);droneGain.connect(droneBus);droneOsc.start()}else droneOsc.frequency.setTargetAtTime(freq(m),ac.currentTime,.008);droneMidi=m;lastFollowConfirmed=performance.now();const now=ac.currentTime;if(dronePhase!=='sound'){droneGain.gain.cancelScheduledValues(now);droneGain.gain.setTargetAtTime(.90,now,.012);}dronePhase='sound';phaseAt=performance.now();updateDroneNote()}
function updateDroneNote(){if(droneOn&&droneMidi!==null){const text=`基準音：${noteLabel(droneMidi)} / ${freq(droneMidi).toFixed(1)} Hz（実音周波数）・${followHeld?'保持中（次の音を待っています）':'自動追従中'}`;if($('droneStatus').textContent!==text)$('droneStatus').textContent=text}}
function stopDrone(){droneGeneration++;droneOn=false;resetFollowEvidence();stopOsc();droneMidi=null;dronePhase='listen';$('drone').textContent='基準音 OFF';$('drone').classList.remove('active');$('droneStatus').textContent='イヤホンでは連続再生します。スピーカー使用時はイヤホン設定をOFFにしてください。';listenAfter=performance.now()+180}
function reacquire(){stopOsc();resetFollowEvidence();droneMidi=null;clearPitchEvidence();lastCleanListen=performance.now();invalidateAnalysis();listenAfter=performance.now()+120;dronePhase='listen';$('droneStatus').textContent='次の音を自動検出中…'}
// Speaker mode actively mutes its own output before taking fresh microphone samples.
function speakerListen(t){if(!droneOn||$('follow').checked||!droneOsc)return true;
 if(dronePhase==='sound'){if(t-phaseAt<900)return false;const now=ac.currentTime;droneGain.gain.cancelScheduledValues(now);droneGain.gain.setTargetAtTime(0,now,.004);droneCleanFrom=now+outputLag()+.055;dronePhase='quiet';quietReady=t+80;quietEnd=t+900;followCandidate=null;return false}
 if(dronePhase==='quiet'){if(t<quietReady)return false;if(t>quietEnd){stopOsc();droneMidi=null;dronePhase='listen';followCandidate=null;followWaiting();}return true}return true}
function updateFollow(p,m,t,samples,db){
 if(!droneOn)return;
 // Headphones: the oscillator is latched. Neither silence, clipping,
 // a missed pitch frame nor a quiet long tone is an instruction to stop.
 // Only a confirmed different note changes its frequency.
 if(p&&droneMidi!==null&&droneOsc&&dronePhase==='sound'&&p.confidence>=.80&&Math.abs(midi(p.f)-droneMidi)<.60){
  lastFollowConfirmed=t;followCandidate=null;if(followHeld){followHeld=false;updateDroneNote()}return
 }
 if(!p||p.confidence<.74||Math.abs(midi(p.f)-m)>.49){
  if(followCandidate&&t-followCandidate.last>200)followCandidate=null;
  if($('follow').checked&&droneOsc&&t-lastFollowConfirmed>450&&!followHeld){followHeld=true;updateDroneNote()}
  return
 }
 followCandidate=advanceFollowCandidate(followCandidate,m,t,p.confidence,midi(p.f));
 if(!followConfirmed(followCandidate))return;
 lastFollowConfirmed=t;followCandidate=null;followHeld=false;playDrone(m);invalidateAnalysis();
}
$('drone').onclick=async()=>{if(droneOn){stopDrone();return}if(dronePending)return;const gen=++droneGeneration;dronePending=true;$('drone').disabled=true;let ok;try{const micJob=startMic();const outputJob=audio(true).catch(e=>{if(gen===droneGeneration)$('micError').textContent='基準音の再生：'+e.message;return null});const [captured,output]=await Promise.all([micJob,outputJob]);ok=captured&&!!output}finally{dronePending=false;$('drone').disabled=false}if(!ok||!stream||gen!==droneGeneration)return;droneOn=true;$('drone').textContent='基準音 ON';$('drone').classList.add('active');reacquire();};$('follow').onchange=()=>{ $('routeHeadphones').checked=$('metroHeadphones').checked=$('follow').checked;syncEcho();clearPitchEvidence();lastCleanListen=performance.now();if(droneOn)reacquire()};$('a4').onchange=()=>{ $('a4').value=a4();stableMidi=null;stableCount=0;invalidateAnalysis();if(lastPitch)showPitch(lastPitch,performance.now(),true);if(droneOn)reacquire()};$('instrument').onchange=()=>{analysisLive=null;$('toneInstrument').textContent=$('instrument').selectedOptions[0].textContent;history=[];spectralHistory=[];latestSpectrum=null;refreshReference();updateNotationLabels();updateDroneNote();if(lastPitch){drawStaff(null);showPitch(lastPitch,performance.now(),true)}else drawStaff(null)};
function clearDisplay(){resetTunerView();if(staffMidi!==null)drawStaff(null);$('note').textContent='—';$('concertNote').textContent='—';$('pitchDesc').textContent='音を出すと測定します';$('cents').textContent='— cent';setTunerMeter(null)}
function instrumentKey(){const shift=instrumentShift();return ({2:'B♭管',14:'B♭管',9:'E♭管',21:'E♭管','-3':'E♭管',7:'F管',12:'1オクターブ移調','-12':'1オクターブ移調',0:'実音楽器'})[shift]||'移調楽器'}
function updateNotationLabels(){const key=instrumentKey();$('noteMode').textContent='記譜音（'+key+'）';$('staffMode').textContent=key+'・記譜音'}
function instrumentShift(){return Number($('instrument').selectedOptions[0]?.dataset.transpose||0)}
function writtenMidi(concertMidi,shift){return concertMidi+shift}
function displayMidi(concertMidi){return writtenMidi(concertMidi,instrumentShift())}
// The tuner has no key signature. Use flat spelling for Bb/Eb instruments
// as a practical display convention, not as a rule for written music.
const noteLetters=['C','D','E','F','G','A','B'],solfegeLetters=['ド','レ','ミ','ファ','ソ','ラ','シ'];
const mixedSpelling=[[0,0],[0,1],[1,0],[2,-1],[2,0],[3,0],[3,1],[4,0],[5,-1],[5,0],[6,-1],[6,0]];
const flatSpelling=[[0,0],[1,-1],[1,0],[2,-1],[2,0],[3,0],[4,-1],[4,0],[5,-1],[5,0],[6,-1],[6,0]];
function preferWrittenFlats(shift){return [2,14,9,21,-3].includes(shift)}
function spelledTunerNote(m,flat=false){const pc=((m%12)+12)%12,[letter,alter]=(flat?flatSpelling:mixedSpelling)[pc],oct=Math.floor(m/12)-1,mark=alter===-1?'♭':alter===1?'♯':'';return {letter,alter,oct,mark,english:noteLetters[letter]+mark+oct,solfege:solfegeLetters[letter]+mark+oct,d:7*(oct+1)+letter}}
function writtenSpelling(m){return spelledTunerNote(m,preferWrittenFlats(instrumentShift()))}
function writtenNoteName(m){return writtenSpelling(m).solfege}
function displayNote(concertMidi){return writtenNoteName(displayMidi(concertMidi))}
function noteLabel(concertMidi){return '記譜音 '+displayNote(concertMidi)+'（実音 '+name(concertMidi)+'）'}
// Display-only smoothing. The pitch detector, reference-tone tracking and
// tone-analysis history continue to use the original, unrounded estimates.
const tunerView={note:null,candidate:null,candidateSince:0,mean:0,last:0,meterAt:-Infinity,textAt:-Infinity,needle:null,rounded:null,state:'idle'};
function resetTunerView(){Object.assign(tunerView,{note:null,candidate:null,candidateSince:0,mean:0,last:0,meterAt:-Infinity,textAt:-Infinity,needle:null,rounded:null,state:'idle'})}
function setTunerMeter(c){
 const v=tunerView;
 if(c===null){v.state='idle';v.needle=null;$('tunerDisplay').dataset.pitchState='idle';$('pitchState').textContent='音を待っています';$('tunerLockMessage').textContent='音を待っています';$('tunerLockMoving').style.transform='translateX(0px)';return}
 const abs=Math.abs(c);
 // Hysteresis around the relaxed center zone prevents color flicker.
 const state=(v.state==='center'?abs<=10:abs<=8)?'center':c<0?'flat':'sharp';
 const changed=state!==v.state;
 if(changed){v.state=state;$('tunerDisplay').dataset.pitchState=state;$('pitchState').textContent=({center:'適正範囲内',flat:'やや低い',sharp:'やや高い'})[state];$('tunerLockMessage').textContent=({center:'ぴったり！',flat:'もう少し高く',sharp:'もう少し低く'})[state]}
 if(changed||v.needle===null||Math.abs(c-v.needle)>=2){v.needle=c;$('tunerLockMoving').style.transform='translateX('+(state==='center'?0:clamp(c,-50,50)*2.84)+'px)'}
}
function showPitch(p,t=performance.now(),force=false){
 const pitch=midi(p.f);if(!Number.isFinite(pitch))return;
 const v=tunerView,m=Math.round(pitch);
 let fresh=force||v.note===null||t-v.last>450;
 const dt=Math.max(0,t-v.last);v.last=t;
 if(!fresh&&m!==v.note){
  if(v.candidate!==m){v.candidate=m;v.candidateSince=t}
  const wait=Math.abs(pitch-v.note)>=.65?100:180;
  if(t-v.candidateSince<wait)return;
  fresh=true;
 }else{v.candidate=null}
 if(fresh){
  v.note=m;v.candidate=null;v.mean=pitch;v.needle=null;v.rounded=null;v.meterAt=v.textAt=-Infinity;v.state='idle';
  $('note').textContent=displayNote(m);$('concertNote').textContent=name(m);
  const n=displayMidi(m);if(staffMidi!==n)drawStaff(n);
 }else{
  // Time-based exponential average, independent of microphone frame rate.
  v.mean+=(pitch-v.mean)*(1-Math.exp(-dt/320));
 }
 const c=clamp(100*(v.mean-v.note),-50,50);
 if(fresh||t-v.meterAt>=100){v.meterAt=t;setTunerMeter(c)}
 if(fresh||t-v.textAt>=500){
  v.textAt=t;
  // Display in 5-cent steps, with extra hysteresis near step boundaries.
  if(v.rounded===null||Math.abs(c-v.rounded)>=4)v.rounded=Math.round(c/5)*5;
  const value=v.rounded||0;
  $('cents').textContent='約 '+(value>0?'+':'')+value+' cent';
  $('pitchDesc').textContent='約 '+Math.round(freq(v.mean))+' Hz（平均）';
 }
}
function sd(a){if(a.length<3)return null;const mean=a.reduce((s,x)=>s+x,0)/a.length;return Math.sqrt(a.reduce((s,x)=>s+(x-mean)**2,0)/a.length)}
function canvas(id){const c=$(id),w=c.clientWidth||300,h=c.clientHeight||148,d=Math.min(devicePixelRatio||1,2);if(c.width!==Math.round(w*d)||c.height!==Math.round(h*d)){c.width=Math.round(w*d);c.height=Math.round(h*d)}const ctx=c.getContext('2d');ctx.setTransform(d,0,0,d,0,0);ctx.clearRect(0,0,w,h);return [ctx,w,h]}
function setAnalysisText(id,value){const e=$(id),s=String(value);if(e.textContent!==s)e.textContent=s}
function dualVisible(){return wideLayout.matches&&dualEnabled}
function panelVisible(id){return activeTab===id||(dualVisible()&&secondaryTab===id)}
function toneVisible(){return panelVisible('tone')}
function tunerVisible(){return panelVisible('tuner')}
function drawAnalysis(p,db,hz){const valid=history.length>=3;const ps=valid?sd(history.map(v=>v.c)):null,ls=valid?sd(history.map(v=>v.db)):null;setAnalysisText('pitchSD',ps===null?'—':ps.toFixed(1));setAnalysisText('levelSD',ls===null?'—':ls.toFixed(1));setAnalysisText('level',db===null?'—':db.toFixed(1));setAnalysisText('periodicity',p?Math.round(p.confidence*100)+'%':'—');if(!toneVisible())return;let [ctx,w,h]=canvas('trace');ctx.font='11px system-ui';ctx.fillStyle='#b9a98a';ctx.strokeStyle='#493f2b';for(const v of [-50,0,50]){let y=12+(50-v)/100*(h-24);ctx.beginPath();ctx.moveTo(32,y);ctx.lineTo(w-8,y);ctx.stroke();ctx.fillText(v,3,y+4)}if(history.length){ctx.strokeStyle='#d4af57';ctx.lineWidth=2;ctx.beginPath();const end=performance.now();history.forEach((v,i)=>{const x=32+clamp(1-(end-v.t)/2000,0,1)*(w-40),y=12+(50-clamp(v.c,-50,50))/100*(h-24);i?ctx.lineTo(x,y):ctx.moveTo(x,y)});ctx.stroke()}if(!hz){analysisLive=null;if(latestSpectrum||spectralHistory.length||!stream||metroRunning||droneOn)drawSpectrum(null,null)}drawAttack()}
// Keep the long-tone reference stable across brief pitch-boundary crossings.
function longToneAnchor(last,pitch,t){return last&&t-last.t<=350&&Math.abs(pitch-last.m)<.75?last.m:Math.round(pitch)}
function paintLiveSpectrum(t){if(!analysisLive||!stream||metroRunning||droneOn||t-analysisLive.t>160||t-lastSpectrumPaint<100)return;lastSpectrumPaint=t;drawSpectrum(analysisLive.hz,analysisLive.db,analysisLive.m,t)}
function frame(t){if(!stream)return;raf=requestAnimationFrame(frame);if(t-lastDiagnostic>=1000){lastDiagnostic=t;if($('audioRoutes').open)$('audioDiagnostic').textContent='入力：'+(micContext?.state||'停止')+' / 出力：'+(ac?.state||'停止')+' / 基準音の開始 '+droneStarts+'・停止 '+droneStops+' / 出力中断 '+outputInterrupts+' / '+($('follow').checked?'連続':'スピーカー');}if(!analyser||!micContext||micContext.state!=='running')return;const interval=tunerVisible()?40:activeTab==='tone'?50:40;if(t-lastFrame<interval){return;}lastFrame=t;if(t<listenAfter||!speakerListen(t))return;analyser.getFloatTimeDomainData(buf);const guard=speakerPitchWindow();if(guard===false){waitForCleanAudio(t);return}lastCleanListen=t;const samples=guard||buf;let sq=0,peak=0;const count=Math.min(samples.length,Math.round(micContext.sampleRate*.072));for(let i=samples.length-count;i<samples.length;i++){const v=samples[i];sq+=v*v;peak=Math.max(peak,Math.abs(v))}const db=20*Math.log10(Math.max(1e-7,Math.sqrt(sq/count)));let p=db>-76?livePitch(samples,micContext.sampleRate,!!guard||(dronePhase==='quiet'&&!$('follow').checked),$('instrument').value,t):(resetLivePitch(),null);if(p&&((guard&&p.f*samples.length/micContext.sampleRate<3)||p.confidence<.68))p=null;globalThis.practicePitch?.(p,t,db,samples,micContext.sampleRate,peak);const clean=!metroRunning&&!droneOn&&peak<.98;if(p){lastPitch=p;lastValid=t;const m=Math.round(midi(p.f));lastMidi=m;if(tunerVisible())showPitch(p,t);if(stableMidi===m&&t-lastStableEvidence<=650)stableCount++;else{stableMidi=m;stableCount=1}lastStableEvidence=t;updateFollow(p,m,t,samples,db);if(clean&&toneVisible()){const pitch=midi(p.f),last=history.at(-1),anchor=longToneAnchor(last,pitch,t);if(last&&(anchor!==last.m||t-last.t>350))history=[];history.push({t,m:anchor,c:100*(pitch-anchor),db});analysisLive={t,hz:p.f,db,m:anchor};}}else{analysisLive=null;stableCount=0;if(tunerVisible()&&t-lastValid>180&&tunerView.state==='center')setTunerMeter(null);updateFollow(null,null,t,null,db);if(t-lastValid>(guard?900:650)&&(lastMidi!==null||lastPitch!==null||tunerView.state!=='idle')){lastMidi=lastPitch=null;clearDisplay();history=[];}}if(!clean){history=[];analysisLive=null;}if(history.length)history=history.filter(v=>t-v.t<=2000);if(toneVisible())$('analysisStatus').textContent=metroRunning?'メトロノームの音が混ざるため音質分析を停止中':droneOn?'基準音が混ざるため音質分析を停止中':peak>=.98?'入力が大きすぎます。端末を離してください。':p?'測定中：'+noteLabel(Math.round(midi(p.f))):'音を出してください';if(toneVisible()){drawAnalysis(clean?p:null,clean?db:null,clean&&p?p.f:null);paintLiveSpectrum(t)}}
$('changeInstrument').onclick=()=>{document.querySelector('[data-tab=tuner]').click();$('instrument').focus()};$('clear').onclick=()=>{analysisLive=null;history=[];spectralHistory=[];latestSpectrum=null;attackResult=null;resetAttack();$('attackMs').textContent='—';$('attackStatus').textContent='一度静かにしてから音を出してください。';drawAnalysis(null,null,null)};const wideLayout=matchMedia('(min-width: 760px)');let dualEnabled=true,secondaryTab='tone';
const panelIds=['metro','tuner','tone','score','practice'];
function updateVisiblePanels(){const dual=dualVisible();if(secondaryTab===activeTab)secondaryTab=activeTab==='tone'?'tuner':'tone';const main=document.querySelector('main');main.classList.toggle('dual-layout',dual);$('dualControls').hidden=!dual;$('dualToggle').hidden=!wideLayout.matches;$('dualToggle').setAttribute('aria-pressed',String(dualEnabled));$('dualToggle').textContent=dualEnabled?'単独表示':'2画面表示';$('dualSelectors').hidden=!dual;for(const id of ['leftPanel','rightPanel']){const el=$(id),other=id==='leftPanel'?secondaryTab:activeTab;for(const opt of el.options)opt.disabled=opt.value===other;el.value=id==='leftPanel'?activeTab:secondaryTab;}for(const s of document.querySelectorAll('main>section')){s.hidden=!panelVisible(s.id);s.classList.toggle('panel-left',dual&&s.id===activeTab);s.classList.toggle('panel-right',dual&&s.id===secondaryTab)}for(const x of document.querySelectorAll('nav button')){x.classList.toggle('active',x.dataset.tab===activeTab);x.classList.toggle('secondary-active',dual&&x.dataset.tab===secondaryTab)}}
function refreshVisiblePanels(){updateVisiblePanels();analysisLive=null;if(toneVisible()){if(stream&&micContext&&!envelopeNode)void startEnvelope().catch(()=>{});history=[];spectralHistory=[];latestSpectrum=null;resetAttack();drawAnalysis(null,null,null);drawAttack()}else{stopEnvelope();spectralHistory=[];latestSpectrum=null;refreshReference();resetAttack();stopModel()}if(tunerVisible()){updateNotationLabels();if(lastPitch&&performance.now()-lastValid<=650)showPitch(lastPitch,performance.now(),true);else clearDisplay()}if(panelVisible('score'))globalThis.refreshScorePanel?.()}
function changePanels(left,right=secondaryTab){globalThis.practiceStop?.();globalThis.stopScorePanel?.();activeTab=left;secondaryTab=right;if(toneVisible()&&!dualVisible()&&(droneOn||dronePending))stopDrone();refreshVisiblePanels()}
for(const btn of document.querySelectorAll('nav button'))btn.onclick=()=>changePanels(btn.dataset.tab,btn.dataset.tab===secondaryTab?activeTab:secondaryTab);
$('leftPanel').onchange=()=>changePanels($('leftPanel').value);
$('rightPanel').onchange=()=>changePanels(activeTab,$('rightPanel').value);
$('dualToggle').onclick=()=>{dualEnabled=!dualEnabled;changePanels(activeTab)};
wideLayout.addEventListener('change',()=>changePanels(activeTab));updateVisiblePanels();

// Staff: diatonic positions, accidentals, ledger lines. Middle C = MIDI 60.

let staffMidi=null;function diatonic(m){return writtenSpelling(m).d}
function staffGeometry(m,clef){const bottom=diatonic(({bass:43,alto:53,tenor:50,treble:64})[clef]),d=diatonic(m)-bottom;return {d,ledgers:d<0?Array.from({length:Math.floor(-d/2)},(_,i)=>-2*(i+1)):d>8?Array.from({length:Math.floor((d-8)/2)},(_,i)=>10+2*i):[]}}
// Clef paths in half-staff-space units (one line gap = 2 units).
// The G spiral is centered on the G line, the F dots flank the F line,
// and the C clef notch is centered on middle C. No platform glyph metrics.
function clefAnchor(clef){return ({treble:2,bass:6,alto:4,tenor:6})[clef]}
// Bravura (Steinberg), SIL OFL 1.1; outlines from VexFlow 4.2.5.
// See assets/Bravura-OFL.txt. These outlines use 360 units per staff space.
// SMuFL clef origins are on the G, F and middle-C reference lines.
const CLEF_OUTLINES={"gClef":"M541 598 C539 615 541 616 550 625 C706 770 824 953 824 1174 C824 1299 789 1423 730 1509 C708 1541 671 1581 655 1581 C635 1581 590 1544 562 1512 C455 1394 420 1214 420 1064 C420 981 431 887 441 828 C444 811 445 808 428 793 C220 622 0 416 0 125 C0 -125 171 -363 524 -363 C557 -363 595 -360 624 -354 C639 -351 642 -350 645 -367 C662 -464 684 -589 684 -657 C684 -870 540 -896 455 -896 C377 -896 340 -873 340 -854 C340 -844 353 -840 386 -829 C431 -816 482 -778 482 -694 C482 -615 432 -547 344 -547 C248 -547 190 -624 190 -713 C190 -806 246 -948 464 -948 C560 -948 747 -904 747 -660 C747 -577 721 -441 706 -351 C703 -334 704 -336 724 -327 C870 -269 966 -147 966 16 C966 200 831 363 619 363 C582 363 582 363 577 389 Z M677 1358 C724 1358 763 1319 763 1240 C763 1080 626 950 513 851 C503 842 497 844 494 863 C488 900 485 949 485 995 C485 1220 589 1358 677 1358 Z M520 377 C524 350 524 351 498 343 C372 300 289 186 289 63 C289 -66 357 -158 455 -192 C467 -196 484 -200 494 -200 C505 -200 511 -193 511 -184 C511 -174 500 -170 490 -166 C429 -140 386 -78 386 -12 C386 71 442 132 530 157 C553 163 556 161 559 145 L631 -284 C634 -300 632 -300 611 -304 C588 -308 559 -311 530 -311 C278 -311 115 -171 115 29 C115 114 130 228 249 363 C336 459 402 513 469 567 C484 579 487 577 490 562 Z M619 148 C616 166 618 170 635 168 C752 158 848 60 848 -66 C848 -157 793 -230 713 -271 C696 -279 693 -279 690 -262 Z","fClef":"M363 377 C112 377 0 194 0 56 C0 -59 60 -158 177 -158 C268 -158 330 -95 330 -6 C330 86 262 144 192 144 C153 144 138 134 120 134 C101 134 96 145 96 160 C96 217 183 323 330 323 C482 323 549 173 549 -53 C549 -455 350 -680 14 -871 C1 -878 -7 -886 -7 -897 C-7 -906 -1 -914 12 -914 C19 -914 27 -912 36 -907 C390 -734 765 -478 765 -40 C765 210 612 377 363 377 Z M906 259 C861 259 827 225 827 180 C827 135 861 101 906 101 C950 101 985 135 985 180 C985 225 950 259 906 259 Z M907 -102 C863 -102 829 -135 829 -180 C829 -225 863 -258 907 -258 C952 -258 985 -225 985 -180 C985 -135 952 -102 907 -102 Z","cClef":"M331 694 C331 714 321 724 301 724 L300 724 C279 724 269 714 269 694 L269 -694 C269 -714 279 -724 300 -724 L301 -724 C321 -724 331 -714 331 -694 L331 -63 C331 -52 338 -53 344 -55 C382 -65 442 -102 472 -265 C477 -288 485 -301 500 -301 C516 -301 523 -287 530 -262 C549 -199 582 -128 684 -128 C778 -128 804 -220 804 -409 C804 -598 770 -683 651 -683 C631 -683 528 -674 528 -644 C528 -636 552 -628 567 -622 C596 -612 625 -583 625 -528 C625 -465 583 -429 527 -429 C465 -429 416 -471 416 -547 C416 -638 495 -729 667 -729 C903 -729 1007 -563 1007 -413 C1007 -215 897 -76 706 -76 C664 -76 636 -84 618 -89 C603 -94 589 -96 576 -88 C556 -75 524 -29 524 0 C524 29 556 75 576 88 C589 96 603 94 618 89 C636 84 664 76 706 76 C897 76 1007 215 1007 413 C1007 563 903 729 667 729 C495 729 416 638 416 547 C416 471 465 429 527 429 C583 429 625 465 625 528 C625 583 596 612 567 622 C552 628 528 636 528 644 C528 674 631 683 651 683 C770 683 804 598 804 409 C804 220 778 128 684 128 C582 128 549 199 530 262 C523 287 516 301 500 301 C485 301 477 288 472 265 C442 102 382 65 344 55 C338 53 331 52 331 63 Z M30 724 C10 724 0 714 0 694 L0 -694 C0 -714 10 -724 30 -724 L154 -724 C174 -724 184 -714 184 -694 L184 694 C184 714 174 724 154 724 Z"};
function clefMarkup(clef,x,y,spacing){
 const glyph=CLEF_OUTLINES[clef==='treble'?'gClef':clef==='bass'?'fClef':'cClef'];
 const scale=spacing/180;
 return '<g transform="translate('+x+' '+y+') scale('+scale+' '+(-scale)+')" fill="#ecd79e" stroke="none" aria-hidden="true"><path d="'+glyph+'"/></g>';
}
// Fixed staff layout with conventional octave displacement; keep note spelling consistent.
function staffLayout(geo,clef){return {spacing:11.5,center:4,anchor:clefAnchor(clef)}}
function staffDisplayNote(m,clef){let displayed=m,octaves=0,geo=staffGeometry(displayed,clef);while(geo.d>12){displayed-=12;octaves++;geo=staffGeometry(displayed,clef)}while(geo.d< -4){displayed+=12;octaves--;geo=staffGeometry(displayed,clef)}return {displayed,octaves,geo}}
function octaveLabel(n){return n===0?'':(Math.abs(n)*7+1)+(Math.abs(n)===1?(n>0?'va':'vb'):(n>0?'ma':'mb'))}
function staffAccidental(m,clef){const s=writtenSpelling(m);return clef==='bass'&&(s.letter===6||s.letter===2)?(s.alter===-1?'':s.alter===0?'♮':s.mark):s.mark}
function drawStaff(m){staffMidi=m;const e=$('staffSvg'),pref=$('clef').value;let clef=pref==='auto'?($('instrument').selectedOptions[0].dataset.clef||'treble'):pref;const shown=m===null?{geo:{d:4,ledgers:[]},octaves:0,displayed:null}:staffDisplayNote(m,clef),geo=shown.geo;const layout=staffLayout(geo,clef),spacing=layout.spacing,cy=d=>110+(layout.center-d)*spacing;let markup='';for(let i=0;i<=8;i+=2)markup+=`<line x1="16" x2="304" y1="${cy(i)}" y2="${cy(i)}" stroke="#e5dac1" stroke-width="1.65"/>`;markup+=clefMarkup(clef,25,cy(layout.anchor),spacing);if(clef==='bass')markup+=`<text x="106" y="${cy(2)+spacing*.7}" font-size="${spacing*3.1}" fill="#f1e7d0" text-anchor="middle">♭</text><text x="120" y="${cy(5)+spacing*.7}" font-size="${spacing*3.1}" fill="#f1e7d0" text-anchor="middle">♭</text>`;if(m!==null){const y=cy(geo.d),up=geo.d<4;for(const d of geo.ledgers)markup+=`<line x1="162" x2="210" y1="${cy(d)}" y2="${cy(d)}" stroke="#f0e4cb" stroke-width="2"/>`;const acc=staffAccidental(shown.displayed,clef);if(acc)markup+=`<text x="149" y="${y+spacing*.7}" font-size="${spacing*3.1}" fill="#ecd79e" text-anchor="middle">${acc}</text>`;markup+=`<ellipse cx="186" cy="${y}" rx="${spacing*1.38}" ry="${spacing*.83}" transform="rotate(-18 186 ${y})" fill="#d4af57"/><line x1="${186+(up?1:-1)*spacing}" x2="${186+(up?1:-1)*spacing}" y1="${y}" y2="${y+(up?-1:1)*spacing*3.5}" stroke="#d4af57" stroke-width="2.5"/>`;if(shown.octaves){const label=octaveLabel(shown.octaves);markup+=`<text x="240" y="${Math.max(20,Math.min(202,y+5))}" font-size="18" font-weight="700" fill="#ecd79e" font-style="italic">${label}</text>`}e.setAttribute('aria-label',`${writtenNoteName(m)}${shown.octaves?'（'+octaveLabel(shown.octaves)+'）':''}、${({bass:'ヘ',treble:'ト',alto:'ハ（アルト）',tenor:'ハ（テナー）'})[clef]}音記号`)}else e.setAttribute('aria-label','音を待っています');e.innerHTML=markup}
$('clef').onchange=()=>drawStaff(staffMidi);updateNotationLabels();drawStaff(null);
// AudioWorklet receives contiguous audio blocks independently of animation frames.
let envelopeNode=null,envelopeSink=null,envelopeGeneration=0,attackResult=null,attack=null,quiet=[],lastEnvTime=null;
function resetAttack(){attack=null;quiet=[];lastEnvTime=null}
async function startEnvelope(){const ctx=micContext;resetAttack();const generation=++envelopeGeneration;if(!ctx.audioWorklet){$('attackStatus').textContent='このブラウザは発音測定に未対応です。';return}const code=`class Envelope extends AudioWorkletProcessor {constructor(){super();this.n=0;this.sq=0;this.peak=0;this.batch=[];this.size=Math.round(sampleRate*.005)}process(inputs){const a=inputs[0]?.[0];if(a){for(let i=0;i<a.length;i++){const v=a[i];this.sq+=v*v;this.peak=Math.max(this.peak,Math.abs(v));if(++this.n>=this.size){this.batch.push({t:(currentFrame+i+1)/sampleRate*1000,v:Math.sqrt(this.sq/this.n),peak:this.peak});this.n=0;this.sq=0;this.peak=0;if(this.batch.length>=4){this.port.postMessage(this.batch);this.batch=[]}}}}return true}}registerProcessor('sonora-envelope',Envelope);`;const url=URL.createObjectURL(new Blob([code],{type:'text/javascript'}));try{if(!ctx._sonoraEnvelope){await ctx.audioWorklet.addModule(url);ctx._sonoraEnvelope=true}if(!stream||ctx!==micContext||generation!==envelopeGeneration)return;envelopeNode=new AudioWorkletNode(ctx,'sonora-envelope');envelopeSink=ctx.createGain();envelopeSink.gain.value=0;source.connect(envelopeNode);envelopeNode.connect(envelopeSink);envelopeSink.connect(ctx.destination);envelopeNode.port.onmessage=e=>{if(generation===envelopeGeneration)for(const v of e.data){globalThis.practiceEnvelope?.(v);processEnvelope(v)}};$('attackStatus').textContent='一度静かにしてから音を出してください。'}catch(e){if(generation===envelopeGeneration)$('attackStatus').textContent='発音測定を開始できません：'+e.message}finally{URL.revokeObjectURL(url)}}
function stopEnvelope(){envelopeGeneration++;if(envelopeNode){envelopeNode.port.onmessage=null;try{source?.disconnect(envelopeNode)}catch{}envelopeNode.disconnect();envelopeNode.port.close();envelopeNode=null}envelopeSink?.disconnect();envelopeSink=null;resetAttack();if(!attackResult)$('attackStatus').textContent='マイクを開始すると測定します。'}
function median(a){const x=[...a].sort((a,b)=>a-b);return x.length?x[Math.floor(x.length/2)]:0}
function attackMeasure(samples,trigger){const steady=samples.filter(x=>x.t-trigger>=250&&x.t-trigger<=500).map(x=>x.v),base=median(samples.filter(x=>x.t<trigger-20).map(x=>x.v)),ref=median(steady);if(steady.length<35||ref<Math.max(.003,base*4)||samples.some(x=>x.peak>=.98))return null;const crossing=f=>{const target=base+f*(ref-base);for(let i=1;i<samples.length;i++){let a=samples[i-1],b=samples[i];if(b.t<trigger-150)continue;if(a.v<target&&b.v>=target)return a.t+(b.t-a.t)*(target-a.v)/(b.v-a.v)}return null};const lo=crossing(.1),hi=crossing(.9);if(lo===null||hi===null||hi<lo)return null;return {samples,trigger,base,ref,lo,hi,ms:hi-lo}}
function processEnvelope(v){if(!toneVisible()||metroRunning||droneOn||performance.now()<listenAfter){resetAttack();return}if(lastEnvTime!==null&&v.t-lastEnvTime>20)resetAttack();lastEnvTime=v.t;if(attack){attack.samples.push(v);if(v.t-attack.trigger>=500){attackResult=attackMeasure(attack.samples,attack.trigger);$('attackMs').textContent=attackResult?Math.round(attackResult.ms):'—';$('attackStatus').textContent=attackResult?'測定できました。次の発音も試してみよう。':'測定できませんでした。音を十分伸ばし、入力が大きすぎないようにしてください。';attack=null;quiet=[];drawAttack()}return}const base=median(quiet.map(x=>x.v));const trigger=Math.max(.0032,base*4);if(quiet.length>=30&&v.v>trigger){attack={trigger:v.t,samples:[...quiet,v]};$('attackStatus').textContent='測定中… そのまま音を伸ばそう。';return}if(v.v<.0032){quiet.push(v);if(quiet.length>40)quiet.shift()}else quiet=[]}
let attackPaint=null;
function drawAttack(){if(!toneVisible())return;const el=$('attackGraph'),w0=el.clientWidth||300,h0=el.clientHeight||148,d0=Math.min(devicePixelRatio||1,2);if(attackPaint&&attackPaint.result===attackResult&&attackPaint.w===w0&&attackPaint.h===h0&&attackPaint.d===d0&&el.width===Math.round(w0*d0)&&el.height===Math.round(h0*d0))return;const [c,w,h]=canvas('attackGraph');attackPaint={result:attackResult,w,h,d:d0};const left=34,right=w-10,top=12,bottom=h-22;c.font='10px system-ui';c.fillStyle='#b9a98a';c.strokeStyle='#493f2b';for(const y of [0,.1,.9,1]){const py=bottom-y*(bottom-top)*.8;c.beginPath();c.moveTo(left,py);c.lineTo(right,py);c.stroke();if(y!==1)c.fillText(Math.round(y*100)+'%',2,py+3)}if(!attackResult){c.textAlign='center';c.fillText('発音するとここに波形が表示されます',w/2,h/2);return}const a=attackResult,x=t=>left+clamp((t-a.trigger+150)/650,0,1)*(right-left),y=v=>bottom-clamp((v-a.base)/(a.ref-a.base),0,1.25)*(bottom-top)*.8;c.strokeStyle='#d4af57';c.lineWidth=2;c.beginPath();a.samples.forEach((v,i)=>i?c.lineTo(x(v.t),y(v.v)):c.moveTo(x(v.t),y(v.v)));c.stroke();c.fillStyle='#8d7a4f';c.strokeStyle='#8d7a4f';for(const t of [a.lo,a.hi]){c.setLineDash([3,3]);c.beginPath();c.moveTo(x(t),top);c.lineTo(x(t),bottom);c.stroke()}c.setLineDash([]);c.textAlign='center';c.fillText('−150',left,bottom+14);c.fillText('0',x(a.trigger),bottom+14);c.fillText('500 ms',right-17,bottom+14)}
// Compare normalized harmonic levels, not an aesthetic grade.
const HARMONIC_COUNT=30;
let spectralHistory=[],latestSpectrum=null,reference=null;function keyFor(m){return `${$('instrument').selectedIndex}|${m}|${a4()}`}
function meanSpectrum(rows){return Array.from({length:HARMONIC_COUNT},(_,i)=>{const vals=rows.map(r=>r.vals[i]).filter(Number.isFinite);return vals.length>=Math.ceil(rows.length*.7)&&vals.length>0?10*Math.log10(vals.reduce((s,v)=>s+10**(v/10),0)/vals.length):null})}
function spectrumDifference(a,b){const pairs=a.map((v,i)=>[v,b[i]]).filter(([v,r])=>Number.isFinite(v)&&Number.isFinite(r)&&(v>-45||r>-45));return pairs.length>=2?pairs.reduce((s,[v,r])=>s+Math.abs(v-r),0)/pairs.length:null}
function referenceReady(rows,now){return rows.length>=8&&rows.at(-1).t-rows[0].t>=650&&now-rows.at(-1).t<=220}
function refreshReference(){const ready=!!stream&&!!latestSpectrum&&referenceReady(spectralHistory,performance.now());$('saveRef').disabled=!ready;$('dropRef').disabled=!reference;$('toneDiff').textContent='—';if(!reference){$('refStatus').textContent=ready?'参照音として保存できます。':'同じ音を1秒ほど伸ばしてみよう。';return}if(!ready||latestSpectrum.key!==reference.key){$('refStatus').textContent='参照：'+reference.label+'。同じ音を1秒ほど伸ばしてみよう。';return}const db=median(spectralHistory.map(r=>r.db));const diff=spectrumDifference(meanSpectrum(spectralHistory),reference.vals);$('toneDiff').textContent=diff===null?'—':diff.toFixed(1);$('refStatus').textContent='参照：'+reference.label+(Math.abs(db-reference.db)>6?'。音量が異なるため参考値です。':'。小さい値ほど倍音構成が近いことを示します。')}
$('saveRef').onclick=()=>{if($('saveRef').disabled||!latestSpectrum||!referenceReady(spectralHistory,performance.now()))return;reference={key:latestSpectrum.key,vals:meanSpectrum(spectralHistory),db:median(spectralHistory.map(r=>r.db)),label:$('instrument').selectedOptions[0].textContent+' 実音 '+name(latestSpectrum.m)};refreshReference()};$('dropRef').onclick=()=>{reference=null;refreshReference()};
// Estimate a local inter-harmonic noise floor. Do not assign unresolved noise to a harmonic.
function harmonicPeaks(spectrum,bin,hz,count){
 const spacing=hz/bin,raw=Array(count).fill(null),floorDb=Array(count).fill(null);
 if(!Number.isFinite(spacing)||spacing<2)return {raw,floorDb};
 for(let k=1;k<=count;k++){
  const center=k*spacing;if(center>=spectrum.length-2)continue;
  const radius=Math.max(1,Math.floor(Math.min(6,spacing*.20,1+center*.002)));
  const left=Math.max(1,Math.round(center)-radius),right=Math.min(spectrum.length-2,Math.round(center)+radius);
  let peak=-Infinity,index=-1;for(let j=left;j<=right;j++)if(spectrum[j]>peak){peak=spectrum[j];index=j}
  if(!Number.isFinite(peak)||index<0||spectrum[index]<spectrum[index-1]||spectrum[index]<spectrum[index+1])continue;
  const width=Math.max(16,Math.min(96,Math.ceil(spacing*2))),side=[];
  // Blackman FFT main lobes span about six bins; omit the neighboring harmonic lobes.
  const exclusion=Math.min(3.2,spacing*.44);
  for(let j=Math.max(1,Math.floor(center-width));j<=Math.min(spectrum.length-2,Math.ceil(center+width));j++){
   const distance=Math.abs(j-Math.round(j/spacing)*spacing);
   if(distance<exclusion||Math.abs(j-index)<3||!Number.isFinite(spectrum[j]))continue;
   side.push(spectrum[j]);
  }
  if(side.length<4)continue;
  side.sort((a,b)=>a-b);
  const floor=side[Math.floor((side.length-1)*.75)];floorDb[k-1]=floor;
  if(peak-floor<8)continue;
  const power=10**(peak/10)-10**(floor/10);
  if(power>0)raw[k-1]=10*Math.log10(power);
 }
 return {raw,floorDb};
}
function drawSpectrum(hz,db,anchor=null,now=performance.now()){const [c,w,h]=canvas('harmonics');let vals=null;const statsDue=now-lastSpectrumStats>=150;if(hz&&analyser&&Number.isFinite(db)){analyser.getFloatFrequencyData(spec);const bin=micContext.sampleRate/analyser.fftSize,{raw}=harmonicPeaks(spec,bin,hz,HARMONIC_COUNT);const peak=Math.max(...raw.filter(Number.isFinite));if(Number.isFinite(peak)){vals=raw.map(v=>v===null?null:Math.max(-60,v-peak));if(statsDue){let sum=0,weighted=0;for(let i=0;i<raw.length;i++){const f=(i+1)*hz;if(!Number.isFinite(raw[i])||f>=12000||raw[i]<peak-60)continue;const power=10**(raw[i]/10);sum+=power;weighted+=power*f}$('centroid').textContent=sum?Math.round(weighted/sum):'—'}const m=anchor??Math.round(midi(hz)),key=keyFor(m);if(spectralHistory.length&&(spectralHistory.at(-1).key!==key||now-spectralHistory.at(-1).t>350))spectralHistory=[];latestSpectrum={key,m,vals,db,t:now,hz};spectralHistory.push(latestSpectrum);spectralHistory=spectralHistory.filter(r=>now-r.t<=2000)}}$('spectrumStatus').textContent=vals?('検出した倍音：'+vals.filter(Number.isFinite).length+' / '+HARMONIC_COUNT+'（雑音と区別できた成分）'):(hz?'雑音と区別できる倍音を検出できません。':'音を出すと倍音が表示されます。');if(!vals){latestSpectrum=null;spectralHistory=[];$('centroid').textContent='—';lastSpectrumStats=-Infinity;refreshReference()}else if(statsDue){lastSpectrumStats=now;refreshReference()}const ref=reference&&latestSpectrum&&reference.key===latestSpectrum.key?reference.vals:null,bw=(w-16)/HARMONIC_COUNT;c.font='10px system-ui';for(let i=0;i<HARMONIC_COUNT;i++){const xx=8+i*bw;const bar=(v,color,offset,width)=>{if(!Number.isFinite(v))return;const height=clamp((v+60)/60,0,1)*(h-24);c.fillStyle=color;c.fillRect(xx+offset,h-18-height,Math.max(1,width),height)};if(ref)bar(ref[i],'#8d7a4f',0,bw*.43);if(vals){bar(vals[i],'#d4af57',ref?bw*.45:0,ref?bw*.43:Math.max(1,bw-2));if(vals[i]===null){c.strokeStyle='#81765e';c.lineWidth=1;c.beginPath();c.moveTo(xx+1,h-23);c.lineTo(xx+Math.max(2,bw-2),h-18);c.stroke()}}if(i===0||(i+1)%5===0){c.fillStyle='#b9a98a';c.fillText(i+1,xx,h-4)}}if(typeof modelSpectrum!=='undefined')drawModelComparison()}
function syncDroneUI(){const button=$('metroDrone');button.textContent=$('drone').disabled?'追従音を準備中…':droneOn?'追従音 ON':'追従音 OFF';button.disabled=$('drone').disabled;button.classList.toggle('active',droneOn);$('metroDroneStatus').textContent=droneOn||$('drone').disabled?$('droneStatus').textContent:'メトロノームを止めずに、吹いた音の基準音を鳴らせます。';}
$('metroDrone').onclick=()=>$('drone').click();$('metroTuner').onclick=()=>document.querySelector('[data-tab=tuner]').click();$('metroHeadphones').onchange=()=>{$('follow').checked=$('metroHeadphones').checked;$('follow').onchange()};$('metroDroneVol').oninput=()=>{$('droneVol').value=$('metroDroneVol').value;volumes()};new MutationObserver(syncDroneUI).observe($('drone'),{attributes:true,childList:true,subtree:true});new MutationObserver(syncDroneUI).observe($('droneStatus'),{childList:true,subtree:true});syncDroneUI();volumes();
function stopForBackground(){inputSwitchGeneration++;previewGeneration++;stopMetro();stopMic();audioNeedsReset=true;releaseAudioSession()}
document.addEventListener('visibilitychange',()=>{if(document.hidden){if(micPending)return;stopForBackground()}});window.addEventListener('pagehide',stopForBackground);


function modelFFT(samples){const n=samples.length,re=new Float64Array(n),im=new Float64Array(n);for(let i=0;i<n;i++)re[i]=samples[i]*(.42-.5*Math.cos(2*Math.PI*i/n)+.08*Math.cos(4*Math.PI*i/n));for(let i=1,j=0;i<n;i++){let bit=n>>1;for(;j&bit;bit>>=1)j^=bit;j^=bit;if(i<j){const tmp=re[i];re[i]=re[j];re[j]=tmp}}for(let len=2;len<=n;len*=2){for(let j=0;j<len/2;j++){const cs=Math.cos(-2*Math.PI*j/len),sn=Math.sin(-2*Math.PI*j/len);for(let i=j;i<n;i+=len){const k=i+len/2,r=re[k]*cs-im[k]*sn,v=re[k]*sn+im[k]*cs;re[k]=re[i]-r;im[k]=im[i]-v;re[i]+=r;im[i]+=v}}}return Float32Array.from(re.subarray(0,n/2),(v,i)=>20*Math.log10(Math.max(1e-12,Math.hypot(v,im[i])/n)))}
function refineModelPitch(spec,bin,hz){let best=-Infinity,result=hz;for(let k=1;k<=8;k++){const center=k*hz/bin,r=Math.max(2,center*.045);let i=-1;for(let j=Math.max(1,Math.floor(center-r));j<=Math.min(spec.length-2,Math.ceil(center+r));j++)if(i<0||spec[j]>spec[i])i=j;if(i<1||spec[i]<spec[i-1]||spec[i]<spec[i+1])continue;const den=spec[i-1]-2*spec[i]+spec[i+1],delta=den?.5*(spec[i-1]-spec[i+1])/den:0,f=(i+clamp(delta,-.5,.5))*bin/k;if(Math.abs(f/hz-1)>.05)continue;const score=spec[i]-2*Math.log2(k);if(score>best){best=score;result=f}}return result}
function extractModelFrame(buffer,sr,seconds,instrument=''){const n=8192;if(buffer.length<n)return null;const start=Math.max(0,Math.min(buffer.length-n,Math.round(seconds*sr-n/2))),x=buffer.subarray(start,start+n);let sum=0;for(const v of x)sum+=v*v;const db=10*Math.log10(Math.max(1e-14,sum/n));if(db<-65)return null;const p=detectPitch(x,sr,false,instrument);if(!p||p.confidence<.88)return null;const spec=modelFFT(x),hz=refineModelPitch(spec,sr/n,p.f),{raw}=harmonicPeaks(spec,sr/n,hz,HARMONIC_COUNT),max=Math.max(...raw.filter(Number.isFinite));if(!Number.isFinite(max))return null;return {hz,db,vals:raw.map(v=>v===null?null:Math.max(-60,v-max))}}

// Real recorded examples. Preserve source pitch and do not analyze speaker playback.
const modelCatalog={"bb-trumpet":["B♭トランペット","MISBbtrumpet.html","Brass/Bbtrumpet/Trumpet.novib.mf.C4B4.aiff","C4〜B4・mf・ノンビブラート"],"flute":["フルート","MISflute.html","Woodwinds/flute/Flute.nonvib.mf.B3B4.aiff","B3〜B4・mf・ノンビブラート"],"bb-clarinet":["B♭クラリネット","MISBbclarinet.html","Woodwinds/Bbclarinet/BbClar.mf.C4B4.aiff","C4〜B4・mf"],"alto-sax":["アルトサックス","MISaltosaxophone.html","Woodwinds/altosaxophone/AltoSax.NoVib.mf.C4B4.aiff","C4〜B4・mf・ノンビブラート"],"f-horn":["Fホルン","MISFrenchhorn.html","Brass/frenchhorn/Horn.mf.C4B4.aiff","C4〜B4・mf"],"trombone":["トロンボーン","MIStenortrombone.html","Brass/tenortrombone/TenorTrombone.mf.C3B3.aiff","C3〜B3・mf"],"tuba":["チューバ","MIStuba.html","Brass/tuba/Tuba.mf.C2B2.aiff","C2〜B2・mf"]},modelBase="https://theremin.music.uiowa.edu/";
let modelObjectUrl=null,modelCustomName='',modelStarting=false,modelGeneration=0,modelPCM=null,modelSpectrum=null,modelAbort=null,modelLoad=null,modelFrameId=0,modelLastTime=-Infinity;
const modelAudio=$('modelAudio');const researchModels=new Map();
function stopModel(){modelStarting=false;stopModelTracking();modelAudio.pause();$('modelStop').disabled=true}
function selectModel(){stopModel();modelGeneration++;modelAbort?.abort();modelLoad=null;modelPCM=null;modelSpectrum=null;modelLastTime=-Infinity;$('modelSpectrumStatus').textContent='お手本を解析するとグラフに表示します。';$('modelAnalyze').disabled=false;$('modelPosition').disabled=true;drawModelComparison();const key=$('modelInstrument').value,entry=modelCatalog[key],research=researchModels.get(key);if(research){modelAudio.src='assets/models/research/'+research.source+'/'+research.file;$('modelInfo').textContent=research.label+'・実音 '+research.note+'・'+research.dynamics+' ／ '+research.license+' ／ '+research.credit;$('modelSource').href=research.sourceUrl;$('modelPlay').disabled=false}else if(entry){modelAudio.src='assets/models/'+key+'.wav';$('modelInfo').textContent=entry[3]+'（大学の実録音・PCM WAV）';$('modelSource').href=modelBase+entry[1];$('modelPlay').disabled=false}else{modelAudio.removeAttribute('src');if(modelObjectUrl)modelAudio.src=modelObjectUrl;$('modelInfo').textContent=modelCustomName||'音源ファイルを選択してください。';$('modelSource').href=modelBase+'MIS.html';$('modelPlay').disabled=!modelObjectUrl}$('modelStatus').textContent='再生中はマイクを停止します。'}
$('modelInstrument').addEventListener('change',selectModel);
$('instrument').addEventListener('change',()=>{const matching=[...researchModels.values()].filter(r=>r.instrument===$('instrument').value);if(matching.length){$('modelInstrument').value=matching[0].id;selectModel()}else if(modelCatalog[$('instrument').value]){$('modelInstrument').value=$('instrument').value;selectModel()}else{stopModel();$('modelInstrument').value='custom';selectModel();$('modelInfo').textContent='この楽器の内蔵例は未登録です。公式音源一覧または手持ち音源を利用してください。'}});
$('modelFile').addEventListener('change',()=>{const file=$('modelFile').files[0];if(!file)return;stopModel();if(modelObjectUrl)URL.revokeObjectURL(modelObjectUrl);modelObjectUrl=URL.createObjectURL(file);modelCustomName=file.name;$('modelInstrument').value='custom';selectModel()});
function prepareModelPlayback(){if(metroRunning||metroPending)stopMetro();if(stream||micPending)stopMic();if(droneOn||dronePending)stopDrone();setAudioSession(false);$('modelStop').disabled=false;$('modelStatus').textContent='お手本の再生中（マイク停止）'}
$('modelPlay').onclick=()=>{if(!modelAudio.getAttribute('src'))return;prepareModelPlayback();modelStarting=true;modelAudio.play().catch(()=>{modelStarting=false;$('modelStop').disabled=true;$('modelStatus').textContent='再生できません。公式音源リンク、またはMP3/WAVファイルをお試しください。'})};
$('modelStop').onclick=()=>{stopModel();$('modelStatus').textContent='停止。測定するにはマイクを開始してください。'};
modelAudio.addEventListener('play',()=>{modelStarting=false;prepareModelPlayback();startModelTracking();if(!modelPCM)loadModelAnalysis()});
modelAudio.addEventListener('pause',()=>{stopModelTracking();$('modelStop').disabled=true;if(!modelAudio.error)$('modelStatus').textContent='停止中。測定するにはマイクを開始してください。'});
modelAudio.addEventListener('ended',()=>{stopModelTracking();$('modelStop').disabled=true;$('modelStatus').textContent='再生終了。マイクを開始して吹いてみよう。'});
modelAudio.addEventListener('error',()=>{stopModelTracking();$('modelStop').disabled=true;$('modelStatus').textContent='内蔵音源を再生できません。公開状態を確認してください。手持ちの音源も再生できます。'});
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopModel()});window.addEventListener('pagehide',stopModel);
for(const b of document.querySelectorAll('nav button'))b.addEventListener('click',()=>{if(!toneVisible())stopModel()});
for(const id of ['micStart','toneMic','metroStart','previewClick','drone'])$(id).addEventListener('click',stopModel,true);
selectModel();
function drawModelComparison(){if(!toneVisible())return;const [c,w,h]=canvas('modelHarmonics'),bw=(w-16)/HARMONIC_COUNT,model=modelSpectrum?.vals,own=latestSpectrum&&modelSpectrum&&modelSpectrum.instrument===$('instrument').value&&Math.abs(12*Math.log2(latestSpectrum.hz/modelSpectrum.hz))<.5?latestSpectrum.vals:null;c.font='10px system-ui';for(let i=0;i<HARMONIC_COUNT;i++){const x=8+i*bw;for(const [v,color,offset,width] of [[model?.[i],'#76b9e8',0,own?bw*.42:bw-2],[own?.[i],'#d4af57',bw*.48,bw*.42]]){if(!Number.isFinite(v))continue;const height=Math.max(1,clamp((v+60)/60,0,1)*(h-24));c.fillStyle=color;c.fillRect(x+offset,h-18-height,Math.max(1,width),height)}if(i===0||(i+1)%5===0){c.fillStyle='#b9a98a';c.fillText(i+1,x,h-4)}}if(modelSpectrum)$('modelSpectrumStatus').textContent='お手本：実音 '+name(Math.round(midi(modelSpectrum.hz)))+'・'+modelSpectrum.hz.toFixed(1)+' Hz ／ '+modelSpectrum.vals.filter(Number.isFinite).length+' 倍音'+(own?' ／ 自分の音と比較中':' ／ 同じ楽器・実音で吹くと並べて表示')}
function analyzeModelAt(seconds){if(!modelPCM)return false;const f=extractModelFrame(modelPCM.samples,modelPCM.sr,seconds,modelPCM.instrument);if(!f){modelSpectrum=null;drawModelComparison();$('modelSpectrumStatus').textContent='この位置では安定した単音を検出できません。別の位置を選んでください。';return false}modelSpectrum={...f,instrument:modelPCM.instrument};drawModelComparison();return true}
function showModelPosition(t){const slider=$('modelPosition');if(modelPCM)slider.value=clamp(t,0,Number(slider.max));$('modelPositionText').textContent=t.toFixed(2)+' 秒'}
function updateModelAtPlayback(force=false){if(!modelPCM||modelAudio.seeking)return;const t=modelAudio.currentTime;if(!Number.isFinite(t)||(!force&&Math.abs(t-modelLastTime)<.095))return;modelLastTime=t;showModelPosition(t);analyzeModelAt(t)}
function stopModelTracking(){if(modelFrameId)cancelAnimationFrame(modelFrameId);modelFrameId=0}
function startModelTracking(){if(modelFrameId||modelAudio.paused||modelAudio.ended||document.hidden)return;modelLastTime=-Infinity;const tick=()=>{modelFrameId=0;if(modelAudio.paused||modelAudio.ended||document.hidden)return;updateModelAtPlayback();modelFrameId=requestAnimationFrame(tick)};modelFrameId=requestAnimationFrame(tick)}
function loadModelAnalysis(){
 if(modelPCM){updateModelAtPlayback(true);return Promise.resolve(true)}
 if(modelLoad)return modelLoad;
 const src=modelAudio.getAttribute('src');if(!src){$('modelSpectrumStatus').textContent='音源を選択してください。';return Promise.resolve(false)}
 const gen=++modelGeneration;modelAbort?.abort();const controller=new AbortController();modelAbort=controller;$('modelAnalyze').disabled=true;$('modelSpectrumStatus').textContent='録音の読み込み・解析中…';
 const job=(async()=>{try{const res=await fetch(src,{signal:controller.signal});if(!res.ok)throw Error('音源の取得に失敗（HTTP '+res.status+'）');const bytes=await res.arrayBuffer();if(gen!==modelGeneration)return false;const Offline=window.OfflineAudioContext||window.webkitOfflineAudioContext;if(!Offline)throw Error('音声デコード非対応');const decoded=await new Offline(1,1,44100).decodeAudioData(bytes);if(gen!==modelGeneration)return false;modelPCM={samples:decoded.getChannelData(0),sr:decoded.sampleRate,instrument:$('modelInstrument').value==='custom'?$('instrument').value:(researchModels.get($('modelInstrument').value)?.instrument||$('modelInstrument').value)};const slider=$('modelPosition');slider.max=decoded.duration.toFixed(3);slider.disabled=false;
 updateModelAtPlayback(true);if(!modelAudio.paused&&!modelAudio.ended)startModelTracking();return true;
 }catch(e){if(gen===modelGeneration)$('modelSpectrumStatus').textContent='お手本の解析に失敗：'+(e.message||e.name)+'。';return false}finally{if(gen===modelGeneration){$('modelAnalyze').disabled=false;modelLoad=null}}})();modelLoad=job;return job;
}
$('modelAnalyze').onclick=loadModelAnalysis;
$('modelPosition').oninput=()=>{if(!modelPCM)return;const t=+$('modelPosition').value;$('modelPositionText').textContent=t.toFixed(2)+' 秒'};
$('modelPosition').onchange=()=>{if(!modelPCM)return;const t=+$('modelPosition').value;try{modelAudio.currentTime=t}catch{}modelLastTime=t;showModelPosition(t);analyzeModelAt(t)};
$('modelCapturePosition').onclick=()=>{if(!modelPCM){loadModelAnalysis();return}updateModelAtPlayback(true)};
modelAudio.addEventListener('seeked',()=>{if(modelPCM)updateModelAtPlayback(true)});


async function loadResearchModels(){
 const sources=[['tinysol','IRCAM / TinySOL（補正なしの録音）'],['goodsounds','Good-sounds（プロ奏者・非営利）']];
 let loaded=0;
 for(const [source,label] of sources){try{const res=await fetch('assets/models/research/'+source+'/manifest.json',{cache:'no-cache'});if(!res.ok)continue;const rows=await res.json(),group=document.createElement('optgroup');group.label=label;
 for(const row of rows){if(row.source!==source||!/^[-a-z0-9]+\.wav$/.test(row.file)||!/^[-a-z0-9]+$/.test(row.id)||researchModels.has(row.id))continue;researchModels.set(row.id,row);const option=document.createElement('option');option.value=row.id;option.textContent=row.label+' '+row.note+' '+row.dynamics;group.append(option);loaded++}
 if(group.children.length)$('modelInstrument').append(group);
 }catch(e){console.warn('Research sample library unavailable',source,e)}}
 $('researchModelStatus').textContent=loaded?('研究用実録音 '+loaded+' 件を追加。楽器・実音・強弱を選べます。Good-soundsは非営利の教育利用に限ります。'):'研究音源はまだ利用できません。アイオワ大学の録音は引き続き利用できます。';
}
loadResearchModels();
initAudioRoutes();
const fftMode=new URLSearchParams(location.search).get('fft');
if(fftMode==='legacy'||fftMode==='reflect')pitchSpectrum.reflectMode=fftMode;
else setTimeout(()=>calibratePitchReflect(()=>!document.hidden&&!stream&&!micPending&&!metroRunning&&!metroPending&&!droneOn&&!dronePending&&modelAudio.paused).catch(()=>{}),1000);
