import {tr} from './i18n.ts';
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

export function scaleId(root:number,name:string,octaves:number,direction:string,segment?:Segment){
  // Earlier versions stored scale names in German. Keep those record IDs stable.
  const base=[root,legacyScaleIds[name]??name,octaves,direction].join('-');
  return segment ? [base,'part',segment.first,segment.last,segment.passes].join('-') : base;
}

export function bestVariant(storage:Pick<Storage,'getItem'|'setItem'>,root:number,name:string){
  let best={bpm:0,octaves:1,direction:'both'};
  for(const octaves of [1,2]) for(const direction of ['both','up','down']){
    const bpm=scaleBest(storage,scaleId(root,name,octaves,direction));
    if(bpm>best.bpm) best={bpm,octaves,direction};
  }
  return best;
}

function scalePosition(root:number,n:number){
  const strings=[24,19,15,10,5,0];
  const i=strings.findIndex(open=>open<=n);
  return {string:i+1,fret:(root+8)%12+n-strings[i]};
}

export function scalePattern(root:number,name:string,octaves:number){
  const steps=scales.get(name)!;
  const full=octaves===2?[...steps,...steps.map(n=>n+12),24]:[...steps,12];
  return full.map(n=>{
    const p=scalePosition(root,n);
    return String(p.string)+p.fret;
  });
}

export function scaleTex(root:number, name:string, octaves:number, direction:string, bpm:number, segment?:Segment){
  const steps=scales.get(name)!;
  const full=octaves===2 ? [...steps,...steps.map(n=>n+12),24] : [...steps,12];
  const phrase=segment ? full.slice(segment.first-1,segment.last) : full;
  if(direction==='down') phrase.reverse();
  if(direction==='both') phrase.push(...phrase.slice(0,-1).reverse());
  const notes=phrase.slice();
  // Share the turning note between consecutive passes.
  for(let i=1;i<(segment?.passes??1);i++) notes.push(...phrase.slice(direction==='both'?1:0));
  // Keep the entire pattern within five frets of the sixth-string root.
  const beats=notes.map(n=>{
    const p=scalePosition(root,n);
    return p.fret+'.'+p.string+'.4';
  });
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
