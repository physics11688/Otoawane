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
 fanfare:{name:'ファンファーレ風',rhythm:'dotted',scale:'major'},
 ballad:{name:'バラード風',rhythm:'mix',scale:'major'},
 funk:{name:'ファンク風',rhythm:'advanced',scale:'blues'},
 tango:{name:'タンゴ風（4/4）',rhythm:'sync',scale:'harmonicMinor'},
 celtic:{name:'ケルト民謡風（4/4）',rhythm:'eighth',scale:'majorPent'},
 modal:{name:'モーダル・リディアン風',rhythm:'mix',scale:'lydian'},
 frere:{name:'フレール・ジャック（フランス民謡）',scale:'major',theme:[[[0,2],[2,2],[4,2],[0,2]],[[0,2],[2,2],[4,2],[0,2]],[[4,2],[5,2],[7,4]],[[4,2],[5,2],[7,2],[0,2]]],credit:'フランス伝承曲 Frère Jacques／冒頭と練習用終止'},
 mary:{name:'メリーさんのひつじ（伝承曲）',scale:'major',theme:[[[4,2],[2,2],[0,2],[2,2]],[[4,2],[4,2],[4,4]],[[2,2],[2,2],[2,4]],[[4,2],[7,2],[4,2],[0,2]]],credit:'19世紀の伝承旋律 Mary Had a Little Lamb／冒頭と練習用終止'},
 london:{name:'ロンドン橋（英国民謡）',scale:'major',theme:[[[7,2],[9,2],[7,2],[5,2]],[[4,2],[5,2],[7,4]],[[2,2],[4,2],[5,4]],[[4,2],[5,2],[7,2],[0,2]]],credit:'英国伝承曲 London Bridge Is Falling Down／冒頭と練習用終止'},
 brahms:{name:'ブラームスの子守歌',scale:'major',theme:[[[null,4],[4,2],[4,2]],[[7,4],[4,2],[4,2]],[[7,4],[4,2],[7,2]],[[12,2],[11,2],[7,2],[0,2]]],credit:'ブラームス：子守歌 Op.49-4（1868）／主題の断片を4/4に編曲'},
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
// Harmonic roles are contextual preferences, not an accompaniment or a claim that
// every scale has Western functional harmony. Modal/pentatonic music has its own anchors.
const TONAL_MAJOR=new Set(['major','majorPent','majorBlues','melodicChromatic','blueAdded']);
const TONAL_MINOR=new Set(['naturalMinor','harmonicMinor','melodicMinor','minorPent']);
const JAZZ_STYLES=new Set(['swing','bebop','blues','funk','rag','latin']);
const TRIAD_STYLES=new Set(['fanfare','march','baroque']);
const SONG_STYLES=new Set(['lyrical','ballad','folk','celtic','tango']);
function harmonicPlan(kind,style,b,bars){
 const last=b===bars-1,part=Math.floor(b/(bars/4)),pos=b%4;
 if(last){
  if(TONAL_MAJOR.has(kind)||TONAL_MINOR.has(kind))return {first:[7,2,11,5],second:[0,TONAL_MINOR.has(kind)?3:4,7],landing:[0]};
  const pcs=SCALES[kind][1],fifth=pcs.reduce((a,x)=>Math.abs(x-7)<Math.abs(a-7)?x:a,0);
  return {first:[fifth,0],second:[0,fifth],landing:[0]};
 }
 if(kind==='blues'||kind==='blueAltered'||(style==='blues'&&kind==='blueAdded')){
  const roots=bars===4?[0,5,7,0]:[0,0,5,5,0,0,7,0],r=roots[b%roots.length];
  return {first:[r,r+3,r+7,r+10].map(x=>mod(x,12)),second:[r,r+3,r+7,r+10].map(x=>mod(x,12)),landing:[r,0,7,3]};
 }
 if(TONAL_MAJOR.has(kind)||TONAL_MINOR.has(kind)){
  const minor=TONAL_MINOR.has(kind),third=minor?3:4,tonic=[0,third,7],sub=minor?[5,8,0]:[5,9,0],dom=[7,11,2,5];
  const rel=minor?[8,0,3]:[9,0,4],two=minor?[2,5,8]:[2,5,9];
  let chord=([tonic,sub,dom,tonic][pos]);
  if(JAZZ_STYLES.has(style))chord=[tonic,rel,two,dom][pos];
  else if(style==='baroque')chord=[tonic,dom,rel,two][pos];
  else if(SONG_STYLES.has(style))chord=[tonic,rel,sub,dom][pos];
  if(b===bars-2)chord=dom;
  return {first:chord,second:chord,landing:chord};
 }
 const pcs=SCALES[kind][1],fifth=pcs.reduce((a,x)=>Math.abs(x-7)<Math.abs(a-7)?x:a,0);
 const characteristic=pcs.includes(6)?6:pcs.includes(1)?1:pcs.includes(11)?11:pcs.includes(3)?3:pcs[1];
 const anchors=part%2?[fifth,characteristic,0]:[0,fifth,characteristic];
 return {first:anchors,second:anchors,landing:b===bars-2?[fifth,characteristic,0]:anchors};
}
function nearestOffset(notes,root,target){
 return notes.reduce((best,n)=>Math.abs(n.midi-root.midi-target)<Math.abs(best.midi-root.midi-target)?n:best,notes[0]).midi-root.midi;
}
// Resample a motif by its sounding time rather than array index. Preserve the melodic
// anchors and insert a passing note only when a finer rhythm leaves room for it.
function reshapeMotif(model,lengths,notes,root){
 const slots=rhythmSlots(lengths),sounding=model.filter(n=>n.offset!==null);
 let cursor=0;const source=model.map(n=>{const v={...n,start:cursor,end:cursor+n.units};cursor+=n.units;return v});
 let at=0;const soundingSlots=slots.filter(n=>!n.rest),count=soundingSlots.length;let j=0;
 return slots.map(slot=>{
  const time=at;at+=slot.units;if(slot.rest)return {...slot,offset:null};
  if(j===0){j++;return {...slot,offset:sounding[0].offset}}
  if(j===count-1){j++;return {...slot,offset:sounding.at(-1).offset}}
  j++;
  let k=source.findIndex(n=>time>=n.start-1e-6&&time<n.end-1e-6);if(k<0)k=source.length-1;
  let n=source[k];if(n.offset===null){n=source.slice(k+1).find(x=>x.offset!==null)||source.slice(0,k).reverse().find(x=>x.offset!==null)||source[0]}
  const following=source.slice(k+1).find(x=>x.offset!==null);
  let offset=n.offset;
  if(following&&slot.units<n.units-1e-6&&time>n.start+.2&&Math.abs(following.offset-offset)>=3){
   offset=nearestOffset(notes,root,(offset+following.offset)/2);
  }
  return {...slot,offset};
 });
}
// Second-order beam search: evaluate the previous two notes, not just the distance
// from a target. Keep the original contour unless a musical connection requires change.
function voicePhrase(draft,notes,root,kind,style,pattern,rng,lockedBars=0){
 const targets=[];let gap=0;const bars=draft.length;
 draft.forEach((bar,b)=>{let at=0;const sounding=bar.filter(n=>!n.rest),last=sounding.at(-1),first=sounding[0],harm=harmonicPlan(kind,style,b,bars);
  for(const n of bar){const start=at;at+=n.units;if(n.rest){gap+=n.units;continue}
   const next={...n,b,start,gap,first:n===first,last:n===last,harm,locked:b<lockedBars,final:b===bars-1&&n===last};gap=0;targets.push(next)}
 });
 const offsets=notes.map(n=>n.midi-root.midi),stepMode=pattern==='step',leapMode=pattern==='leap',triad=TRIAD_STYLES.has(style),song=SONG_STYLES.has(style),jazz=JAZZ_STYLES.has(style);
 const aim=targets.map(t=>nearestOffset(notes,root,t.desired));
 let states=[{i:-1,delta:0,repeat:0,cost:0,link:null}];
 for(let j=0;j<targets.length;j++){
  const t=targets[j],goal=aim[j],previousTarget=j?aim[j-1]:goal,wanted=goal-previousTarget,
   beat=scoreTicks(t.start)%12===0,heavy=scoreTicks(t.start)%24===0,long=t.units>=2.99,
   phraseEdge=t.last&&(t.b===bars-2||t.b===bars-1||(t.b+1)%(bars/4)===0),
   chord=t.start<4?t.harm.first:t.harm.second,desiredPc=mod(goal,12);
  const keep=new Map();
  for(const st of states)for(let i=0;i<notes.length;i++){
   const x=offsets[i],pc=mod(x,12),prev=st.i<0?x:offsets[st.i],delta=x-prev,dist=Math.abs(delta),steps=st.i<0?0:Math.abs(i-st.i),same=st.i>=0&&dist===0;
   if(t.locked&&x!==goal)continue;
   if(t.final&&!t.locked&&pc!==0)continue;
   if(st.i>=0&&!t.locked&&(stepMode&&steps>1||!stepMode&&dist>12))continue;
   if(st.i>=0&&!t.locked&&t.gap<1&&!triad&&!leapMode&&dist>7&&Math.abs(wanted)<8)continue;
   let cost=st.cost+(t.locked?0:Math.abs(x-goal)*(song?2.8:jazz?2.4:2.6));
   if(!t.locked){
    // Longer/stronger tones favour contextual anchors, while short offbeat
    // passing notes are not forced onto a chord.
    const nonChord=!chord.includes(pc);
    if(nonChord&&(heavy||long)){
     const tonal=TONAL_MAJOR.has(kind)||TONAL_MINOR.has(kind);
     cost+=(long?2.8:1.65)*(tonal?1:.45)*(jazz?.75:1);
    }
    if(phraseEdge&&(TONAL_MAJOR.has(kind)||TONAL_MINOR.has(kind))&&!t.harm.landing.includes(pc))cost+=1.1;
    if(phraseEdge&&!t.harm.landing.includes(pc))cost+=1.8;
    if(t.final){cost+=Math.abs(x-goal)*.3;if(st.i>=0&&dist>4)cost+=4+(dist-4)*1.2}
    if(st.i>=0){
     const boundary=t.first&&t.b!==targets[j-1].b,relax=t.gap>=1?.45:1;
     if(!same&&wanted!==0&&Math.sign(delta)!==Math.sign(wanted))cost+=1.2;
     if(same&&wanted!==0)cost+=2.0;
     if(!same&&wanted===0)cost+=1.5;
     if(same&&st.repeat>=2&&wanted!==0)cost+=3;
     if(boundary&&dist>5)cost+=(dist-5)*1.5*relax;
     if(dist>7)cost+=(dist-7)*(triad?.4:leapMode?.7:1.7)*relax;
     if(Math.abs(st.delta)>=5&&t.gap<1&&!triad){
      if(delta*st.delta>0&&dist>=3)cost+=3+(dist-3)*.65;
      if(delta*st.delta<0&&dist<=3&&dist>0)cost-=.6;
     }
     if(j>=2&&st.link?.i===i&&dist>0&&Math.abs(st.delta)>=3&&Math.abs(wanted)<3)cost+=1.5;
     if(leapMode&&dist<3&&wanted!==0)cost+=.55;
     if(!leapMode&&song&&t.units<=1&&dist>=5)cost+=1.3;
    }
   }
   cost+=rng()*.025;
   const repeat=same?Math.min(4,st.repeat+1):0,key=i+'|'+delta+'|'+repeat;
   if(!keep.has(key)||cost<keep.get(key).cost)keep.set(key,{i,delta,repeat,cost,link:st});
  }
  if(!keep.size)throw Error('指定の音域で旋律を接続できません。');
  // Diversity by current pitch avoids pruning the only reachable ending in step mode.
  const sorted=[...keep.values()].sort((a,b)=>a.cost-b.cost),counts=new Map();states=[];
  for(const v of sorted){const n=counts.get(v.i)||0;if(n>=4)continue;counts.set(v.i,n+1);states.push(v)}
 }
 let best=states.reduce((a,b)=>b.cost<a.cost?b:a),path=[];
 while(best?.i>=0){path.push(best.i);best=best.link}path.reverse();let j=0;
 return draft.map(bar=>bar.map(n=>n.rest?{rest:true,units:n.units}:{...notes[path[j++]],units:n.units}));
}

