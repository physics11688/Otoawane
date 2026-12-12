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
const STYLES={
 free:{name:'自由な旋律',rhythm:'mix'},
 swing:{name:'ジャズ・スウィング',rhythm:'swing',scale:'blues',shapes:[[0,3,5,7,6,5,3,0],[7,10,7,6,5,3],[3,5,6,7,10,7,5],[7,5,3,0]]},
 bebop:{name:'ビバップ風',rhythm:'sixteenth',scale:'mixolydian',shapes:[[0,2,4,7,10,9,7,5,4,2,4,5,7,9,10,7],[7,9,10,7,5,4,2,4],[4,5,7,9,10,9,7,5,4,2,0],[7,5,4,2,0]]},
 blues:{name:'ブルース・リフ',rhythm:'sync',scale:'blues',shapes:[[0,3,5,6,7,5],[7,6,5,3,0],[0,3,5,7,6,5],[7,5,3,0]]},
 rag:{name:'ラグタイム風',rhythm:'sync',scale:'major',shapes:[[0,4,7,4,5,7],[9,7,5,4,2],[0,4,7,9,7,4],[5,4,2,0]]},
 latin:{name:'ラテン風',rhythm:'sync',scale:'major',shapes:[[0,4,5,7,4,2],[7,9,7,5,4],[4,5,7,9,7,5],[4,2,0]]},
 march:{name:'行進曲風',rhythm:'dotted',scale:'major',shapes:[[0,7,4,7,4],[5,7,9,7],[4,7,9,7,5],[4,2,0]]},
 baroque:{name:'バロック風',rhythm:'sixteenth',scale:'major',shapes:[[0,2,4,5,7,5,4,2,4,5,7,9,7,5,4,2],[7,5,4,2,4,5,7,9],[4,5,7,9,11,9,7,5,4,5,7,5],[4,2,0]]},
 lyrical:{name:'歌うような旋律',rhythm:'dotted',scale:'major',shapes:[[0,2,4,7,5,4],[5,7,9,7],[4,5,7,9,7],[5,4,2,0]]},
 folk:{name:'和風・五音音階',rhythm:'mix',scale:'miyako',shapes:[[0,1,5,7,8,7],[5,1,0,1],[5,7,8,7,5],[7,5,1,0]]},
 joy:{name:'歓喜の歌（ベートーヴェン）',scale:'major',theme:[[[4,2],[4,2],[5,2],[7,2]],[[7,2],[5,2],[4,2],[2,2]],[[0,2],[0,2],[2,2],[4,2]],[[4,3],[2,1],[0,4]]],credit:'ベートーヴェン：交響曲第9番 第4楽章（1824）／冒頭モチーフと終止の練習用変奏'},
 twinkle:{name:'きらきら星（フランス民謡）',scale:'major',theme:[[[0,2],[0,2],[7,2],[7,2]],[[9,2],[9,2],[7,4]],[[5,2],[5,2],[4,2],[4,2]],[[2,2],[2,2],[0,4]]],credit:'フランス伝承曲 Ah ! vous dirai-je, maman（18世紀）／モーツァルト K.265 の主題にも使用'},
 largo:{name:'新世界より・第2楽章（ドヴォルザーク）',scale:'majorPent',theme:[[[4,3],[7,1],[7,4]],[[4,2],[2,2],[0,4]],[[2,2],[4,2],[7,2],[4,2]],[[2,2],[0,2],[0,4]]],credit:'ドヴォルザーク：交響曲第9番 第2楽章（1893）／冒頭モチーフと練習用変奏'},
 sakura:{name:'さくらさくら（日本古謡）',scale:'miyako',theme:[[[5,2],[5,2],[7,4]],[[5,2],[5,2],[7,4]],[[5,2],[7,2],[8,2],[7,2]],[[5,2],[7,2],[5,1],[1,1],[0,2]]],credit:'日本古謡：さくらさくら／冒頭モチーフ、都節音階に基づく終止の練習用編曲'},
 saints:{name:'聖者の行進（米国伝承曲）',scale:'major',theme:[[[0,1],[4,1],[5,2],[7,4]],[[0,1],[4,1],[5,2],[7,4]],[[0,1],[4,1],[5,2],[7,2],[4,2]],[[2,2],[4,2],[0,4]]],credit:'米国の伝承曲 When the Saints Go Marching In／冒頭モチーフと独自の終止'},
 fate:{name:'運命（ベートーヴェン）',scale:'naturalMinor',theme:[[[null,1],[7,1],[7,1],[7,1],[3,4]],[[null,1],[5,1],[5,1],[5,1],[2,4]],[[7,1],[7,1],[7,1],[3,1],[5,1],[5,1],[5,1],[2,1]],[[3,2],[2,2],[0,4]]],credit:'ベートーヴェン：交響曲第5番 第1楽章（1808）／冒頭モチーフを4/4に編曲、フェルマータ省略'}
};
const RHYTHMS={
 quarter:{name:'4分音符',motif:[[2,2,2,2]],answer:[[2,2,2,2]],cadence:[[2,2,2,2]]},
 eighth:{name:'8分音符',motif:[[1,1,1,1,1,1,1,1]],answer:[[1,1,1,1,1,1,1,1]],cadence:[[1,1,1,1,1,1,1,1]]},
 mix:{name:'混合（2分・4分・8分）',motif:[[2,1,1,2,2],[1,1,2,1,1,2],[2,2,1,1,2]],answer:[[2,2,2,2],[1,1,2,2,2]],cadence:[[2,2,4],[1,1,2,4]]},
 dotted:{name:'付点（付点4分・付点8分）',motif:[[3,1,2,2],[1.5,.5,2,3,1],[2,3,1,1.5,.5]],answer:[[3,1,2,2],[1.5,.5,2,2,2]],cadence:[[3,1,4],[1.5,.5,2,4]]},
 sync:{name:'シンコペーション・裏拍',motif:[[-1,2,1,1,2,1],[1,2,1,-1,2,1],[2,-1,2,2,1]],answer:[[-1,2,2,1,2],[1,2,-1,2,2]],cadence:[[-1,2,1,4],[1,2,1,4]]},
 anticipation:{name:'タイ・小節をまたぐ先取り',motif:[[1,2,2,2,1],[-1,2,2,2,1],[2,1,2,2,1]],answer:[[1,2,2,2,1],[2,1,2,2,1]],cadence:[[1,2,1,4],[-1,2,1,4]]},
 sixteenth:{name:'16分音符・細かいリズム',motif:[[.5,.5,.5,.5,1,1,.5,.5,.5,.5,2],[1,.5,.5,.5,.5,.5,.5,1,1,2],[.5,.5,.5,.5,.5,.5,.5,.5,.5,.5,.5,.5,.5,.5,.5,.5]],answer:[[.5,.5,.5,.5,2,1,1,2],[1,.5,.5,2,.5,.5,1,2]],cadence:[[.5,.5,.5,.5,1,1,4],[1,.5,.5,2,4]]},
 triplet:{name:'8分3連符',motif:[[2/3,2/3,2/3,2,2/3,2/3,2/3,2],[2/3,2/3,2/3,2/3,2/3,2/3,2/3,2/3,2/3,2]],answer:[[2,2/3,2/3,2/3,2,2]],cadence:[[2/3,2/3,2/3,2/3,2/3,2/3,4],[2,2/3,2/3,2/3,4]]},
 swing:{name:'スウィング8分（長短比2:1）',motif:[[-1,2,1,2,1,1],[1,2,1,-1,1,1,1],[-1,1,1,2,1,1,1]],answer:[[-1,1,1,2,1,2],[1,2,1,-1,1,2]],cadence:[[-1,2,1,4],[1,2,1,4]]},
 advanced:{name:'総合（付点・16分・3連符・裏拍・タイ）',motif:[[-1,2,1,.5,.5,.5,.5,2],[1.5,.5,2/3,2/3,2/3,1,2,1],[2/3,2/3,2/3,-1,2,1,2]],answer:[[1,2,-1,2,2],[.5,.5,1,2,2/3,2/3,2/3,2]],cadence:[[1,2,1,4],[2/3,2/3,2/3,-1,1,4]]}
};
function resolvedRhythm(style,rhythm){return rhythm==='auto'?(STYLES[style]?.theme?'theme':STYLES[style]?.rhythm||'mix'):rhythm}
function scoreTicks(units){return Math.round(units*6)}
const GROOVES=new Set(['sync','anticipation','swing','advanced']);
function rhythmSlots(lengths,breath=false){return lengths.map((v,i)=>({units:Math.abs(v),rest:v<0||(breath&&i===lengths.length-1)}))}
function applyTies(measures,feel,pattern='mix'){
 if(!GROOVES.has(feel))return measures;
 const out=measures.map(bar=>{let start=0;return bar.flatMap(n=>{
 const len=scoreTicks(n.units),end=start+len,at0=start;start=end;
 if(n.rest||at0%3||len%3||at0%12===0||end<=(Math.floor(at0/12)+1)*12)return [{...n}];
 let at=at0,pieces=[];while(at<end){const boundary=Math.min(end,(Math.floor(at/12)+1)*12);let remain=boundary-at;for(const value of [12,9,6,3])while(remain>=value){pieces.push({...n,units:value/6});at+=value;remain-=value}}
 return pieces.map((v,i)=>({...v,tieIn:i>0,tieOut:i<pieces.length-1}));
 })});
 if(feel!=='advanced')for(let b=0;b<out.length-1;b++){
 if(b%4!==0&&b%4!==2)continue;const bar=out[b],next=out[b+1],tail=bar.at(-1),head=next[0],prior=bar.at(-2);
 if(!tail||!head||tail.rest||head.rest||tail.tieIn||tail.tieOut||head.tieIn||scoreTicks(tail.units)!==6)continue;
 if(prior&&!prior.rest&&Math.abs(prior.midi-head.midi)>7)continue;
 if(pattern==='step'&&tail.midi!==head.midi)continue;
 bar[bar.length-1]={...head,units:tail.units,tieIn:false,tieOut:true};next[0]={...head,tieIn:true};
 }
 return out;
}
function scoreTimeline(measures,feel){
 const warp=feel==='swing'?swingTime:x=>x,frames=[],attacks=[];let position=0;
 for(const n of measures.flat()){const start=warp(position);position+=n.units;const end=warp(position);frames.push({start,end});if(n.rest)continue;const last=attacks.at(-1);if(n.tieIn&&last&&last.midi===n.midi&&Math.abs(last.end-start)<1e-6)last.end=end;else attacks.push({midi:n.midi,start,end});}
 return {frames,attacks,duration:warp(position)};
}
function swingTime(units){const beat=Math.floor((units+1e-8)/2)*2,part=units-beat;return beat+(part<=1?part*4/3:4/3+(part-1)*2/3)}
function makeTheme(concert,trans,oct,kind,bars,rhythm,rng,octaves,style){
 const def=STYLES[style],{root,notes,sig}=makeScale(concert,trans,oct,kind,'up'),measures=[];
 const candidates=notes.filter(n=>n.midi<=root.midi+12*octaves);
 const closest=(offset)=>candidates.reduce((best,n)=>Math.abs(n.midi-root.midi-offset)<Math.abs(best.midi-root.midi-offset)?n:best,candidates[0]);
 const pick=a=>a[Math.floor(rng()*a.length)];
 const mode=resolvedRhythm(style,rhythm);
 for(let b=0;b<bars;b++){const pos=b%4,phrase=Math.floor(b/4),source=def.theme[pos];
  // First statement quotes the recognizable motif; later statements vary rhythm and contour.
  const offsets=source.filter(x=>x[0]!==null).map(x=>x[0]);
  let bar=[];
  if(mode==='theme'&&phrase===0){bar=source.map(([p,units])=>p===null?{rest:true,units}:{...closest(p),units})}
  else{
   const r=RHYTHMS[mode==='theme'?'mix':mode]||RHYTHMS.mix;
   const lengths=pick(pos===3?r.cadence:pos===1?r.answer:r.motif);
   const shift=phrase>0&&pos!==3?(phrase%2===1?2:0):0;
   const slots=rhythmSlots(lengths,pos===1&&lengths.length>=4),count=slots.filter(x=>!x.rest).length;let j=0;bar=slots.map(slot=>{if(slot.rest)return slot;const at=Math.round(j*(offsets.length-1)/Math.max(1,count-1));const offset=pos===3&&j===count-1?0:offsets[at]+shift;j++;return {...closest(offset),units:slot.units}});
  }
  measures.push(bar);
 }
 return {root,sig,measures:applyTies(measures,mode),style,feel:mode,credit:def.credit};
}

