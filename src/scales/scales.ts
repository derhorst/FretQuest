import {tr} from '../i18n/i18n.ts';
export const roots = ['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'];
export const scales = new Map([
  ['Major',[0,2,4,5,7,9,11]],
  ['Natural minor',[0,2,3,5,7,8,10]],
  ['Harmonic minor',[0,2,3,5,7,8,11]],
  ['Major pentatonic',[0,2,4,7,9]],
  ['Minor pentatonic',[0,3,5,7,10]],
  ['Minor blues',[0,3,5,6,7,10]],
  ['Dorian',[0,2,3,5,7,9,10]],
  ['Phrygian',[0,1,3,5,7,8,10]],
  ['Lydian',[0,2,4,6,7,9,11]],
  ['Mixolydian',[0,2,4,5,7,9,10]],
  ['Locrian',[0,1,3,5,6,8,10]]
]);

// Stable IDs from the original release are independent of UI translations.
const legacyScaleIds:Readonly<Record<string,string>> = {
  "Major": "Dur",
  "Natural minor": "Natürliches Moll",
  "Harmonic minor": "Harmonisches Moll",
  "Major pentatonic": "Dur-Pentatonik",
  "Minor pentatonic": "Moll-Pentatonik",
  "Minor blues": "Moll-Blues",
  "Dorian": "Dorisch",
  "Phrygian": "Phrygisch",
  "Lydian": "Lydisch",
  "Mixolydian": "Mixolydisch",
  "Locrian": "Lokrisch"
};

export type Segment = { first:number; last:number; passes:number };

export function scaleId(root:number,name:string,octaves:number,direction:string,segment?:Segment,box?:number){
  // Earlier versions stored scale names in German. Keep those record IDs stable.
  const base=[root,legacyScaleIds[name]??name,box?'box'+box:octaves,direction].join('-');
  return segment ? [base,'part',segment.first,segment.last,segment.passes].join('-') : base;
}

export function bestVariant(storage:Pick<Storage,'getItem'|'setItem'>,root:number,name:string){
  let best:{bpm:number;octaves:number;direction:string;box?:number}={bpm:0,octaves:1,direction:'both'};
  for(const octaves of [1,2]) for(const direction of ['both','up','down']){
    const bpm=scaleBest(storage,scaleId(root,name,octaves,direction));
    if(bpm>best.bpm) best={bpm,octaves,direction};
  }
  for(const box of positionsFor(name)) for(const direction of ['both','up','down']){
    const bpm=scaleBest(storage,scaleId(root,name,1,direction,undefined,box));
    if(bpm>best.bpm)best={bpm,octaves:1,direction,box};
  }
  return best;
}

function scalePosition(root:number,n:number){
  const strings=[24,19,15,10,5,0];
  const i=strings.findIndex(open=>open<=n);
  return {string:i+1,fret:(root+8)%12+n-strings[i]};
}

export const boxesFor=(name:string)=>name==='Major'||name==='Minor pentatonic'?[1,2,3,4,5]:[];
export const positionsFor=(name:string)=>boxesFor(name).length?[1,2,3,4,5,6,7,8,9]:[];
export const boxLabel=(name:string,box:number)=>box>5?tr('Pattern ')+(box-5)+' → '+(box-4):name==='Major'
  ?tr('Pattern '+box+' · '+'EDCAG'[box-1]+' shape'):tr('Pattern ')+box;
const tuning=[64,59,55,50,45,40];
const pitch=(step:string)=>tuning[Number(step[0])-1]+Number(step.slice(1));

export function positionNotes(root:number,name:string,low:number,high:number){
  const pitches=new Map<number,string>();
  for(let string=6;string>=1;string--){
    let count=0;
    for(let fret=low;fret<=high;fret++){
      const midi=tuning[string-1]+fret;
      if(!scales.get(name)!.includes((midi-root)%12))continue;
      pitches.set(midi,String(string)+fret);
      if(name==='Minor pentatonic'&&++count===2)break;
    }
  }
  return [...pitches].sort(([a],[b])=>a-b).map(([,step])=>step);
}

export function rootTrip(notes:string[],root:number){
  const start=notes.findIndex(step=>pitch(step)%12===root);
  return [...notes.slice(start),...notes.slice(0,-1).reverse(),...notes.slice(1,start+1)];
}

export function scalePattern(root:number,name:string,octaves:number,box?:number):string[]{
  if(box&&box>5&&box<=9&&boxesFor(name).length){
    const first=scalePattern(root,name,octaves,box-5);
    const second=scalePattern(root,name,octaves,box-4);
    // Keep neighboring positions in the same register, even across fret 12.
    const wrap=pitch(second[0])<pitch(first[0]);
    const higher=wrap?second.map(s=>s[0]+String(Number(s.slice(1))+12)):second;
    const tonic=first.find(s=>pitch(s)%12===root)!;
    const pivot=pitch(tonic)+12;
    return [...first.filter(s=>pitch(s)<pivot),...higher.filter(s=>pitch(s)>=pivot)];
  }
  if(box&&boxesFor(name).includes(box)){
    // Transpose each position as a unit, wrapping by octaves at the nut.
    const major=name==='Major';
    const offset=(major?[-1,1,4,6,9]:[0,2,4,7,9])[box-1];
    let low=(root+8)%12+offset;
    if(low<0)low+=12;
    if(low>13)low-=12;
    return positionNotes(root,name,low,low+(major?[3,4,3,4,4][box-1]:4));
  }
  const steps=scales.get(name)!;
  const full=octaves===2?[...steps,...steps.map(n=>n+12),24]:[...steps,12];
  return full.map(n=>{
    const p=scalePosition(root,n);
    return String(p.string)+p.fret;
  });
}

export function scaleTex(root:number, name:string, octaves:number, direction:string, bpm:number, segment?:Segment,box?:number){
  const full=scalePattern(root,name,octaves,box);
  const phrase=segment ? full.slice(segment.first-1,segment.last) : full;
  if(direction==='down') phrase.reverse();
  const notes=direction!=='both'?phrase.slice()
    :box&&!segment?rootTrip(full,root):[...phrase,...phrase.slice(0,-1).reverse()];
  const pass=notes.slice(direction==='both'?1:0);
  for(let i=1;i<(segment?.passes??1);i++) notes.push(...pass);
  const beats=notes.map(step=>step.slice(1)+'.'+step[0]+'.4');
  while(beats.length%4) beats.push('r.4');
  return `\\title "${roots[root]} · ${tr(name)}" \\tempo ${bpm}
\\track "${tr('Guitar')}" \\staff{tabs} \\tuning (E4 B3 G3 D3 A2 E2)
${beats.map((beat,i)=>beat+(i%4===3?' |':'')).join(' ')}`;
}

type RoundStats = {onTime:number; extra:number};

export function perfectScale(expected:number, stats:RoundStats){
  return expected>0 && stats.onTime===expected && stats.extra===0;
}

export function nextScaleRound(bpm:number, clean:number, expected:number, stats:RoundStats, goal=160, step=5){
  const streak=perfectScale(expected,stats) ? clean+1 : 0;
  if(streak<2) return {bpm,clean:streak,done:false};
  return {bpm:Math.min(goal,bpm+step),clean:0,done:bpm>=goal};
}

export function scaleBest(storage: Pick<Storage,'getItem'|'setItem'>, exercise:string, bpm=0){
  const key='guitar-detect.scale-best.v1.'+exercise;
  const previous=Number(storage.getItem(key)) || 0;
  if(bpm>previous) storage.setItem(key,String(bpm));
  return Math.max(previous,bpm);
}