// Chromatic notes are optional, local ornaments. There is no target quota.
// Auto keeps them especially sparse and does not alter modal/folk or fanfare
// melodies. Explicit "more" permits additional ornaments, not looser resolution.
const CHROMATIC_PROFILES={swing:.055,bebop:.085,blues:.05,rag:.04,latin:.025,funk:.045,tango:.045,baroque:.022,march:.012,fanfare:0,lyrical:.018,ballad:.025,folk:0,celtic:0,modal:0,free:.025};
function chromaticSpelling(midi,target,sig){
 const lower=midi<target.midi,preferred=target.d+(lower?-1:1);
 const candidates=[preferred,target.d,target.d+(lower?1:-1)].flatMap(d=>{try{return [spelled(midi,d)]}catch{return []}});
 function rank(n){return Math.abs(n.acc)*.8+(Math.abs(n.acc)>1?3:0)+(n.d===preferred?0:.75)+(n.acc===sig[n.letter]?-.2:0)+(lower&&n.acc<0||!lower&&n.acc>0?.45:0)}
 candidates.sort((a,b)=>rank(a)-rank(b));return candidates[0];
}
function enrichChromatic(measures,root,sig,kind,style,pattern,rhythm,mode,rng,octaves,lockedBars=0){
 if(mode==='off'||kind==='chromatic'||kind==='melodicChromatic'||pattern==='step')return measures;
 const tonal=TONAL_MAJOR.has(kind)||TONAL_MINOR.has(kind),jazz=JAZZ_STYLES.has(style);
 const profile=CHROMATIC_PROFILES[style]??0;
 if(mode==='auto'&&(!profile||!tonal&&!jazz))return measures;
 const probability=mode==='high'?Math.min(.32,.12+profile*2):Math.min(.18,profile*2);
 const pcs=new Set(SCALES[kind][1]),inScale=n=>!n.rest&&pcs.has(mod(n.midi-root.midi,12)),hi=root.midi+12*octaves,lo=root.midi;
 const out=measures.map(bar=>bar.map(n=>({...n})));
 const refs=out.flatMap((bar,b)=>{let start=0;return bar.map(n=>{const r={n,b,start};start+=scoreTicks(n.units);return r})});
 const perBar=new Map(),used=new Set();
 for(let i=1;i<refs.length-1;i++){
  const p=refs[i-1],x=refs[i],q=refs[i+1];
  if(x.b<lockedBars||q.b<lockedBars||[p,x,q].some(v=>v.n.rest||v.n.tieIn||v.n.tieOut)||![p,x,q].every(v=>inScale(v.n)))continue;
  // Never replace an on-beat or sustained note, a tuplet, or a phrase endpoint.
  if(x.n.units>.999999+1e-6||x.n.units<.5||scoreTicks(x.n.units)%3||x.start%12===0||q.n.units<x.n.units||x.b!==q.b||x.b===out.length-1&&q.n===out[q.b].filter(n=>!n.rest).at(-1))continue;
  if(used.has(i-1)||used.has(i)||used.has(i+1))continue;
  if((perBar.get(x.b)||0)>=(mode==='high'?2:1))continue;
  const from=p.n.midi,to=q.n.midi,dist=to-from;
  const harmonic=harmonicPlan(kind,style,q.b,out.length),anchor=q.start<24?harmonic.first:harmonic.second;
  // A chromatic approach must resolve onto a structural tone in tonal music.
  if(tonal&&!anchor.includes(mod(to-root.midi,12)))continue;
  const options=[];
  // Strict passing tone: fills a whole-tone gap with two semitone steps.
  if(Math.abs(dist)===2)options.push({m:(from+to)/2,type:'経過音'});
  // Strict neighbour: returns immediately to the same pitch.
  if(dist===0)for(const m of [to-1,to+1])options.push({m,type:'刺繍音'});
  // A restrained jazz approach from a third or smaller, in the same direction.
  if(jazz&&mode==='high'&&Math.abs(dist)===3)options.push({m:to-Math.sign(dist),type:'半音アプローチ'});
  const valid=options.filter(v=>v.m>=lo&&v.m<=hi&&!pcs.has(mod(v.m-root.midi,12))&&Math.abs(v.m-x.n.midi)<=1);
  if(!valid.length||rng()>probability)continue;
  const v=valid[Math.floor(rng()*valid.length)],note=chromaticSpelling(v.m,q.n,sig);if(!note)continue;
  Object.assign(x.n,note,{chromatic:true,ornament:v.type});
  for(let k=i-1;k<=i+1;k++)used.add(k);
  perBar.set(x.b,(perBar.get(x.b)||0)+1);
 }
 return out;
}
function makeTheme(concert,trans,oct,kind,bars,rhythm,rng,octaves,style,chromaticMode='auto'){
 const def=STYLES[style],{root,notes,sig}=makeScale(concert,trans,oct,kind,'up'),candidates=notes.filter(n=>n.midi<=root.midi+12*octaves);
 const mode=resolvedRhythm(style,rhythm),native=mode==='theme',draft=[],pick=a=>a[Math.floor(rng()*a.length)];
 for(let b=0;b<bars;b++){
  const pos=b%4,phrase=Math.floor(b/4),source=def.theme[pos].map(([offset,units])=>({offset,units}));
  // Keep an entire first statement intact. A variation changes rhythm or adds a
  // small passing motion without arbitrarily shifting the whole original tune.
  let slots;
  if(native&&phrase===0)slots=source.map(n=>({...n,rest:n.offset===null}));
  else if(native&&phrase%2===0)slots=source.map(n=>({...n,rest:n.offset===null}));
  else {
   const r=RHYTHMS[native?'mix':mode]||RHYTHMS.mix;
   slots=reshapeMotif(source,pick(pos===3?r.cadence:pos===1?r.answer:r.motif),candidates,root);
  }
  draft.push(slots.map(n=>n.rest||n.offset===null?{rest:true,units:n.units}:{units:n.units,desired:n.offset}));
 }
 const last=draft.at(-1);if(!native||bars>4){const n=last.filter(n=>!n.rest).at(-1);n.desired=0}
 const voiced=voicePhrase(draft,candidates,root,kind,style,'mix',rng,native?4:0);
 return {root,sig,measures:enrichChromatic(applyTies(voiced,mode),root,sig,kind,style,'mix',rhythm,chromaticMode,rng,octaves,native?4:0),style,feel:mode,credit:def.credit+' ／ 原旋律の音程関係を優先した変奏'};
}
const MELODY_BANK={"swing":["r:1 7:1 10:2 7:1 6:1 5:2","3:2 5:1 6:1 7:1 r:1 10:1 7:1","10:1 7:2 5:1 3:2 r:1 5:1","0:3 3:1 5:1 7:1 10:2","12:1 10:1 7:1 5:1 6:2 7:2","5:1 3:2 0:1 r:2 3:1 5:1","7:2 r:1 7:1 6:1 5:1 3:2","3:1 5:1 7:2 5:1 3:1 0:2"],"bebop":["7:1 9:1 10:1 11:1 12:1 10:1 9:1 7:1","0:1 4:1 7:1 10:1 9:1 7:1 5:1 2:1","10:.5 9:.5 8:.5 7:.5 4:1 5:1 6:1 7:1 9:2","2:1 5:1 9:1 12:1 11:1 10:1 7:1 4:1","7:2 r:1 9:1 10:1 9:1 7:1 5:1","12:1 9:1 7:1 5:1 4:1 2:1 1:1 0:1","4:1 7:1 9:1 10:1 7:1 5:1 4:1 2:1","r:1 5:1 7:1 8:1 9:1 10:1 9:1 7:1"],"blues":["0:2 3:1 5:1 6:1 7:3","r:1 7:1 7:2 10:1 7:1 5:2","12:2 10:1 7:1 6:2 5:2","3:1 5:2 3:1 0:2 r:2","5:1 6:1 7:2 7:1 5:1 3:2","7:3 10:1 7:2 r:2","r:2 0:1 3:1 5:2 6:1 5:1","10:1 7:1 5:2 3:2 0:2"],"rag":["0:1 4:2 7:1 4:1 5:2 7:1","r:1 9:1 7:2 5:1 4:1 2:2","4:2 7:1 9:2 7:1 4:2","7:1 12:2 9:1 7:1 4:2 5:1","2:1 5:2 7:1 5:1 2:2 4:1","9:2 9:1 7:1 5:2 4:2","r:1 4:2 2:1 4:1 7:2 9:1","7:1 5:1 4:1 2:1 0:4"],"latin":["r:1 4:2 7:1 5:2 4:2","7:1 9:2 7:1 r:1 5:1 4:2","0:3 4:3 7:2","5:2 r:1 7:2 9:1 7:2","9:1 7:1 5:2 4:1 5:1 7:2","r:1 2:1 4:2 5:1 7:2 5:1","4:2 4:1 5:2 7:1 9:2","7:1 5:2 2:1 0:4"],"march":["0:3 7:1 7:2 4:2","5:1.5 7:.5 9:2 7:3 5:1","0:2 4:2 7:2 12:2","12:3 11:1 9:2 7:2","4:1.5 4:.5 5:2 7:2 5:2","7:2 4:2 0:2 2:2","5:3 4:1 2:2 7:2","4:2 2:2 0:4"],"baroque":["0:.5 2:.5 4:.5 5:.5 7:.5 5:.5 4:.5 2:.5 4:.5 5:.5 7:.5 9:.5 7:.5 5:.5 4:.5 2:.5","0:1 4:1 7:1 4:1 2:1 5:1 9:1 5:1","7:1 5:1 4:1 5:1 4:1 2:1 0:1 2:1","4:1 7:1 12:1 7:1 5:1 9:1 12:1 9:1","9:.5 7:.5 5:.5 4:.5 5:1 7:1 4:.5 2:.5 0:.5 2:.5 4:2","2:1 4:1 5:1 2:1 4:1 5:1 7:1 4:1","12:1 11:1 9:1 7:1 5:1 4:1 2:1 0:1","5:1 7:1 4:1 2:1 0:4"],"lyrical":["7:4 9:2 7:2","4:3 5:1 7:4","12:2 11:2 9:3 7:1","2:2 4:2 5:2 7:2","9:4 7:3 5:1","4:2 7:4 5:2","r:2 4:2 5:4","5:3 4:1 2:2 0:2"],"folk":["0:2 1:1 5:1 7:4","5:2 7:2 8:3 7:1","12:2 8:2 7:4","r:2 1:2 5:2 1:2","7:1 8:1 7:2 5:2 1:2","5:4 1:2 0:2","8:2 7:1 5:1 1:2 5:2","7:2 5:2 1:2 0:2"],"free":["7:2 9:1 7:1 5:2 4:2","0:1 4:1 7:2 5:1 2:1 4:2","12:2 9:2 7:2 4:2","2:1 4:2 5:1 4:1 2:1 0:2","4:3 2:1 5:2 7:2","r:1 5:1 7:2 9:1 7:1 5:2","0:2 7:2 4:2 9:2","9:1 7:1 5:1 4:1 2:2 0:2","0:1 2:1 4:1 5:1 7:1 9:1 11:1 12:1","7:1 4:1 2:1 0:1 r:2 2:1 4:1","5:4 7:1 9:1 12:2","10:1 7:2 5:1 3:2 0:2"],"fanfare":["0:1 0:1 7:2 12:4","7:3 7:1 4:2 7:2","12:2 7:1 4:1 7:2 0:2","0:2 4:1 7:1 12:2 7:2","4:1.5 4:.5 7:2 12:4","7:2 r:2 7:2 4:2","12:1 12:1 7:2 4:2 7:2","4:2 7:2 0:4"],"ballad":["r:2 4:2 7:4","9:3 7:1 5:4","4:4 2:2 4:2","7:2 9:2 12:4","12:3 9:1 7:4","5:4 4:2 2:2","0:2 2:2 4:4","7:3 5:1 4:2 0:2"],"funk":["r:.5 0:.5 0:1 r:1 3:1 5:.5 7:.5 r:1 5:2","0:1 r:1 3:.5 5:.5 7:1 r:1 7:1 5:2","7:.5 7:.5 r:1 10:1 7:1 r:.5 5:.5 3:1 0:2","r:1 5:.5 6:.5 7:2 r:1 7:1 10:1 7:1","3:1 0:.5 3:.5 r:1 5:1 7:1 r:1 5:2","0:.5 r:.5 3:.5 5:.5 7:2 r:1 10:1 7:2","10:1 7:.5 5:.5 3:2 r:1 5:1 0:2","r:1 7:1 5:2 3:1 0:3"],"tango":["0:3 3:1 7:2 5:2","r:1 7:1 8:1 7:1 5:2 3:2","12:1 11:1 8:1 7:1 5:4","3:2 5:1 7:2 8:1 7:2","0:1 0:1 3:2 5:2 7:2","8:3 7:1 5:2 3:2","7:2 r:1 5:1 3:3 2:1","5:1 3:1 2:2 0:4"],"celtic":["0:1 2:1 4:1 7:1 4:1 2:1 0:2","7:1 7:1 9:1 7:1 4:1 2:1 4:2","12:1 9:1 7:1 9:1 7:1 4:1 2:2","4:1 7:1 9:1 12:1 9:1 7:1 4:2","2:1 4:1 2:1 0:1 2:1 4:1 7:2","9:1 7:1 4:2 2:1 4:1 7:2","7:1 9:1 12:2 9:1 7:1 4:2","4:1 2:1 0:2 0:4"],"modal":["0:4 6:2 7:2","11:2 9:1 7:1 6:4","r:2 2:1 4:1 6:2 9:2","12:4 11:2 6:2","4:1 6:1 7:2 11:2 9:2","2:2 6:2 4:2 0:2","7:3 6:1 4:2 2:2","6:2 4:2 2:2 0:2"]};
const FORMS={
 aaba:{name:'AABA（主題・対比・回帰）',order:[0,0,1,0]},
 abac:{name:'ABAC（問い・答え・変化）',order:[0,1,0,2]},
 abba:{name:'ABBA（対比と回帰）',order:[0,1,1,0]},
 call:{name:'コール＆レスポンス',order:[0,1,0,1]},
 chain:{name:'連続展開',order:[0,1,2,3]},
 riff:{name:'リフと変奏',order:[0,0,0,1]},
 sequence:{name:'模進・展開',order:[0,1,2,0]}
};
const STYLE_FORMS={swing:['aaba','call','abac'],bebop:['chain','aaba','sequence'],blues:['riff','call','abac'],rag:['abba','aaba','sequence'],latin:['call','riff','abac'],march:['aaba','abba','call'],baroque:['sequence','chain','abac'],lyrical:['abac','aaba','abba'],folk:['call','abac','chain'],fanfare:['call','riff','aaba'],ballad:['aaba','abac','abba'],funk:['riff','call','abba'],tango:['abac','call','abba'],celtic:['aaba','sequence','abba'],modal:['chain','abac','sequence']};
function decodeMelody(raw){return raw.split(' ').map(token=>{const [p,d]=token.split(':');return {offset:p==='r'?null:Number(p),units:d==='t'?2/3:Number(d)}})}
function makeExercise(concert,trans,oct,kind,bars,pattern,rhythm,rng=Math.random,octaves=1,style='free',requestedForm='auto',chromaticMode='auto'){
 const def=STYLES[style]||STYLES.free;
 if(def.theme)return makeTheme(concert,trans,oct,kind,bars,rhythm,rng,octaves,style,chromaticMode);
 const feel=resolvedRhythm(style,rhythm),bank=RHYTHMS[feel]||RHYTHMS.mix,{root,sig,notes:full}=makeScale(concert,trans,oct,kind,'up');
 const notes=full.filter(n=>n.midi<=root.midi+octaves*12),pick=a=>a[Math.min(a.length-1,Math.floor(rng()*a.length))];
 const formKey=FORMS[requestedForm]?requestedForm:pick(STYLE_FORMS[style]||Object.keys(FORMS)),form=FORMS[formKey],raw=MELODY_BANK[style]||MELODY_BANK.free;
 const models=raw.map(decodeMelody),size=bars/4,sections=new Map(),draft=[],native=rhythm==='auto';
 let prev=null,used=new Set();
 const register=(model,shift)=>model.map(n=>({...n,offset:n.offset===null?null:n.offset+shift}));
 const bounds=model=>{const p=model.filter(n=>n.offset!==null).map(n=>n.offset);return {first:p[0],last:p.at(-1),low:Math.min(...p),high:Math.max(...p),count:p.length}};
 // Select neighbouring motifs as a phrase. Penalize register discontinuity, prefer
 // contour continuity, and avoid octave folding individual notes.
 function selectModel(b,identity,sub){
  const harm=harmonicPlan(kind,style,b,bars),candidates=[];
  for(let id=0;id<models.length;id++)for(const shift of octaves===2?[0,12]:[0]){
   const model=register(models[id],shift),v=bounds(model);if(v.low<0||v.high>octaves*12)continue;
   let cost=(used.has(id)?3.2:0)+rng()*2.8;
   if(prev!==null){const jump=Math.abs(v.first-prev);cost+=Math.max(0,jump-3)*1.1+(jump>7?4:0)}
   if(!harm.first.includes(mod(v.first,12)))cost+=.45;
   if(sub===size-1&&!harm.landing.includes(mod(v.last,12)))cost+=1.4;
   if(octaves===2&&identity===1&&v.high<12)cost+=1.1;
   if(b===bars-1)cost+=Math.max(0,Math.abs(v.last)-4)*.5;
   candidates.push({model,id,cost});
  }
  candidates.sort((a,b)=>a.cost-b.cost);const selected=candidates[0];used.add(selected.id);return selected.model;
 }
 for(let b=0;b<bars;b++){
  const part=Math.floor(b/size),sub=b%size,identity=form.order[part],key=identity+'|'+sub,repeat=sections.has(key);
  const model=repeat?sections.get(key):selectModel(b,identity,sub);if(!repeat)sections.set(key,model);
  let phraseModel=model.map(n=>({...n}));
  // Sequence by whole scale-degree movement rather than chromatic octave wrapping.
  if(formKey==='sequence'&&part>0){
   const p=phraseModel.filter(n=>n.offset!==null);
   const shift=part%2?2:-2;
   if(p.every(n=>n.offset+shift>=0&&n.offset+shift<=octaves*12))phraseModel=register(phraseModel,shift);
  }
  let slots=native?phraseModel.map(n=>({...n,rest:n.offset===null})):reshapeMotif(phraseModel,pick(b===bars-1?bank.cadence:sub===size-1?bank.answer:bank.motif),notes,root);
  // Do not force the same midpoint rest or cadence on every genre. Add a small
  // breathing space only at an actual section boundary, without deleting a long note.
  if(sub===size-1&&b<bars-1&&slots.length>=5&&!slots.some(n=>n.rest)&&rng()<.45){
   const tail=slots.at(-1);if(tail.units===2){tail.units=1;slots.push({rest:true,offset:null,units:1})}
  }
  const final=b===bars-1;
  if(final){
   const tone=slots.filter(n=>!n.rest).at(-1),target=nearestOffset(notes,root,tone.offset);
   // End at the closest tonic octave, and prepare it with a nearby scale degree.
   const tonics=[0,12,...(octaves===2?[24]:[])],tonic=tonics.reduce((a,x)=>Math.abs(x-target)<Math.abs(a-target)?x:a,0);
   tone.offset=tonic;
   const sounding=slots.filter(n=>!n.rest),pen=sounding.at(-2);
   if(pen&&Math.abs(pen.offset-tonic)>4){const near=notes.map(n=>n.midi-root.midi).filter(x=>Math.abs(x-tonic)<=3&&x!==tonic);if(near.length)pen.offset=near.reduce((a,x)=>Math.abs(x-pen.offset)<Math.abs(a-pen.offset)?x:a,near[0])}
  }
  const voicedTargets=slots.map(n=>n.rest||n.offset===null?{rest:true,units:n.units}:{units:n.units,desired:n.offset});
  prev=voicedTargets.filter(n=>!n.rest).at(-1).desired;draft.push(voicedTargets);
 }
 const voiced=voicePhrase(draft,notes,root,kind,style,pattern,rng);
 return {root,sig,measures:enrichChromatic(applyTies(voiced,feel,pattern),root,sig,kind,style,pattern,rhythm,chromaticMode,rng,octaves),style,feel,credit:'曲の構成：'+form.name+' ／ フレーズの接続・跳躍後の動き・長い音・終止を考慮',form:formKey};
}


