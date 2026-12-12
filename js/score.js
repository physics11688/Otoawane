'use strict';
(()=>{

const KEYS=['C','Db','D','Eb','E','F','F#','G','Ab','A','Bb','B'], MINOR_KEYS=['C','C#','D','Eb','E','F','F#','G','G#','A','Bb','B'];
const LETTERS='CDEFGAB', NAT=[0,2,4,5,7,9,11], mod=(x,n)=>((x%n)+n)%n;
const SCALES={
 major:['メジャー（長音階）',[0,2,4,5,7,9,11],[0,1,2,3,4,5,6]],
 chromatic:['クロマチック（半音階）',Array.from({length:12},(_,i)=>i),null],
 melodicChromatic:['旋律的半音階（長調）',Array.from({length:12},(_,i)=>i),[0,0,1,1,2,3,3,4,4,5,6,6],[0,1,1,2,2,3,3,4,5,5,6,6]],
 naturalMinor:['自然的短音階',[0,2,3,5,7,8,10],[0,1,2,3,4,5,6]],
 harmonicMinor:['和声的短音階',[0,2,3,5,7,8,11],[0,1,2,3,4,5,6]],
 melodicMinor:['旋律的短音階',[0,2,3,5,7,9,11],[0,1,2,3,4,5,6],[0,1,2,3,4,5,6],[0,2,3,5,7,8,10]],
 majorPent:['メジャー・ペンタトニック（ヨナ抜き長音階）',[0,2,4,7,9],[0,1,2,4,5]],
 minorPent:['マイナー・ペンタトニック',[0,3,5,7,10],[0,2,3,4,6]],
 blues:['マイナー・ブルース（6音）',[0,3,5,6,7,10],[0,2,3,4,4,6]],
 majorBlues:['メジャー・ブルース（6音）',[0,2,3,4,7,9],[0,1,2,2,4,5]],
 blueAltered:['ブルーノート：長音階の♭3・♭5・♭7（7音）',[0,2,3,5,6,9,10],[0,1,2,3,4,5,6]],
 blueAdded:['ブルーノート：長音階＋♭3・♭5・♭7（10音）',[0,2,3,4,5,6,7,9,10,11],[0,1,2,2,3,4,4,5,6,6]],
 miyako:['都節音階',[0,1,5,7,8],[0,1,3,4,5]],
 ritsu:['律音階',[0,2,5,7,9],[0,1,3,4,5]],
 minyo:['民謡音階',[0,3,5,7,10],[0,2,3,4,6]],
 ryukyu:['琉球音階',[0,4,5,7,11],[0,2,3,4,6]],
 whole:['全音音階',[0,2,4,6,8,10],[0,1,2,3,4,5]],
 diminished:['ディミニッシュ（全・半）',[0,2,3,5,6,8,9,11],[0,1,2,3,4,5,5,6]],
 dominantDim:['コンディミ（半・全）',[0,1,3,4,6,7,9,10],[0,1,2,2,3,4,5,6]],
 dorian:['ドリアン',[0,2,3,5,7,9,10],[0,1,2,3,4,5,6]],
 phrygian:['フリジアン',[0,1,3,5,7,8,10],[0,1,2,3,4,5,6]],
 lydian:['リディアン',[0,2,4,6,7,9,11],[0,1,2,3,4,5,6]],
 mixolydian:['ミクソリディアン',[0,2,4,5,7,9,10],[0,1,2,3,4,5,6]],
 locrian:['ロクリアン',[0,1,3,5,6,8,10],[0,1,2,3,4,5,6]]
};
const MINORS=new Set(['naturalMinor','harmonicMinor','melodicMinor','blues','minorPent']);
const OFFSETS={C:0,Bb:2,Eb:9,F:7};
const accText=a=>a===-2?'𝄫':a===-1?'♭':a===0?'♮':a===1?'♯':'𝄪';
const label=n=>n.replace('#','♯').replace('b','♭');
const SOLFEGE=['ド','レ','ミ','ファ','ソ','ラ','シ'];
const writtenKeyLabel=k=>SOLFEGE[LETTERS.indexOf(k[0])]+label(k.slice(1));
const writtenScoreName=n=>SOLFEGE[n.letter]+(n.acc?accText(n.acc):'')+n.oct;
function parseKey(s){const l=LETTERS.indexOf(s[0]);return {letter:l,pc:mod(NAT[l]+(s[1]==='#'?1:s[1]==='b'?-1:0),12)}}
function spelled(midi,diatonic){const l=mod(diatonic,7),oct=Math.floor(diatonic/7),acc=midi-(12*(oct+1)+NAT[l]);if(Math.abs(acc)>2)throw Error('Unsupported accidental '+midi+'/'+diatonic);return {midi,d:diatonic,acc,letter:l,oct,name:LETTERS[l]+(acc?accText(acc):'')+oct}}
function rootFor(concert,trans,oct,kind){const pc=mod(concert+OFFSETS[trans],12),key=(MINORS.has(kind)?MINOR_KEYS:KEYS)[pc],p=parseKey(key);return {midi:12*(oct+1)+pc,d:oct*7+p.letter,key}}
function pitchName(midi,flat){const names=flat?['C','Db','D','Eb','E','F','Gb','G','Ab','A','Bb','B']:['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];const n=names[mod(midi,12)];return spelled(midi,(Math.floor(midi/12)-1)*7+LETTERS.indexOf(n[0]))}
function signature(root,kind){const out=Array(7).fill(0);if(!['major','melodicChromatic','majorBlues','majorPent','blueAltered','blueAdded',...MINORS].includes(kind))return out;const intervals=MINORS.has(kind)?SCALES.naturalMinor[1]:SCALES.major[1];for(let j=0;j<7;j++){const n=spelled(root.midi+intervals[j],root.d+j);out[n.letter]=n.acc}return out}
function makeScale(concert,trans,oct,kind,direction='both'){
 const root=rootFor(concert,trans,oct,kind),s=SCALES[kind];
 function ascending(down){const intervals=down&&s[4]?s[4]:s[1],degrees=down&&s[3]?s[3]:s[2],notes=[];
 for(let o=0;o<2;o++)for(let j=0;j<intervals.length;j++){const m=root.midi+o*12+intervals[j];notes.push(j===0?spelled(m,root.d+7*o):degrees?spelled(m,root.d+7*o+degrees[j]):pitchName(m,down))}
 notes.push(spelled(root.midi+24,root.d+14));return notes}
 const up=ascending(false),down=ascending(true).reverse(),notes=direction==='up'?up:direction==='down'?down:up.concat(down.slice(1));
 return {root,notes,sig:signature(root,kind)};
}
function scaleMeasures(notes){const events=notes.map((n,i)=>({...n,units:i===notes.length-1?2:1}));let measures=[],bar=[],u=0;for(const n of events){if(u+n.units>8){while(u<8){bar.push({rest:true,units:1});u++}measures.push(bar);bar=[];u=0}bar.push(n);u+=n.units;if(u===8){measures.push(bar);bar=[];u=0}}if(bar.length){while(u<8){const len=u%2===0&&8-u>=2?2:1;bar.push({rest:true,units:len});u+=len}measures.push(bar)}return measures}
// Four-bar phrases with a recurring rhythmic/ melodic motif, a contrasting answer,
// and a cadence. All pitches come from the selected scale; randomness varies the motif,
// not the basic phrase structure.
function isTonic(n,root){return !n.rest&&mod(n.midi-root.midi,12)===0}

// Original style sketches and public-domain thematic arrangements.
// Pitch offsets are semitones from the selected tonic, not fixed MIDI notes.
// Source excerpts and scale exercises only. No generated melodies.
function scoreTicks(units){return Math.round(units*6)}
function scoreTimeline(measures){
 const frames=[],attacks=[];let position=0;
 for(const n of measures.flat()){const start=position;position+=n.units;const end=position;frames.push({start,end});if(n.rest)continue;const last=attacks.at(-1);if(n.tieIn&&last&&last.midi===n.midi&&Math.abs(last.end-start)<1e-6)last.end=end;else attacks.push({midi:n.midi,start,end});}
 return {frames,attacks,duration:position};
}
// Filter windows, not individual notes. Keep breath rests and original timing.
function practiceWindow(rows,meter){
 const barTicks=48*meter[0]/meter[1],beatTicks=meter[1]===8&&meter[0]%3===0?18:48/meter[1];
 const maxRest=Math.min(barTicks/2,24);
 let total=0,sounded=0,gap=0,leading=0,hasSound=false;
 for(const row of rows){
  if(!Array.isArray(row)||!row.length||row.some(e=>!Array.isArray(e)||!Number.isFinite(e[2])||e[2]<=0||e[0]!==null&&!Number.isFinite(e[0]))||row.every(e=>e[0]===null)||row.reduce((sum,e)=>sum+e[2],0)!==barTicks)return false;
  for(const [p,d,t,f] of row){
   total+=t;
   if(p===null){gap+=t;if(!hasSound)leading+=t;if(gap>maxRest||leading>beatTicks)return false;}
   else{hasSound=true;sounded+=t;gap=0;}
  }
 }
 return hasSound&&sounded>=.6*total;
}
let excerptLibrary=null,excerptLoading=null,selectedExcerpt=null,lastExcerptFilter='',seenExcerpts=new Set();
const GROUP_NAMES={song:'歌曲・ロマン派',classical:'クラシック・弦楽四重奏',early:'初期ポピュラー・ラグタイム'};
function transposeExcerpt(entry,from,bars,concert,trans,oct,octaves){
 const rows=entry.bars.slice(from,from+bars),flat=rows.flat(),pitches=flat.filter(n=>n[0]!==null);
 if(rows.length!==bars||!pitches.length||!practiceWindow(rows,entry.meter))return null;
 const kind=entry.mode==='minor'?'naturalMinor':'major',root=rootFor(concert,trans,oct,kind),sig=signature(root,kind);
 const letter=mod(4*entry.key+(entry.mode==='minor'?5:0),7),sourceAcc=mod(entry.tonic-NAT[letter]+6,12)-6,sourceMidi=NAT[letter]+sourceAcc;
 const semitoneBase=root.midi-sourceMidi,degreeBase=root.d-(-7+letter);
 const min=Math.min(...pitches.map(n=>n[0])),max=Math.max(...pitches.map(n=>n[0]));
 const shifts=[];for(let k=-10;k<=3;k++){const delta=semitoneBase+12*k,diatonic=degreeBase+7*k;if(min+delta>=root.midi&&max+delta<=root.midi+12*octaves)shifts.push({delta,diatonic})}
 if(!shifts.length)return null;
 const shift=shifts.sort((a,b)=>Math.abs((min+max)/2+a.delta-root.midi-6*octaves)-Math.abs((min+max)/2+b.delta-root.midi-6*octaves))[0];
 let pos=0,measures;
 try{measures=rows.map(row=>row.map(([m,d,ticks,flags])=>{const index=pos++,units=ticks/6;if(m===null)return {rest:true,units};return {...spelled(m+shift.delta,d+shift.diatonic),units,tieIn:!!(flags&1)&&index>0,tieOut:!!(flags&2)&&index<flat.length-1}}))}catch{return null}
 const all=measures.flat();for(let i=0;i<all.length;i++){const n=all[i];if(n.tieIn&&(!all[i-1]?.tieOut||all[i-1].midi!==n.midi))return null;if(n.tieOut&&(!all[i+1]?.tieIn||all[i+1].midi!==n.midi))return null}
 return {root,sig,kind,measures,meter:entry.meter,feel:'original',credit:entry.composer+' ／ '+entry.title+' ／ 原譜の通し小節 '+(entry.start+from)+'–'+(entry.start+from+bars-1)+' ／ '+(entry.modeKnown?'原調の長短を保持':'調号基準で移調（長短未指定）'),entry,from};
}
// Final gate checks the exact notes used for display and playback, not only the source rows.
function validDisplayedExcerpt(result){
 return !!result?.entry&&Array.isArray(result.measures)&&result.measures.length>0&&practiceWindow(result.measures.map(row=>row.map(n=>[n.rest?null:n.midi,n.d,scoreTicks(n.units),0])),result.meter);
}
function respellShifted(n,m,d,sig){
 try{return spelled(m,d)}catch{
  const candidates=[];for(let k=-2;k<=2;k++)try{candidates.push(spelled(m,d+k))}catch{}
  candidates.sort((a,b)=>Math.abs(a.acc)*2+Math.abs(a.d-d)+.2*Math.abs(a.acc-sig[a.letter])-(Math.abs(b.acc)*2+Math.abs(b.d-d)+.2*Math.abs(b.acc-sig[b.letter])));
  if(!candidates.length)throw Error('移調後の音名を表記できません。');return candidates[0];
 }
}
// Retune the currently displayed passage exactly, without selecting another source window.
// Key change affects concert pitch; instrument change affects notation only.
function retuneExcerpt(old,v,explicitDelta=null){
 const keyDelta=explicitDelta===null?mod(v.concert-old.concert+6,12)-6:explicitDelta;
 const writtenDelta=old.clef!==v.clef?rootFor(v.concert,v.trans,v.oct,old.kind).midi-old.root.midi:keyDelta+OFFSETS[v.trans]-OFFSETS[old.trans]+12*(v.oct-old.oct);
 const midi=old.root.midi+writtenDelta,root=rootFor(v.concert,v.trans,Math.floor(midi/12)-1,old.kind),sig=signature(root,old.kind);
 if(root.midi!==midi)throw Error('移調の基準音が一致しません。');
 const dia=root.d-old.root.d;
 const measures=old.measures.map(bar=>bar.map(n=>{
  if(n.rest)return {...n};
  const m=n.midi+writtenDelta;if(m<12||m>119)throw Error('これ以上は音域を変更できません。');
  return {...n,...respellShifted(n,m,n.d+dia,sig)};
 }));
 return {...old,...v,kind:old.kind,root,sig,measures};
}
const seenWorks=new Set();
function selectRealExcerpt(data,group,meter,bars,concert,trans,oct,octaves,pattern,rng=Math.random,previous=null,workFilter='all'){
 const byWork=new Map();
 for(const entry of data.entries){
  if(group!=='all'&&entry.group!==group||meter!=='all'&&entry.meter.join('/')!==meter||workFilter!=='all'&&entry.source!==workFilter)continue;
  for(let from=0;from<=entry.bars.length-bars;from++){
   const rows=entry.bars.slice(from,from+bars);if(!practiceWindow(rows,entry.meter))continue;
   const flat=rows.flat(),notes=flat.filter(n=>n[0]!==null);
   if(notes.length<4||Math.max(...notes.map(n=>n[0]))-Math.min(...notes.map(n=>n[0]))>12*octaves||(flat[0][3]&1)||(flat.at(-1)[3]&2))continue;
   const attacks=notes.filter(n=>!(n[3]&1)),steps=attacks.slice(1).map((n,i)=>Math.abs(n[0]-attacks[i][0]));
   if(pattern==='step'&&steps.some(x=>x>2)||pattern==='leap'&&!steps.some(x=>x>=5))continue;
   const id=entry.source+'|'+(entry.start+from)+'|'+bars,option={id,entry,from,quality:(flat.at(-1)[0]===null?2:flat.at(-1)[2]>=12?1:0)+(from===0?1:0)};
   if(previous===id){const value=transposeExcerpt(entry,from,bars,concert,trans,oct,octaves);if(value&&validDisplayedExcerpt(value))return {...value,id}}
   if(!byWork.has(entry.source))byWork.set(entry.source,new Map());
   byWork.get(entry.source).set(id,option);
  }
 }
 // Uniform selection by source work, not by number of overlapping windows.
 // Try different works first. Only transpose the candidate actually selected.
 for(let pass=0;pass<2;pass++){
  const works=[...byWork.keys()].filter(k=>pass===1||!seenWorks.has(k));
  if(pass===1)seenWorks.clear();
  while(works.length){
   const wi=Math.min(works.length-1,Math.floor(rng()*works.length)),work=works.splice(wi,1)[0];
   let pool=[...byWork.get(work).values()].filter(x=>!seenExcerpts.has(x.id));
   if(!pool.length)pool=[...byWork.get(work).values()];
   while(pool.length){
    const weights=pool.map(x=>1+x.quality*.6);let at=rng()*weights.reduce((a,b)=>a+b,0),i=0;
    for(;i<pool.length-1;i++){at-=weights[i];if(at<=0)break}
    const chosen=pool.splice(i,1)[0],value=transposeExcerpt(chosen.entry,chosen.from,bars,concert,trans,oct,octaves);
    if(!value||!validDisplayedExcerpt(value))continue;
    seenWorks.add(work);seenExcerpts.add(chosen.id);return {...value,id:chosen.id};
   }
  }
 }
 throw Error('長い休みのない原曲フレーズが見つかりません。小節数・音域・曲名などの条件を変えてください。');
}
function updateWorkChoices(){
 if(!excerptLibrary)return;
 const group=$s('scoreCorpusGroup').value||'all',meter=$s('scoreCorpusMeter').value||'all',old=$s('scoreCorpusWork').value||'all',works=new Map();
 for(const e of excerptLibrary.entries)if((group==='all'||e.group===group)&&(meter==='all'||e.meter.join('/')===meter))works.set(e.source,e);
 $s('scoreCorpusWork').innerHTML='<option value="all">おまかせ</option>'+[...works.values()].sort((a,b)=>(a.composer+a.title).localeCompare(b.composer+b.title)).map(e=>'<option value="'+esc(e.source)+'">'+esc(e.composer+'：'+e.title)+'</option>').join('');
 if(old==='all'||works.has(old))$s('scoreCorpusWork').value=old;
}
async function loadExcerptLibrary(){
 if(excerptLibrary)return excerptLibrary;
 if(!excerptLoading)excerptLoading=Promise.all(['seed.json','library.json'].map(async name=>{const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),name==='seed.json'?5000:10000);try{const r=await fetch('assets/score-library/'+name,{cache:'no-cache',signal:controller.signal});return r.ok?await r.json():null}catch{return null}finally{clearTimeout(timer)}})).then(models=>{
  const entries=new Map();
  // The full library supersedes bundled entries of the same source; seed is fallback only.
  const expanded=models[1]?.schema===2&&Array.isArray(models[1]?.entries)?new Set(models[1].entries.map(e=>e.source)):new Set();
  for(const [i,model] of models.entries())if(model?.schema===2&&Array.isArray(model.entries))for(const e of model.entries){if(e.id&&e.title&&e.source&&e.bars?.length>=4&&Array.isArray(e.meter)&&(i!==0||!expanded.has(e.source)))entries.set(e.source+'|'+e.start,e)}
  if(!entries.size)throw Error('実曲データを取得できません。');
  excerptLibrary={entries:[...entries.values()]};
  const groups=[...new Set(excerptLibrary.entries.map(e=>e.group))];
  $s('scoreCorpusGroup').innerHTML='<option value="all">すべてのジャンル</option>'+groups.map(k=>'<option value="'+esc(k)+'">'+esc(GROUP_NAMES[k]||k)+'</option>').join('');
  updateWorkChoices();const works=new Set(excerptLibrary.entries.map(e=>e.source)).size,bars=excerptLibrary.entries.reduce((n,e)=>n+e.bars.length,0);
  $s('scoreCorpusStatus').textContent='収録済み：'+works+'曲・'+bars+'小節（原曲データ）';return excerptLibrary;
 }).catch(e=>{excerptLoading=null;$s('scoreCorpusStatus').textContent=e.message;throw e});
 return excerptLoading;
}
function planAccidentals(measure,sig){const state=new Map();return measure.map(n=>{if(n.rest)return n;if(n.tieIn)return {...n,mark:''};const before=state.has(n.d)?state.get(n.d):sig[n.letter];state.set(n.d,n.acc);return {...n,mark:before===n.acc?'':accText(n.acc)}})}


const $s=id=>document.getElementById(id);
let current=null,nodes=[],playGeneration=0,playRaf=0,playing=false,resizeTimer=0,rebuildVersion=0,scaleKind='major';
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const el=(name,attrs)=>'<'+name+' '+Object.entries(attrs).map(([k,v])=>k+'="'+esc(v)+'"').join(' ')+'/>';
const line=(x1,y1,x2,y2,width=1)=>el('line',{x1,y1,x2,y2,stroke:'currentColor','stroke-width':width});
function textAt(x,y,value,size=18,extra=''){return '<text x="'+x+'" y="'+y+'" font-size="'+size+'" fill="currentColor" '+extra+'>'+esc(value)+'</text>'}
function settings(){return {concert:+$s('scoreKey').value,trans:$s('scoreTrans').value,oct:+$s('scoreOct').value,kind:$s('scoreScale').value,clef:$s('scoreClef').value}}
function selectScoreMode(mode){
 if(mode!=='scale'&&mode!=='corpus')return;
 $s('scoreMode').value=mode;rebuild();
}
function clearScoreView(caption){
 current=null;$s('scorePaper').innerHTML='';$s('scorePaper').classList.remove('score-dense');
 $s('scoreCaption').textContent=caption;$s('scoreNotes').textContent='';$s('scoreFormula').textContent='';
 $s('scoreSourceLink').hidden=true;$s('scoreSourceLink').removeAttribute('href');
 $s('scorePitchControls').hidden=true;$s('scorePlay').disabled=true;$s('scorePrint').disabled=true;
}
function rebuild(explicitDelta=null){
 if(typeof explicitDelta!=='number')explicitDelta=null;
 stopScore();const version=++rebuildVersion,corpus=$s('scoreMode').value==='corpus',practice=corpus;
 for(const [id,on] of [['scoreModeScale',!corpus],['scoreModeCorpus',corpus]]){$s(id).classList.toggle('active',on);$s(id).setAttribute('aria-pressed',String(on))}
 $s('scoreScaleWrap').hidden=corpus;$s('scoreScale').disabled=corpus;$s('scoreExerciseControls').hidden=!corpus;$s('scoreCorpusControls').hidden=!corpus;$s('scoreDirectionWrap').hidden=corpus;
 if(!corpus)$s('scoreScale').value=scaleKind;
 $s('scoreCorpusHelp').hidden=!corpus;$s('scoreScaleHelp').hidden=corpus;
 
 const v=settings();$s('scoreStatus').textContent='';
 $s('scoreGenerate').textContent='別の原曲フレーズを選ぶ';$s('scoreSourceLink').hidden=true;$s('scorePitchControls').hidden=true;
 if(corpus&&!excerptLibrary){
  clearScoreView('実曲フレーズ集');
  $s('scoreCorpusStatus').textContent='原曲データを確認中…';
  loadExcerptLibrary().then(()=>{if(version===rebuildVersion&&$s('scoreMode').value==='corpus')rebuild()}).catch(()=>{if(version===rebuildVersion&&$s('scoreMode').value==='corpus')$s('scoreStatus').textContent='原曲データが取得できません。生成曲で代替はしません。'});return;
 }
 let result;
 try{
 if(corpus){
  const group=$s('scoreCorpusGroup').value,meter=$s('scoreCorpusMeter').value||'all',work=$s('scoreCorpusWork').value||'all',bars=+$s('scoreBars').value,range=+$s('scoreRange').value,pattern=$s('scorePattern').value,filter=[group,meter,work,bars,range,pattern].join('|');
  if(filter!==lastExcerptFilter){selectedExcerpt=null;lastExcerptFilter=filter;}
  if(current?.practice&&selectedExcerpt&&current.id===selectedExcerpt&&validDisplayedExcerpt(current)){
   result=retuneExcerpt(current,v,explicitDelta);
  }else result=selectRealExcerpt(excerptLibrary,group,meter,bars,v.concert,v.trans,v.oct,range,pattern,Math.random,selectedExcerpt,work);
  if(!validDisplayedExcerpt(result))throw Error('練習に適さない休止区間があるため表示を中止しました。別のフレーズを選んでください。');
  selectedExcerpt=result.id;v.kind=result.kind;
  const link=$s('scoreSourceLink');link.href=result.entry.source;link.textContent='原曲・出典を開く（'+result.entry.license+'）';link.hidden=false;
 }else result=makeScale(v.concert,v.trans,v.oct,v.kind,$s('scoreDirection').value);
 }catch(e){clearScoreView(corpus?'実曲フレーズ集':'スケール集');$s('scoreStatus').textContent=e.message;return}
 current={...v,...result,measures:practice?result.measures:scaleMeasures(result.notes),practice};$s('scoreCaption').textContent=(corpus&&!result.entry.modeKnown?'調号基準（長短未指定）':SCALES[v.kind][0])+' ／ 実音 '+label(KEYS[v.concert])+' → 記譜 '+writtenKeyLabel(result.root.key)+' ／ '+(corpus?'原曲抜粋 '+result.meter.join('/'):'2オクターブ')+' ／ '+(v.clef==='treble'?'ト音':'ヘ音')+'記号';
 const scaleDegrees={blues:'1 – ♭3 – 4 – ♭5 – 5 – ♭7',majorBlues:'1 – 2 – ♭3 – 3 – 5 – 6',blueAltered:'1 – 2 – ♭3 – 4 – ♭5 – 6 – ♭7',blueAdded:'1 – 2 – ♭3 – 3 – 4 – ♭5 – 5 – 6 – ♭7 – 7'};const degreeText=corpus?null:scaleDegrees[v.kind];
 $s('scoreFormula').textContent=degreeText?'構成音：'+degreeText+'（12平均律での練習用表記）':'';
 $s('scoreNotes').textContent=practice?result.credit:result.notes.map(writtenScoreName).join(' – ');
 $s('scorePlay').disabled=false;$s('scorePrint').disabled=false;updatePitchControls();renderScore();
}
function updatePitchControls(){
 const controls=$s('scorePitchControls');controls.hidden=!current?.practice;
 if(!current?.practice)return;
 const pitches=current.measures.flat().filter(n=>!n.rest).sort((a,b)=>a.midi-b.midi);
 $s('scorePitchSummary').textContent='記譜音域：'+writtenScoreName(pitches[0])+' – '+writtenScoreName(pitches.at(-1));
 $s('scoreOctDown').disabled=+$s('scoreOct').value<=1||pitches[0].midi-12<12;
 $s('scoreOctUp').disabled=+$s('scoreOct').value>=5||pitches.at(-1).midi+12>119;
 $s('scoreSemiDown').disabled=pitches[0].midi<=12;
 $s('scoreSemiUp').disabled=pitches.at(-1).midi>=119;
}
function changePitch(semitones,octaves){
 if(!current?.practice)return;
 const key=$s('scoreKey'),oct=$s('scoreOct'),oldKey=key.value,oldOct=oct.value;
 if(octaves){const next=+oct.value+octaves;if(next<1||next>5)return;oct.value=String(next);}
 if(semitones)key.value=String(mod(+key.value+semitones,12));
 rebuild(semitones);
 if(!current){key.value=oldKey;oct.value=oldOct;rebuild();}
}
function renderScore(){
 if(!current)return;const host=$s('scorePaper');if(current.practice&&!validDisplayedExcerpt(current)){host.innerHTML='';$s('scoreStatus').textContent='長い休止区間を検出したため、表示を中止しました。';current=null;updatePitchControls();return;}if(!host.clientWidth)return;const {clef,sig,measures}=current,meter=current.meter||[4,4],barUnits=8*meter[0]/meter[1],bottom=clef==='treble'?4*7+2:2*7+4,dense=measures.some(b=>b.length>10),per=host.clientWidth>=530&&!dense?2:1,W=per===2?760:dense?600:400,step=5.3;host.classList.toggle('score-dense',dense);
 let serial=0,markup='';
 const sharpOrder=[3,0,4,1,5,2,6],flatOrder=[6,2,5,1,4,0,3],sharpPositions=clef==='treble'?[8,5,9,6,3,7,4]:[6,3,7,4,1,5,2],flatPositions=clef==='treble'?[4,7,3,6,2,5,1]:[2,5,1,4,0,3,6];
 const signatureItems=(sig.some(x=>x>0)?sharpOrder:flatOrder).map((l,i)=>({a:sig[l],pos:(sig[l]>0?sharpPositions:flatPositions)[i]})).filter(x=>x.a);
 for(let r=0;r<measures.length;r+=per){const bars=measures.slice(r,r+per).map(m=>planAccidentals(m,sig)),d=bars.flat().filter(n=>!n.rest).map(n=>n.d-bottom),hi=Math.max(8,...d),lo=Math.min(0,...d),Y=40+(hi+5)*step,H=Y-lo*step+42,y=p=>Y-p*step;
 let m='';for(let p=0;p<=8;p+=2)m+=line(8,y(p),W-8,y(p),.8);
 m+=clefMarkup(clef,12,y(clef==='treble'?2:6),step).replaceAll('#ecd79e','currentColor');
 let sx=53;for(const item of signatureItems){m+=textAt(sx,y(item.pos)+5,accText(item.a),18,'text-anchor="middle"');sx+=12}
 if(r===0){m+=textAt(sx+5,y(6)+5,String(meter[0]),15,'font-weight="bold" text-anchor="middle"');m+=textAt(sx+5,y(2)+5,String(meter[1]),15,'font-weight="bold" text-anchor="middle"');sx+=18}
 const barWidth=(W-sx-14)/bars.length,systemEvents=[];
 bars.forEach((bar,j)=>{let u=0;const left=sx+j*barWidth,slot=(barWidth-18)/barUnits;
 const events=bar.map(n=>{const x=left+12+(u+n.units/2)*slot,o={...n,x,p:n.rest?4:n.d-bottom,start:u,index:serial++};u+=n.units;return o});
 systemEvents.push(...events);
 const beamPairs=new Map(),isShort=n=>n.units<2-1e-6,levels=n=>n.units<=.5+1e-6?2:1;
 const tick=n=>scoreTicks(n.start),duration=n=>scoreTicks(n.units),beatTicks=meter[1]===8&&meter[0]%3===0?18:48/meter[1],beat=n=>Math.floor(tick(n)/beatTicks);
 for(let i=0;i<events.length;){
  const n=events[i];if(n.rest||!isShort(n)||tick(n)+duration(n)>(beat(n)+1)*beatTicks){i++;continue}
  let j=i+1;while(j<events.length&&!events[j].rest&&isShort(events[j])&&beat(events[j])===beat(n)&&tick(events[j])+duration(events[j])<=(beat(n)+1)*beatTicks)j++;
  if(j-i>=2){const group=events.slice(i,j),up=group.reduce((sum,q)=>sum+q.p,0)/group.length<4,by=up?Math.min(...group.map(q=>y(q.p)))-step*6.2:Math.max(...group.map(q=>y(q.p)))+step*6.2;
   for(let k=i;k<j;k++)beamPairs.set(k,{up,by,other:k===i?events[j-1]:null,second:levels(events[k])===2?(k+1<j&&levels(events[k+1])===2?events[k+1]:k>i&&levels(events[k-1])===2?null:'hook'):null,hookLeft:k===j-1});
  }i=j;
 }
 // Mark each complete beat of three eighth-note triplets, even when a rest occurs.
 for(let i=0;i+2<events.length;i++){const group=events.slice(i,i+3);if(tick(group[0])%12===0&&group.every(n=>duration(n)===4)&&tick(group[2])===tick(group[0])+8){
  const yy=Math.min(y(8),...group.map(n=>y(n.p)-step*6.5))-10;
  const x1=group[0].x-5,x2=group[2].x+5,mid=(x1+x2)/2;m+=line(x1,yy,x1,yy+4,.9)+line(x1,yy,mid-6,yy,.9)+line(mid+6,yy,x2,yy,.9)+line(x2,yy,x2,yy+4,.9)+textAt(mid,yy+3,'3',11,'text-anchor="middle"');i+=2;
 }}
 events.forEach((n,i)=>{const yy=y(n.p),x=n.x,beam=beamPairs.get(i);m+='<g data-score-event="'+n.index+'"'+(isTonic(n,current.root)?' class="score-tonic" aria-label="主音"':'')+'>';
 if(n.rest){
  if(n.units>=4){m+=el('rect',{x:x-6,y:n.units===8?y(6):y(4)-4,width:12,height:4,fill:'currentColor'})}
  else if(n.units>=2){m+='<path d="M'+x+' '+(yy-13)+' l4 6 -7 7 5 5 q-8 -2 -2 8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'}
  else{m+='<path d="M'+(x-3)+' '+(yy-5)+' q7 4 8 -3 l-5 15" fill="none" stroke="currentColor" stroke-width="1.7"/><circle cx="'+(x-2)+'" cy="'+(yy-5)+'" r="2" fill="currentColor"/>';if(n.units<=.5+1e-6)m+=el('circle',{cx:x-1,cy:yy+1,r:2,fill:'currentColor'})}
  if(n.units===6||n.units===3||n.units===1.5)m+=el('circle',{cx:x+10,cy:yy-2,r:1.5,fill:'currentColor'});
 }
 else{for(let p=-2;p>=n.p;p-=2)m+=line(x-9,y(p),x+9,y(p),1);for(let p=10;p<=n.p;p+=2)m+=line(x-9,y(p),x+9,y(p),1);
 if(n.mark)m+=textAt(x-8,yy+5,n.mark,16,'text-anchor="end"');
 m+=el('ellipse',{cx:x,cy:yy,rx:6.2,ry:4.1,transform:'rotate(-20 '+x+' '+yy+')',fill:n.units>=4?'none':'currentColor',stroke:'currentColor','stroke-width':n.units>=4?1.5:.4,class:'score-notehead'});
 const up=beam?beam.up:n.p<4,stemX=x+(up?5.5:-5.5),end=beam?beam.by:yy+(up?-1:1)*step*6.4;if(n.units!==8)m+=line(stemX,yy,stemX,end,1.4);
 if(beam?.other){const otherX=beam.other.x+(up?5.5:-5.5);m+=line(stemX,end,otherX,end,4)}
 if(beam?.second){const yy2=end+(up?1:-1)*6,otherX=beam.second==='hook'?stemX+(beam.hookLeft?-8:8):beam.second.x+(up?5.5:-5.5);m+=line(stemX,yy2,otherX,yy2,3.3)}
 if(isShort(n)&&!beam){const sign=up?1:-1;for(let k=0;k<levels(n);k++)m+='<path d="M'+stemX+' '+(end+sign*k*6)+' q10 '+(sign*5)+' 8 '+(sign*15)+' q-1 '+(sign*3)+' -3 '+(sign*5)+'" stroke="currentColor" stroke-width="2.2" fill="none"/>'}
 if(n.units===6||n.units===3||n.units===1.5)m+=el('circle',{cx:x+10,cy:yy+(n.p%2===0?-step:0),r:1.5,fill:'currentColor'});
 }m+='</g>'});
 const bx=left+barWidth;const last=r+j===measures.length-1;m+=line(bx,y(0),bx,y(8),last?2.8:1);if(last)m+=line(bx-4,y(0),bx-4,y(8),1);
 });
 const arc=(x1,x2,yy,side)=>{if(x2-x1<3)return '';const depth=side*Math.min(12,Math.max(6,(x2-x1)*.18));return '<path class="score-tie" d="M'+x1+' '+yy+' Q'+((x1+x2)/2)+' '+(yy+depth)+' '+x2+' '+yy+'" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>'};
 systemEvents.forEach((n,i)=>{if(n.rest)return;const q=systemEvents[i+1],side=n.p<4?1:-1,yy=y(n.p)+side*6;if(n.tieOut){if(q&&q.tieIn&&q.midi===n.midi)m+=arc(n.x+5,q.x-5,yy,side);else if(!q)m+=arc(n.x+5,W-9,yy,side)}if(n.tieIn&&i===0)m+=arc(sx+1,n.x-5,yy,side)});
 markup+='<svg class="score-system" role="img" aria-label="第'+(r+1)+'小節から" viewBox="0 0 '+W+' '+H+'" xmlns="http://www.w3.org/2000/svg">'+m+'</svg>';
 }host.innerHTML=markup;
}
function stopScore(){globalThis.practiceStopScale?.();playGeneration++;playing=false;if(playRaf)cancelAnimationFrame(playRaf);playRaf=0;for(const n of nodes){try{n.stop()}catch{}try{n.disconnect()}catch{}}nodes=[];$s('scorePlay').textContent='見本を再生';$s('scorePlay').setAttribute('aria-pressed','false');$s('scoreAudioInfo').textContent='';document.querySelectorAll('#scorePaper .score-playing').forEach(n=>n.classList.remove('score-playing'))}
// Native, band-limited waveforms only. No custom harmonic boosts.
function scorePlaybackPitch(midi,trans,octave=0){return midi-OFFSETS[trans]+12*octave}
function playbackOctave(){const n=Number($s('scorePlaybackOctave').value);return [-1,0,1].includes(n)?n:0}
function createScoreVoice(ctx,hz,mode){const o=ctx.createOscillator();o.type=mode==='sine'?'sine':'triangle';o.frequency.value=hz;return o;}
async function playScore(){
 if(playing){stopScore();return}const score=current;if(!score)return;if(score.practice&&!validDisplayedExcerpt(score)){$s('scoreStatus').textContent='長い休止区間があるため再生できません。';return;}
 stopScore();const gen=++playGeneration;playing=true;$s('scorePlay').textContent='停止';$s('scorePlay').setAttribute('aria-pressed','true');
 try{stopModel();if(metroRunning||metroPending)stopMetro();if(stream||micPending)stopMic();if(droneOn||dronePending)stopDrone();const ctx=await audio(false);if(gen!==playGeneration)return;if(activeTab!=='score'||document.hidden){stopScore();return}if(ctx.state!=='running')throw Error('音声出力が停止しています。もう一度再生してください。');const mode=$s('scoreSound').value||'plain',octave=playbackOctave();const unit=30/Math.max(40,Math.min(220,+$s('scoreTempo').value||100)),start=ctx.currentTime+.08;const timeline=scoreTimeline(score.measures),elapsed=timeline.duration*unit,intervals=timeline.frames.map(v=>({start:start+v.start*unit,end:start+v.end*unit}));
 if(!timeline.attacks.length)throw Error('再生する音符がありません。');
 const volume=Math.max(0,Math.min(1,+$s('scoreVolume').value/100));
 for(const n of timeline.attacks){
  const t=start+n.start*unit,duration=(n.end-n.start)*unit,hz=freq(scorePlaybackPitch(n.midi,score.trans,octave));
  if(!Number.isFinite(hz)||hz<=0)throw Error('音高が不正です。');
  const o=createScoreVoice(ctx,hz,mode),g=ctx.createGain(),level=volume*.48;
  const attack=Math.min(.018,duration*.2),release=Math.min(.045,duration*.2);
  g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(level,t+attack);g.gain.setValueAtTime(level,t+duration-release);g.gain.linearRampToValueAtTime(0,t+duration);
  o.connect(g);g.connect(master);o.onended=()=>{o.disconnect();g.disconnect()};nodes.push(o);o.start(t);o.stop(t+duration);
 }
 const hzList=timeline.attacks.map(n=>freq(scorePlaybackPitch(n.midi,score.trans,octave)));
 $s('scoreAudioInfo').textContent='再生中：'+Math.min(...hzList).toFixed(1)+'–'+Math.max(...hzList).toFixed(1)+' Hz'+(octave===0?'（通常の実音）':'（再生音 '+(octave>0?'+1':'−1')+' オクターブ）');

 let last=-1;const tick=()=>{if(gen!==playGeneration)return;const t=ctx.currentTime;if(t>=start+elapsed){stopScore();return}const i=intervals.findIndex(v=>t>=v.start&&t<v.end);if(i!==last||i>=0&&!document.querySelector('#scorePaper .score-playing')){document.querySelector('#scorePaper .score-playing')?.classList.remove('score-playing');if(i>=0)document.querySelector('[data-score-event="'+i+'"]')?.classList.add('score-playing');last=i}playRaf=requestAnimationFrame(tick)};playRaf=requestAnimationFrame(tick);
 }catch(e){if(gen===playGeneration){stopScore();$s('scoreStatus').textContent=e.message}}
}
$s('scoreKey').innerHTML=KEYS.map((n,i)=>'<option value="'+i+'">'+label(n)+'</option>').join('');
$s('scoreScale').innerHTML=Object.entries(SCALES).map(([k,v])=>'<option value="'+k+'">'+esc(v[0])+'</option>').join('');
$s('scoreModeScale').onclick=()=>selectScoreMode('scale');$s('scoreModeCorpus').onclick=()=>selectScoreMode('corpus');
$s('scoreScale').addEventListener('change',()=>{scaleKind=$s('scoreScale').value;selectScoreMode('scale')});
for(const id of ['scoreKey','scoreTrans','scoreOct','scoreDirection','scoreBars','scorePattern','scoreRange','scoreCorpusWork'])$s(id).addEventListener('change',rebuild);
for(const id of ['scoreCorpusGroup','scoreCorpusMeter'])$s(id).addEventListener('change',()=>{updateWorkChoices();rebuild()});
$s('scoreClef').addEventListener('change',()=>{$s('scoreOct').value=$s('scoreClef').value==='treble'?'4':'2';rebuild()});
$s('scoreOctDown').onclick=()=>changePitch(0,-1);$s('scoreOctUp').onclick=()=>changePitch(0,1);$s('scoreSemiDown').onclick=()=>changePitch(-1,0);$s('scoreSemiUp').onclick=()=>changePitch(1,0);
$s('scoreGenerate').onclick=()=>{selectedExcerpt=null;rebuild()};$s('scoreSound').addEventListener('change',stopScore);$s('scorePlaybackOctave').addEventListener('change',stopScore);$s('scoreTempo').addEventListener('change',()=>{stopScore();$s('scoreTempo').value=String(Math.max(40,Math.min(220,+$s('scoreTempo').value||100)))});$s('scoreVolume').addEventListener('input',()=>{$s('scoreVolumeText').textContent=$s('scoreVolume').value+'%';if(playing)stopScore()});$s('scorePlay').onclick=()=>playScore();$s('scorePrint').onclick=()=>{if(!current)return;stopScore();renderScore();window.print()};
document.querySelectorAll('nav button').forEach(b=>b.addEventListener('click',()=>{if(b.dataset.tab==='score'){if(!current||current.practice!==($s('scoreMode').value==='corpus'))rebuild();else renderScore()}else stopScore()}));
window.addEventListener('resize',()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>{if(activeTab==='score')renderScore()},120)});
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopScore()});window.addEventListener('pagehide',stopScore);
globalThis.practiceScalePlan=()=>{if(!current||current.practice)return null;const tl=scoreTimeline(current.measures);return {notes:tl.attacks.map(n=>({m:scorePlaybackPitch(n.midi,current.trans,playbackOctave()),w:label(spelledTunerNote(n.midi+12*playbackOctave(),current.trans==='Bb'||current.trans==='Eb').english),start:n.start,end:n.end,index:tl.frames.findIndex(f=>f.start===n.start)})),duration:tl.duration,tempo:Math.max(40,Math.min(220,+$s('scoreTempo').value||100))}};
rebuild();

})();
