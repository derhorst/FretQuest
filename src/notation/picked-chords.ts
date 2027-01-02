import {buildChord,identifyChord} from 'fretted';
import type {ScoreTarget} from './score.ts';

// Use the written fingering. A recording pitch offset changes the microphone
// targets, but a player with a capo still needs to see the same shapes.
function pickedName(group:ScoreTarget[],allowShell=false){
  if(group.length<3)return;
  const strings=new Set(group.flatMap(t=>t.positions?.map(p=>p.string)??[]));
  if(strings.size<3)return;
  const notes=group.flatMap(t=>t.notes);
  const root=notes[0]%12;
  const pcs=new Set(notes.map(n=>(n-root+12)%12));
  const doubledRoot=new Set(notes.filter(n=>n%12===root)).size>=2;
  if(pcs.size===2 && allowShell && group.length>=5){
    // A doubled root and a recurring third can omit the fifth.
    const third=notes.filter(n=>n%12!==root);
    if(third.length<2 || !doubledRoot)return;
    const distance=(third[0]-root+12)%12;
    if(distance===3 || distance===4)return buildChord(root,distance===3?'m':'').name;
  }
  if(pcs.size<3 || pcs.size>4)return;
  if(pcs.size===3 && doubledRoot && (pcs.has(10)||pcs.has(11)) && (pcs.has(3)||pcs.has(4))){
    const quality=pcs.has(3)?(pcs.has(10)?'m7':'mMaj7'):(pcs.has(10)?'7':'maj7');
    return buildChord(root,quality).name;
  }
  const chord=identifyChord(notes,{minConfidence:.99});
  // An alternating bass later in the bar is not a slash chord.
  return chord?.name;
}

/** Return sparse display labels only. The underlying attacks stay separate. */
function pickedLabels(group:ScoreTarget[]){
  if(group.length<3 || group.length>32 || group.some(t=>!t.notes.length || t.notes.length>2 ||
    (t.data.hasChord && !t.data.chordId?.startsWith('fretted:'))))return;
  const bar=group[0].data.voice.bar.masterBar;
  const mid=bar.start+bar.calculateDuration()/2;
  // A short pickup leading to the next harmony can add a passing tone.
  const base=group.length>=6?pickedName(group.slice(0,-1)):undefined;
  const split=group.findIndex(t=>t.tick>=mid);
  if(split>=3 && group.length-split>=3 && Math.abs(group[split].tick-mid)<2){
    const left=pickedName(group.slice(0,split)),right=pickedName(group.slice(split));
    if(left && right && left!==right && !base)return new Map([[group[0],left],[group[split],right]]);
  }
  const name=base??pickedName(group,true);
  if(name)return new Map([[group[0],name]]);
}

export function scoreLabels(targets:ScoreTarget[],includePicking=true){
  const labels=new Map<ScoreTarget,string>();
  for(let i=0;i<targets.length;){
    let end=i+1;
    while(end<targets.length && targets[end].data.voice.bar===targets[i].data.voice.bar)end++;
    const group=targets.slice(i,end);
    const picked=includePicking?pickedLabels(group):undefined;
    for(const t of group){
      const name=t.data.chord?.name ?? (picked?picked.get(t):t.chord);
      if(name)labels.set(t,name);
    }
    i=end;
  }
  return labels;
}