function makeExercise(concert,trans,oct,kind,bars,pattern,rhythm,rng=Math.random,octaves=1,style='free'){
 const def=STYLES[style]||STYLES.free; if(def.theme)return makeTheme(concert,trans,oct,kind,bars,rhythm,rng,octaves,style);
 const feel=resolvedRhythm(style,rhythm);
 const {root,notes:full,sig}=makeScale(concert,trans,oct,kind,'up');
 const notes=full.filter(n=>n.midi<=root.midi+12*octaves),last=notes.length-1;
 const pick=a=>a[Math.min(a.length-1,Math.floor(rng()*a.length))];
 const near=(semitones,lo=0,hi=last)=>{let best=lo;for(let i=lo;i<=hi;i++)if(Math.abs(notes[i].midi-root.midi-semitones)<Math.abs(notes[best].midi-root.midi-semitones))best=i;return best};
 const center=near(octaves===2?12:7),dominant=near(7),mid=near(4),upper=near(octaves===2?19:12);
 const strong=new Set([0,mid,dominant,center,upper,last]);
 const bank=RHYTHMS[feel]||RHYTHMS.mix;
 const motifRhythm=pick(bank.motif),answerRhythm=pick(bank.answer),cadenceRhythm=pick(bank.cadence);
 const measures=[],phraseMotif=[];let previous=0, previousDelta=0;
 // Beam-search a whole bar. Hard bounds on jumps; soft preferences for contour,
 // strong beats, motif reuse and small-step recovery after a leap.
 function planBar(lengths,target,shape,role,breath=false){
  const slots=rhythmSlots(lengths,breath),sounding=slots.map((slot,i)=>({slot,beat:slots.slice(0,i).reduce((t,x)=>t+x.units,0)})).filter(x=>!x.slot.rest);const count=sounding.length;let states=[{p:previous,d:previousDelta,cost:0,path:[]}],beat=0;
  for(let j=0;j<count;j++){
   beat=sounding[j].beat;const end=j===count-1,desired=shape?.[Math.min(j,shape.length-1)],next=[];
   for(const st of states){
    for(let i=0;i<=last;i++){
     if(end&&i!==target)continue;
     const delta=i-st.p,dist=Math.abs(delta),semi=Math.abs(notes[i].midi-notes[st.p].midi);
     const first=measures.length===0&&j===0;
     if(first&&i!==0)continue;
     if(!first&&((pattern==='step'&&dist>1)||semi>7))continue;
     // For steps, do not choose a path that cannot reach the planned ending.
     if(pattern==='step'&&Math.abs(target-i)>count-j-1)continue;
     let cost=st.cost;
     if(!first){
      if(pattern==='step')cost+=dist===0?1.3:0;
      else if(pattern==='leap')cost+=semi>=3&&semi<=7?.05:semi===0?2.5:1.15;
      else cost+=dist===0?1.6:dist===1?.15:semi<=4?.35:1.4;
      if(Math.abs(st.d)>=2)cost+=dist<=1&&delta*st.d<0?-0.8:delta*st.d>0?.9:.2;
      if(j>=2&&i===st.path[j-2]&&dist!==0)cost+=.55;
     }
     if(Number.isFinite(desired))cost+=.8*Math.abs(i-desired);
     if(scoreTicks(beat)%24===0&&!strong.has(i)&&!end)cost+=.45;
     if(!end&&i===last)cost+=.5;
     if(j>0&&i===st.p&&st.path[j-2]===i)cost+=3;
     cost+=rng()*.30;
     next.push({p:i,d:delta,cost,path:[...st.path,i]});
    }
   }
   if(!next.length)return null;
   next.sort((a,b)=>a.cost-b.cost);
   // Preserve candidates by endpoint and direction, not just a single contour.
   const seen=new Map();states=[];for(const q of next){const k=q.p+'|'+Math.sign(q.d);const n=seen.get(k)||0;if(n>=2)continue;seen.set(k,n+1);states.push(q);if(states.length>=56)break}
   // Beat includes rests.
  }
  return states[0]?.path||null;
 }
 for(let b=0;b<bars;b++){
  const pos=b%4,phrase=Math.floor(b/4),final=b===bars-1;
  const isCadence=pos===3||final,breath=pos===1;
  const lengths=pos===0||pos===2?motifRhythm:pos===1?answerRhythm:cadenceRhythm;
  const slots=rhythmSlots(lengths,breath),count=slots.filter(x=>!x.rest).length;
  let goal=isCadence?0:pos===1?dominant:pos===0?mid:(octaves===2&&phrase%2===1?upper:dominant);
  // Stepwise drills need enough notes to reach the phrase ending.
  // Shape the penultimate bar so the final cadence is reachable.
  if(pattern==='step'){
   if(pos===2)goal=Math.min(goal,rhythmSlots(cadenceRhythm).filter(x=>!x.rest).length);
   if(pos===1)goal=Math.min(goal,count+previous,Math.max(1,cadenceRhythm.length+motifRhythm.length));
   const limit=count-(b===0?1:0);
   goal=Math.max(previous-limit,Math.min(previous+limit,goal));
   if(isCadence)goal=0;
  }
  let shape=null;
  if(pos===2&&phraseMotif[0]){
   const shift=Math.max(-2,Math.min(2,previous-phraseMotif[0][0]));
   shape=phraseMotif[0].map(v=>Math.max(0,Math.min(last,v+shift)));
  }else if(pos===0&&phrase>0&&phraseMotif[0]){
   const shift=phrase%2===1?Math.min(2,last-phraseMotif[0][0]):0;
   shape=phraseMotif[0].map(v=>Math.min(last,v+shift));
  }else if(pos===0){
   const apex=pattern==='leap'?dominant:Math.min(center,Math.max(mid,Math.floor(count*.6)));
   shape=Array.from({length:count},(_,j)=>j===0?previous:Math.round(previous+(apex-previous)*Math.sin(Math.PI*.7*j/Math.max(1,count-1))));
  }else if(isCadence){
   shape=Array.from({length:count},(_,j)=>Math.round(previous*(1-(j+1)/count)));
  }else{
   shape=Array.from({length:count},(_,j)=>Math.round(previous+(goal-previous)*(j+1)/count));
  }
  if(def.shapes){const model=def.shapes[pos],shift=pos===2&&phrase%2&&octaves===2?5:0;
   shape=Array.from({length:count},(_,j)=>near(model[Math.round(j*(model.length-1)/Math.max(1,count-1))]+shift));
   if(pos===3)shape[count-1]=0;
  }
  let path=planBar(lengths,goal,shape,pos,breath);
  if(!path){const alternatives=Array.from({length:last+1},(_,i)=>i).sort((i,j)=>Math.abs(i-goal)-Math.abs(j-goal));
   for(const target of alternatives){if(isCadence&&target!==0)continue;path=planBar(lengths,target,shape,pos,breath);if(path)break}
  }
  if(!path)throw Error('指定の音域・リズムでフレーズを生成できません。');
  if(b===0)phraseMotif[0]=path.slice();
  let pathIndex=0;const bar=slots.map(slot=>slot.rest?slot:{...notes[path[pathIndex++]],units:slot.units});
  const p=path.at(-1),before=path.length>1?path.at(-2):previous;previousDelta=p-before;previous=p;
  measures.push(bar);
 }
 return {root,sig,measures:applyTies(measures,feel,pattern),style,feel,credit:''};
}
function planAccidentals(measure,sig){const state=new Map();return measure.map(n=>{if(n.rest)return n;if(n.tieIn)return {...n,mark:''};const before=state.has(n.d)?state.get(n.d):sig[n.letter];state.set(n.d,n.acc);return {...n,mark:before===n.acc?'':accText(n.acc)}})}