let excerptLibrary=null,excerptLoading=null,selectedExcerpt=null,lastExcerptFilter='',seenExcerpts=new Set();
const GROUP_NAMES={song:'歌曲・ロマン派',classical:'クラシック・弦楽四重奏',early:'初期ポピュラー・ラグタイム'};
function transposeExcerpt(entry,from,bars,concert,trans,oct,octaves){
 const rows=entry.bars.slice(from,from+bars),flat=rows.flat(),pitches=flat.filter(n=>n[0]!==null);
 if(rows.length!==bars||!pitches.length)return null;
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
const seenWorks=new Set();
function selectRealExcerpt(data,group,meter,bars,concert,trans,oct,octaves,pattern,rng=Math.random,previous=null,workFilter='all'){
 const byWork=new Map();
 for(const entry of data.entries){
  if(group!=='all'&&entry.group!==group||meter!=='all'&&entry.meter.join('/')!==meter||workFilter!=='all'&&entry.source!==workFilter)continue;
  for(let from=0;from<=entry.bars.length-bars;from++){
   const flat=entry.bars.slice(from,from+bars).flat(),notes=flat.filter(n=>n[0]!==null);
   if(notes.length<4||Math.max(...notes.map(n=>n[0]))-Math.min(...notes.map(n=>n[0]))>12*octaves||(flat[0][3]&1)||(flat.at(-1)[3]&2))continue;
   const attacks=notes.filter(n=>!(n[3]&1)),steps=attacks.slice(1).map((n,i)=>Math.abs(n[0]-attacks[i][0]));
   if(pattern==='step'&&steps.some(x=>x>2)||pattern==='leap'&&!steps.some(x=>x>=5))continue;
   const id=entry.source+'|'+(entry.start+from)+'|'+bars,option={id,entry,from,quality:(flat.at(-1)[0]===null?2:flat.at(-1)[2]>=12?1:0)+(from===0?1:0)};
   if(previous===id){const value=transposeExcerpt(entry,from,bars,concert,trans,oct,octaves);if(value)return {...value,id}}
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
    if(!value)continue;
    seenWorks.add(work);seenExcerpts.add(chosen.id);return {...value,id:chosen.id};
   }
  }
 }
 throw Error('条件に合う原曲フレーズがありません。小節数・音域・音の動きを変えてください。');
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
 if(!excerptLoading)excerptLoading=Promise.all(['seed.json','library.json'].map(name=>fetch('assets/score-library/'+name,{cache:'no-cache'}).then(r=>r.ok?r.json():null).catch(()=>null))).then(models=>{
  const entries=new Map();
  // The full library supersedes bundled entries of the same source; seed is fallback only.
  const expanded=Array.isArray(models[1]?.entries)?new Set(models[1].entries.map(e=>e.source)):new Set();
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
let current=null,nodes=[],playGeneration=0,playRaf=0,playing=false,resizeTimer=0;
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const el=(name,attrs)=>'<'+name+' '+Object.entries(attrs).map(([k,v])=>k+'="'+esc(v)+'"').join(' ')+'/>';
const line=(x1,y1,x2,y2,width=1)=>el('line',{x1,y1,x2,y2,stroke:'currentColor','stroke-width':width});
function textAt(x,y,value,size=18,extra=''){return '<text x="'+x+'" y="'+y+'" font-size="'+size+'" fill="currentColor" '+extra+'>'+esc(value)+'</text>'}
function settings(){return {concert:+$s('scoreKey').value,trans:$s('scoreTrans').value,oct:+$s('scoreOct').value,kind:$s('scoreScale').value,clef:$s('scoreClef').value}}
function rebuild(){
 stopScore();const mode=$s('scoreMode').value,corpus=mode==='corpus',practice=mode!=='scale',style=$s('scoreStyle').value||'free',theme=practice&&!corpus&&STYLES[style]?.theme;
 $s('scoreScale').disabled=!!theme||corpus;$s('scorePattern').disabled=!!theme;$s('scoreForm').disabled=!!theme||corpus;
 $s('scoreStyle').disabled=corpus;$s('scoreRhythm').disabled=corpus;$s('scoreChromatic').disabled=corpus;for(const id of ['scoreStyle','scoreRhythm','scoreForm','scoreChromatic'])$s(id).parentElement.hidden=corpus;
 $s('scoreCorpusControls').hidden=!corpus;$s('scoreExerciseControls').hidden=!practice;$s('scoreDirectionWrap').hidden=practice;
 if(theme)$s('scoreScale').value=STYLES[style].scale;
 
 const v=settings();$s('scoreStatus').textContent='';
 $s('scoreGenerate').textContent=corpus?'別の原曲フレーズを選ぶ':'新しい練習譜を生成';$s('scoreSourceLink').hidden=true;
 if(corpus&&!excerptLibrary){
  current=null;$s('scorePaper').innerHTML='';$s('scoreCaption').textContent='実曲フレーズ集';$s('scoreNotes').textContent='';$s('scoreFormula').textContent='';
  $s('scoreCorpusStatus').textContent='原曲データを確認中…';
  loadExcerptLibrary().then(()=>{if($s('scoreMode').value==='corpus')rebuild()}).catch(()=>{if($s('scoreMode').value==='corpus')$s('scoreStatus').textContent='原曲データが取得できません。生成曲で代替はしません。'});return;
 }
 let result;
 try{
 if(corpus){
  const group=$s('scoreCorpusGroup').value,meter=$s('scoreCorpusMeter').value||'all',work=$s('scoreCorpusWork').value||'all',bars=+$s('scoreBars').value,range=+$s('scoreRange').value,pattern=$s('scorePattern').value,filter=[group,meter,work,bars,range,pattern].join('|');
  if(filter!==lastExcerptFilter){selectedExcerpt=null;lastExcerptFilter=filter;}
  result=selectRealExcerpt(excerptLibrary,group,meter,bars,v.concert,v.trans,v.oct,range,pattern,Math.random,selectedExcerpt,work);
  selectedExcerpt=result.id;$s('scoreScale').value=result.kind;v.kind=result.kind;
  const link=$s('scoreSourceLink');link.href=result.entry.source;link.textContent='原曲・出典を開く（'+result.entry.license+'）';link.hidden=false;
 }else result=practice?makeExercise(v.concert,v.trans,v.oct,v.kind,+$s('scoreBars').value,$s('scorePattern').value,$s('scoreRhythm').value,Math.random,+$s('scoreRange').value,style,$s('scoreForm').value,$s('scoreChromatic').value||'auto'):makeScale(v.concert,v.trans,v.oct,v.kind,$s('scoreDirection').value);
 }catch(e){current=null;$s('scorePaper').innerHTML='';$s('scoreStatus').textContent=e.message;return}
 current={...v,...result,measures:practice?result.measures:scaleMeasures(result.notes),practice};$s('scoreCaption').textContent=(corpus&&!result.entry.modeKnown?'調号基準（長短未指定）':SCALES[v.kind][0])+' ／ 実音 '+label(KEYS[v.concert])+' → 記譜 '+label(result.root.key)+' ／ '+(corpus?'原曲抜粋 '+result.meter.join('/'):practice?STYLES[style].name+' ／ '+(result.feel==='theme'?'主題・変奏':RHYTHMS[result.feel]?.name||'練習譜'):'2オクターブ')+' ／ '+(v.clef==='treble'?'ト音':'ヘ音')+'記号';
 const scaleDegrees={blues:'1 – ♭3 – 4 – ♭5 – 5 – ♭7',majorBlues:'1 – 2 – ♭3 – 3 – 5 – 6',blueAltered:'1 – 2 – ♭3 – 4 – ♭5 – 6 – ♭7',blueAdded:'1 – 2 – ♭3 – 3 – 4 – ♭5 – 5 – 6 – ♭7 – 7'};const degreeText=scaleDegrees[v.kind];
 $s('scoreFormula').textContent=degreeText?'構成音：'+degreeText+'（12平均律での練習用表記）':'';
 $s('scoreNotes').textContent=practice?(result.credit||'生成練習譜')+(result.feel==='swing'?' ／ 8分音符はスウィングで再生。':'')+(GROOVES.has(result.feel)?' ／ タイ '+result.measures.flat().filter(n=>n.tieOut).length+' 箇所（タイは再発音しません）。':''):result.notes.map(n=>n.name).join(' – ');
 renderScore();
}
function renderScore(){
 if(!current)return;const host=$s('scorePaper');if(!host.clientWidth)return;const {clef,sig,measures}=current,meter=current.meter||[4,4],barUnits=8*meter[0]/meter[1],bottom=clef==='treble'?4*7+2:2*7+4,dense=measures.some(b=>b.length>10),per=host.clientWidth>=530&&!dense?2:1,W=per===2?760:dense?600:400,step=5.3;host.classList.toggle('score-dense',dense);
 let serial=0,markup='';
 const sharpOrder=[3,0,4,1,5,2,6],flatOrder=[6,2,5,1,4,0,3],sharpPositions=clef==='treble'?[8,5,9,6,3,7,4]:[6,3,7,4,1,5,2],flatPositions=clef==='treble'?[4,7,3,6,2,5,1]:[2,5,1,4,0,3,6];
 const signatureItems=(sig.some(x=>x>0)?sharpOrder:flatOrder).map((l,i)=>({a:sig[l],pos:(sig[l]>0?sharpPositions:flatPositions)[i]})).filter(x=>x.a);
 for(let r=0;r<measures.length;r+=per){const bars=measures.slice(r,r+per).map(m=>planAccidentals(m,sig)),d=bars.flat().filter(n=>!n.rest).map(n=>n.d-bottom),hi=Math.max(8,...d),lo=Math.min(0,...d),Y=40+(hi+5)*step,H=Y-lo*step+42,y=p=>Y-p*step;
 let m='';for(let p=0;p<=8;p+=2)m+=line(8,y(p),W-8,y(p),.8);
 m+=clefMarkup(clef,12,y(clef==='treble'?2:6),step).replaceAll('#ecd79e','currentColor');
 let sx=42;for(const item of signatureItems){m+=textAt(sx,y(item.pos)+5,accText(item.a),18,'text-anchor="middle"');sx+=12}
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
for(const id of ['scoreMode','scoreKey','scoreTrans','scoreOct','scoreScale','scoreDirection','scoreBars','scorePattern','scoreRhythm','scoreRange','scoreForm','scoreChromatic','scoreCorpusWork'])$s(id).addEventListener('change',rebuild);
for(const id of ['scoreCorpusGroup','scoreCorpusMeter'])$s(id).addEventListener('change',()=>{updateWorkChoices();rebuild()});
$s('scoreForm').innerHTML='<option value="auto">おまかせ（毎回変化）</option>'+Object.entries(FORMS).map(([k,v])=>'<option value="'+k+'">'+esc(v.name)+'</option>').join('');
$s('scoreStyle').innerHTML='<optgroup label="オリジナルの様式">'+Object.entries(STYLES).filter(([k,v])=>!v.theme).map(([k,v])=>'<option value="'+k+'">'+esc(v.name)+'</option>').join('')+'</optgroup><optgroup label="名曲のモチーフ・変奏">'+Object.entries(STYLES).filter(([k,v])=>v.theme).map(([k,v])=>'<option value="'+k+'">'+esc(v.name)+'</option>').join('')+'</optgroup>';
$s('scoreStyle').addEventListener('change',()=>{const style=STYLES[$s('scoreStyle').value];if(style.scale)$s('scoreScale').value=style.scale;rebuild()});
$s('scoreClef').addEventListener('change',()=>{$s('scoreOct').value=$s('scoreClef').value==='treble'?'4':'2';rebuild()});
$s('scoreGenerate').onclick=()=>{selectedExcerpt=null;rebuild()};$s('scorePlay').onclick=playScore;$s('scoreStop').onclick=stopScore;$s('scorePrint').onclick=()=>{stopScore();window.print()};
document.querySelectorAll('nav button').forEach(b=>b.addEventListener('click',()=>{if(b.dataset.tab==='score'){if(!current)rebuild();else renderScore()}else stopScore()}));
window.addEventListener('resize',()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>{if(activeTab==='score'){stopScore();renderScore()}},120)});
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopScore()});window.addEventListener('pagehide',stopScore);
rebuild();

})();
