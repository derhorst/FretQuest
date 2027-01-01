import * as at from '@coderline/alphatab';
import {buildScore,chordFrets,fretTab} from '../notation/text-score.ts';
import {targetsFor} from '../notation/score.ts';
import {tr} from '../i18n/i18n.ts';

// Positions are in 32nd notes. The next attack (or a rest) ends the current one.
// Frets run from the low string to the high string. -1 mutes a string.
export type Hit={at:number;frets:number[];chord?:string;words?:string};
export type Part={name:string;bars:Hit[][]};
export type Arrangement={
  version:1;title:string;artist:string;tempo:number;capo:number;tuning:number[];meter:string;
  parts:Part[];order:number[];
};
export const meters=['2/4','3/4','4/4','5/4','6/8','7/8','9/8','12/8'];
export const standard=[40,45,50,55,59,64];
export const names=['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
export const units=(meter:string)=>{const [n,d]=meter.split('/').map(Number);return n*32/d;};
export const barCount=(a:Arrangement)=>a.order.reduce((n,i)=>n+a.parts[i].bars.length,0);
export const emptyFrets=()=>Array<number>(6).fill(-1);
export function create():Arrangement{
  return {version:1,title:'',artist:'',tempo:90,capo:0,tuning:standard.slice(),meter:'4/4',
    parts:[{name:tr('Intro'),bars:[[]]}],order:[0]};
}
const int=(n:number,min:number,max:number)=>Number.isInteger(n)&&n>=min&&n<=max;
const label=(s:string,max=200)=>typeof s==='string'&&s.length<=max;
export function validateArrangement(a:Arrangement){
  const bad=()=>{throw Error(tr('Invalid arrangement.'));};
  if(a?.version!==1||!label(a.title)||!label(a.artist)||!int(a.tempo,20,400)||!int(a.capo,0,24)||
    !meters.includes(a.meter)||!Array.isArray(a.tuning)||a.tuning.length!==6||!a.tuning.every(n=>int(n,20,78))||
    !Array.isArray(a.parts)||!int(a.parts.length,1,1000)||!Array.isArray(a.order)||!int(a.order.length,1,1000)||
    a.order.some(i=>!int(i,0,a.parts.length-1))||new Set(a.order).size!==a.parts.length)bad();
  let total=0;
  for(const i of a.order){
    const p=a.parts[i];
    if(!p||!label(p.name,80)||!Array.isArray(p.bars)||!p.bars.length||(total+=p.bars.length)>3000)bad();
    for(const bar of p.bars){
      if(!Array.isArray(bar)||bar.length>units(a.meter))bad();
      let previous=-1;
      for(const h of bar){
        if(!h||!int(h.at,previous+1,units(a.meter)-1)||!Array.isArray(h.frets)||h.frets.length!==6||
          !h.frets.every(n=>int(n,-1,24))||(h.chord!==undefined&&!label(h.chord,32))||
          (h.words!==undefined&&!label(h.words,500)))bad();
        previous=h.at;
      }
    }
  }
  return a;
}
export function renderArrangement(a:Arrangement,settings=new at.Settings()){
  validateArrangement(a);
  const headings=new Map<number,string>();
  let start=0;
  const bars=a.order.flatMap(i=>{
    const p=a.parts[i];
    headings.set(start,p.name);
    start+=p.bars.length;
    return p.bars.map(bar=>bar.map(h=>({at:h.at,tab:fretTab(h.frets),name:h.chord,words:h.words})));
  });
  return buildScore(bars,headings,a,settings);
}
export function decodeArrangement(bytes:Uint8Array){
  if(bytes.length>8000000)throw Error(tr('Arrangement too large.'));
  return validateArrangement(JSON.parse(new TextDecoder().decode(bytes)));
}
export function arrangementFile(a:Arrangement){
  return new File([JSON.stringify(validateArrangement(a))],'arrangement.fretarr',{type:'application/json'});
}

// Import only the selected tab. Preserve the source in the library for lossless playback.
export function editable(score:at.model.Score,index:number){
  const a=create(),staff=score.tracks[index].staves[0];
  const meter=(b:at.model.MasterBar)=>b.timeSignatureNumerator+'/'+b.timeSignatureDenominator;
  a.meter=meter(score.masterBars[0]);
  if(!meters.includes(a.meter)||score.masterBars.some(b=>meter(b)!==a.meter)||staff.tuning.length!==6)
    throw Error(tr('Editing needs a six-string track with a single supported time signature.'));
  a.tuning=staff.tuning.slice().reverse();
  a.capo=staff.capo;
  a.tempo=Math.round(score.tempo);
  a.title=score.title;a.artist=score.artist;
  const bars=score.masterBars.map(()=>[] as Hit[]);
  for(const t of targetsFor(score,index)){
    const i=t.data.voice.bar.index;
    const pos=Math.max(0,Math.min(units(a.meter)-1,Math.round((t.tick-score.masterBars[i].start)/120)));
    if(!t.grip?.length)continue;
    const frets=emptyFrets();
    for(const n of t.grip)frets[n.string]=n.fret;
    const chord=t.data.chord?.name??t.chord;
    if(bars[i].at(-1)?.at===pos)throw Error(tr('This track is too dense for the editor.'));
    bars[i].push({at:pos,frets,chord,words:t.data.text||undefined});
  }
  a.parts=[];
  bars.forEach((bar,i)=>{
    const section=score.masterBars[i].section;
    if(!i||section)a.parts.push({name:section?.text||section?.marker||tr('Part')+' '+(a.parts.length+1),bars:[]});
    a.parts.at(-1)!.bars.push(bar);
  });
  a.order=a.parts.map((_,i)=>i);
  return validateArrangement(a);
}
export function put(bar:Hit[],hit:Hit){
  const i=bar.findIndex(h=>h.at>=hit.at);
  if(i<0)bar.push(hit);
  else bar.splice(i,Number(bar[i].at===hit.at),hit);
}
export function move<T>(items:T[],from:number,to:number){
  if(from!==to&&from>=0&&to>=0&&from<items.length&&to<items.length)items.splice(to,0,items.splice(from,1)[0]);
}
export function removePart(a:Arrangement,index:number){
  if(a.order.length===1)return;
  const [id]=a.order.splice(index,1);
  if(a.order.includes(id))return;
  a.parts.splice(id,1);
  a.order=a.order.map(n=>n>id?n-1:n);
}
export function transpose(a:Arrangement,step:number){
  const shift=(root:string)=>names[(names.indexOf(root[0])+(root[1]==='b'?-1:root[1]==='#'?1:0)+step+12)%12];
  const copy=JSON.parse(JSON.stringify(a)) as Arrangement;
  for(const p of copy.parts)for(const bar of p.bars)for(const h of bar){
    if(h.chord){
      h.chord=h.chord.replace(/(^|\/)([A-G][#b]?)/g,(_,prefix,root)=>prefix+shift(root));
      h.frets=chordFrets(h.chord);
    }else{
      if(h.frets.some(n=>n>=0&&(n+step<0||n+step>24)))throw Error(tr('A note would move outside the fretboard.'));
      h.frets=h.frets.map(n=>n<0?n:n+step);
    }
  }
  return copy;
}

// Reduce extensions and repeated strums. Leave individual notes, rests and
// unfamiliar chord qualities untouched.
export function simplify(a:Arrangement){
  for(const p of a.parts)for(const bar of p.bars){
    let previous='';
    for(let i=0;i<bar.length;i++){
      const h=bar[i];
      const match=h.chord?.match(/^([A-G][#b]?)(min|m)?(?:maj7|add9|7|9|6)?(?:\/[A-G][#b]?)?$/);
      if(!match){previous='';continue;}
      const name=match[1]+(match[2]?'m':'');
      if(previous===name&&!h.words){bar.splice(i--,1);continue;}
      h.chord=previous=name;
      h.frets=chordFrets(name);
    }
  }
}