const $s=id=>document.getElementById(id);
let current=null,nodes=[],playGeneration=0,playRaf=0,playing=false,resizeTimer=0;
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const el=(name,attrs)=>'<'+name+' '+Object.entries(attrs).map(([k,v])=>k+'="'+esc(v)+'"').join(' ')+'/>';
const line=(x1,y1,x2,y2,width=1)=>el('line',{x1,y1,x2,y2,stroke:'currentColor','stroke-width':width});
function textAt(x,y,value,size=18,extra=''){return '<text x="'+x+'" y="'+y+'" font-size="'+size+'" fill="currentColor" '+extra+'>'+esc(value)+'</text>'}
function settings(){return {concert:+$s('scoreKey').value,trans:$s('scoreTrans').value,oct:+$s('scoreOct').value,kind:$s('scoreScale').value,clef:$s('scoreClef').value}}
function rebuild(){
 stopScore();const practice=$s('scoreMode').value==='exercise',style=$s('scoreStyle').value||'free',theme=practice&&STYLES[style]?.theme;$s('scoreScale').disabled=!!theme;$s('scorePattern').disabled=!!theme;if(theme)$s('scoreScale').value=STYLES[style].scale;const v=settings();$s('scoreExerciseControls').hidden=!practice;$s('scoreDirectionWrap').hidden=practice;
 const result=practice?makeExercise(v.concert,v.trans,v.oct,v.kind,+$s('scoreBars').value,$s('scorePattern').value,$s('scoreRhythm').value,Math.random,+$s('scoreRange').value,style):makeScale(v.concert,v.trans,v.oct,v.kind,$s('scoreDirection').value);
 current={...v,...result,measures:practice?result.measures:scaleMeasures(result.notes),practice};$s('scoreCaption').textContent=SCALES[v.kind][0]+' ／ 実音 '+label(KEYS[v.concert])+' → 記譜 '+label(result.root.key)+' ／ '+(practice?STYLES[style].name+' ／ '+(result.feel==='theme'?'主題・変奏':RHYTHMS[result.feel]?.name||'練習譜'):'2オクターブ')+' ／ '+(v.clef==='treble'?'ト音':'ヘ音')+'記号';
 const scaleDegrees={blues:'1 – ♭3 – 4 – ♭5 – 5 – ♭7',majorBlues:'1 – 2 – ♭3 – 3 – 5 – 6',blueAltered:'1 – 2 – ♭3 – 4 – ♭5 – 6 – ♭7',blueAdded:'1 – 2 – ♭3 – 3 – 4 – ♭5 – 5 – 6 – ♭7 – 7'};const degreeText=scaleDegrees[v.kind];$s('scoreFormula').textContent=degreeText?'構成音：'+degreeText+'（12平均律での練習用表記）':'';$s('scoreNotes').textContent=practice?(result.credit||'4小節ごとのフレーズ：モチーフ → 応答（息継ぎ） → 変奏 → 主音への終止。')+(result.feel==='swing'?' ／ 8分音符はスウィングで再生。':'')+(GROOVES.has(result.feel)?' ／ タイ '+result.measures.flat().filter(n=>n.tieOut).length+' 箇所（タイは再発音しません）。':''):result.notes.map(n=>n.name).join(' – ');$s('scoreStatus').textContent='';renderScore();
}
function renderScore(){
 if(!current)return;const host=$s('scorePaper');if(!host.clientWidth)return;const {clef,sig,measures}=current,bottom=clef==='treble'?4*7+2:2*7+4,dense=measures.some(b=>b.length>10),per=host.clientWidth>=530&&!dense?2:1,W=per===2?760:dense?600:400,step=5.3;host.classList.toggle('score-dense',dense);
 let serial=0,markup='';
 const sharpOrder=[3,0,4,1,5,2,6],flatOrder=[6,2,5,1,4,0,3],sharpPositions=clef==='treble'?[8,5,9,6,3,7,4]:[6,3,7,4,1,5,2],flatPositions=clef==='treble'?[4,7,3,6,2,5,1]:[2,5,1,4,0,3,6];
 const signatureItems=(sig.some(x=>x>0)?sharpOrder:flatOrder).map((l,i)=>({a:sig[l],pos:(sig[l]>0?sharpPositions:flatPositions)[i]})).filter(x=>x.a);
 for(let r=0;r<measures.length;r+=per){const bars=measures.slice(r,r+per).map(m=>planAccidentals(m,sig)),d=bars.flat().filter(n=>!n.rest).map(n=>n.d-bottom),hi=Math.max(8,...d),lo=Math.min(0,...d),Y=40+(hi+5)*step,H=Y-lo*step+42,y=p=>Y-p*step;
 let m='';for(let p=0;p<=8;p+=2)m+=line(8,y(p),W-8,y(p),.8);
 m+=clefMarkup(clef,12,y(clef==='treble'?2:6),step).replaceAll('#ecd79e','currentColor');
 let sx=42;for(const item of signatureItems){m+=textAt(sx,y(item.pos)+5,accText(item.a),18,'text-anchor="middle"');sx+=12}
 if(r===0){m+=textAt(sx+5,y(6)+5,'4',15,'font-weight="bold" text-anchor="middle"');m+=textAt(sx+5,y(2)+5,'4',15,'font-weight="bold" text-anchor="middle"');sx+=18}
 const barWidth=(W-sx-14)/bars.length,systemEvents=[];
 bars.forEach((bar,j)=>{let u=0;const left=sx+j*barWidth,slot=(barWidth-18)/8;
 const events=bar.map(n=>{const x=left+12+(u+n.units/2)*slot,o={...n,x,p:n.rest?4:n.d-bottom,start:u,index:serial++};u+=n.units;return o});
 systemEvents.push(...events);
 const beamPairs=new Map(),isShort=n=>n.units<2-1e-6,levels=n=>n.units<=.5+1e-6?2:1;
 const tick=n=>scoreTicks(n.start),duration=n=>scoreTicks(n.units),beat=n=>Math.floor(tick(n)/12);
 for(let i=0;i<events.length;){
  const n=events[i];if(n.rest||!isShort(n)||tick(n)+duration(n)>(beat(n)+1)*12){i++;continue}
  let j=i+1;while(j<events.length&&!events[j].rest&&isShort(events[j])&&beat(events[j])===beat(n)&&tick(events[j])+duration(events[j])<=(beat(n)+1)*12)j++;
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
  if(n.units>=4){m+=el('rect',{x:x-6,y:y(4)-4,width:12,height:4,fill:'currentColor'})}
  else if(n.units>=2){m+='<path d="M'+x+' '+(yy-13)+' l4 6 -7 7 5 5 q-8 -2 -2 8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'}
  else{m+='<path d="M'+(x-3)+' '+(yy-5)+' q7 4 8 -3 l-5 15" fill="none" stroke="currentColor" stroke-width="1.7"/><circle cx="'+(x-2)+'" cy="'+(yy-5)+'" r="2" fill="currentColor"/>';if(n.units<=.5+1e-6)m+=el('circle',{cx:x-1,cy:yy+1,r:2,fill:'currentColor'})}
  if(n.units===3||n.units===1.5)m+=el('circle',{cx:x+10,cy:yy-2,r:1.5,fill:'currentColor'});
 }
 else{for(let p=-2;p>=n.p;p-=2)m+=line(x-9,y(p),x+9,y(p),1);for(let p=10;p<=n.p;p+=2)m+=line(x-9,y(p),x+9,y(p),1);
 if(n.mark)m+=textAt(x-8,yy+5,n.mark,16,'text-anchor="end"');
 m+=el('ellipse',{cx:x,cy:yy,rx:6.2,ry:4.1,transform:'rotate(-20 '+x+' '+yy+')',fill:n.units===4?'none':'currentColor',stroke:'currentColor','stroke-width':n.units===4?1.5:.4,class:'score-notehead'});
 const up=beam?beam.up:n.p<4,stemX=x+(up?5.5:-5.5),end=beam?beam.by:yy+(up?-1:1)*step*6.4;m+=line(stemX,yy,stemX,end,1.4);
 if(beam?.other){const otherX=beam.other.x+(up?5.5:-5.5);m+=line(stemX,end,otherX,end,4)}
 if(beam?.second){const yy2=end+(up?1:-1)*6,otherX=beam.second==='hook'?stemX+(beam.hookLeft?-8:8):beam.second.x+(up?5.5:-5.5);m+=line(stemX,yy2,otherX,yy2,3.3)}
 if(isShort(n)&&!beam){const sign=up?1:-1;for(let k=0;k<levels(n);k++)m+='<path d="M'+stemX+' '+(end+sign*k*6)+' q10 '+(sign*5)+' 8 '+(sign*15)+' q-1 '+(sign*3)+' -3 '+(sign*5)+'" stroke="currentColor" stroke-width="2.2" fill="none"/>'}
 if(n.units===3||n.units===1.5)m+=el('circle',{cx:x+10,cy:yy+(n.p%2===0?-step:0),r:1.5,fill:'currentColor'});
 }m+='</g>'});
 const bx=left+barWidth;const last=r+j===measures.length-1;m+=line(bx,y(0),bx,y(8),last?2.8:1);if(last)m+=line(bx-4,y(0),bx-4,y(8),1);
 });
 const arc=(x1,x2,yy,side)=>{if(x2-x1<3)return '';const depth=side*Math.min(12,Math.max(6,(x2-x1)*.18));return '<path class="score-tie" d="M'+x1+' '+yy+' Q'+((x1+x2)/2)+' '+(yy+depth)+' '+x2+' '+yy+'" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>'};
 systemEvents.forEach((n,i)=>{if(n.rest)return;const q=systemEvents[i+1],side=n.p<4?1:-1,yy=y(n.p)+side*6;if(n.tieOut){if(q&&q.tieIn&&q.midi===n.midi)m+=arc(n.x+5,q.x-5,yy,side);else if(!q)m+=arc(n.x+5,W-9,yy,side)}if(n.tieIn&&i===0)m+=arc(sx+1,n.x-5,yy,side)});
 markup+='<svg class="score-system" role="img" aria-label="第'+(r+1)+'小節から" viewBox="0 0 '+W+' '+H+'" xmlns="http://www.w3.org/2000/svg">'+m+'</svg>';
 }host.innerHTML=markup;
}
function stopScore(){playGeneration++;playing=false;if(playRaf)cancelAnimationFrame(playRaf);playRaf=0;for(const n of nodes){try{n.stop()}catch{}try{n.disconnect()}catch{}}nodes=[];$s('scorePlay').textContent='見本を再生';$s('scoreStop').disabled=true;document.querySelectorAll('#scorePaper .score-playing').forEach(n=>n.classList.remove('score-playing'))}
async function playScore(){
 if(playing){stopScore();return}if(!current)return;
 stopScore();const gen=++playGeneration;playing=true;$s('scorePlay').textContent='再生中';$s('scoreStop').disabled=false;
 try{stopModel();if(metroRunning||metroPending)stopMetro();if(stream||micPending)stopMic();if(droneOn||dronePending)stopDrone();const ctx=await audio(false);if(gen!==playGeneration||activeTab!=='score'||document.hidden)return;const unit=30/Math.max(40,Math.min(220,+$s('scoreTempo').value||100)),start=ctx.currentTime+.08,events=current.measures.flat();const timeline=scoreTimeline(current.measures,current.feel),elapsed=timeline.duration*unit,intervals=timeline.frames.map(v=>({start:start+v.start*unit,end:start+v.end*unit}));
 for(const n of timeline.attacks){const t=start+n.start*unit,duration=(n.end-n.start)*unit;const o=ctx.createOscillator(),g=ctx.createGain();o.type='triangle';o.frequency.value=freq(n.midi-OFFSETS[current.trans]);g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.22,t+.012);g.gain.setValueAtTime(.22,t+Math.max(.015,duration*.72));g.gain.linearRampToValueAtTime(0,t+duration*.91);o.connect(g);g.connect(master);o.start(t);o.stop(t+duration);o.onended=()=>{o.disconnect();g.disconnect()};nodes.push(o)}
 let last=-1;const tick=()=>{if(gen!==playGeneration)return;const t=ctx.currentTime;if(t>=start+elapsed){stopScore();return}const i=intervals.findIndex(v=>t>=v.start&&t<v.end);if(i!==last){document.querySelector('#scorePaper .score-playing')?.classList.remove('score-playing');if(i>=0)document.querySelector('[data-score-event="'+i+'"]')?.classList.add('score-playing');last=i}playRaf=requestAnimationFrame(tick)};playRaf=requestAnimationFrame(tick);
 }catch(e){if(gen===playGeneration){stopScore();$s('scoreStatus').textContent=e.message}}
}
$s('scoreKey').innerHTML=KEYS.map((n,i)=>'<option value="'+i+'">'+label(n)+'</option>').join('');
$s('scoreScale').innerHTML=Object.entries(SCALES).map(([k,v])=>'<option value="'+k+'">'+esc(v[0])+'</option>').join('');
for(const id of ['scoreMode','scoreKey','scoreTrans','scoreOct','scoreScale','scoreDirection','scoreBars','scorePattern','scoreRhythm','scoreRange'])$s(id).addEventListener('change',rebuild);
$s('scoreStyle').innerHTML='<optgroup label="オリジナルの様式">'+Object.entries(STYLES).filter(([k,v])=>!v.theme).map(([k,v])=>'<option value="'+k+'">'+esc(v.name)+'</option>').join('')+'</optgroup><optgroup label="名曲のモチーフ・変奏">'+Object.entries(STYLES).filter(([k,v])=>v.theme).map(([k,v])=>'<option value="'+k+'">'+esc(v.name)+'</option>').join('')+'</optgroup>';
$s('scoreStyle').addEventListener('change',()=>{const style=STYLES[$s('scoreStyle').value];if(style.scale)$s('scoreScale').value=style.scale;rebuild()});
$s('scoreClef').addEventListener('change',()=>{$s('scoreOct').value=$s('scoreClef').value==='treble'?'4':'2';rebuild()});
$s('scoreGenerate').onclick=rebuild;$s('scorePlay').onclick=playScore;$s('scoreStop').onclick=stopScore;$s('scorePrint').onclick=()=>{stopScore();window.print()};
document.querySelectorAll('nav button').forEach(b=>b.addEventListener('click',()=>{if(b.dataset.tab==='score'){if(!current)rebuild();else renderScore()}else stopScore()}));
window.addEventListener('resize',()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>{if(activeTab==='score'){stopScore();renderScore()}},120)});
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopScore()});window.addEventListener('pagehide',stopScore);
rebuild();

})();
