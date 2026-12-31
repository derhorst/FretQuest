import * as at from '@coderline/alphatab';
import {shapes} from '../drills/chord-drill.ts';
import {sheets,chordChanges} from './starter-parts.ts';
import {partNames,type StarterSelection,type StarterSong} from './starter-songs.ts';

const tuning=[64,59,55,50,45,40];
const extra:Record<string,string>={
  Fmaj7:'xx3210',F:'xx3211',Ab:'xx654x',Bdim:'x2343x',Edim7:'xx2323',
  E5:'022xxx',F5:'133xxx',G5:'355xxx',A5:'x022xx',B5:'x244xx',C5:'x355xx',D5:'xx023x'
};
const duration:Record<number,string>={1:'16',2:'8',3:'8{d}',4:'4',6:'4{d}',8:'2',12:'2{d}',16:'1',24:'1{d}'};
function timed(tab:string,units:number):string{
  if(duration[units])return tab+'.'+duration[units];
  if(units<=0||!Number.isInteger(units))throw Error('Invalid starter duration');
  const first=2**Math.floor(Math.log2(units));
  return timed(tab,first)+' '+timed(tab.replace(/\d+\./g,'-.'),units-first);
}
function melodyBar(bar:string){
  return bar.trim().split(/\s+/).map(item=>{
    const [pitch,length='4']=item.split(':');
    if(pitch==='R')return timed('r',Number(length));
    const midi=12*(Number(pitch.at(-1))+1)+'C D EF G A B'.indexOf(pitch[0])+
      (pitch.includes('#')?1:pitch.includes('b')?-1:0);
    const i=tuning.findIndex(open=>midi>=open);
    if(i<0||midi-tuning[i]>12)throw Error('Pitch outside starter range '+pitch);
    return timed((midi-tuning[i])+'.'+(i+1),Number(length));
  }).join(' ');
}
function grip(name:string){
  const shape=extra[name]??shapes.get(name)?.[0];
  if(!shape)throw Error('Unknown starter chord '+name);
  return [...shape].flatMap((fret,i)=>fret==='x'?[]:[fret+'.'+(6-i)]);
}
const together=(notes:string[])=>'('+notes.join(' ')+')';

function guitarPart(song:StarterSong,name:string,length:number,bar:number,advanced:boolean){
  const strings=grip(name);
  const chord=together(strings);
  if(!advanced)return timed(chord,length);
  const [root,second,third]=strings;
  const treble=together(strings.slice(-2));
  const top=strings.at(-1)!;
  // Each pattern covers one harmonic span. The thumb and treble positions
  // are taken from the same voicing so all notes can ring under one hand.
  switch(song.id){
    case 'grace':return length===6?[root,third,top].map(n=>timed(n,2)).join(' '):
      [root,treble,third,top].map((n,i)=>timed(n,i<2?4:2)).join(' ');
    case 'susanna':return timed(bar%2?root:second,4)+' '+timed(chord,4);
    case 'bells':return timed(chord,4)+' '+timed('r',2)+' '+timed(treble,2)+
      (length===16?' '+timed(chord,4)+' '+timed(treble,2)+' '+timed(chord,2):'');
    case 'circle':return timed(root,4)+' '+timed(chord,2)+' '+timed(treble,2)+
      (length===16?' '+timed(second,4)+' '+timed(chord,4):'');
    case 'greensleeves':return [root,strings.at(-3)!,strings.at(-2)!,top,strings.at(-2)!,strings.at(-3)!]
      .slice(0,length/2).map(n=>timed(n,2)).join(' ');
    case 'maple':return [timed(root,2),timed(treble,1),timed(second,1),timed(top,2),timed(treble,2)].join(' ');
    case 'switchyard':return [timed(chord,6),timed(chord,2),timed('r',2),timed(chord,2),timed(chord,4)].join(' ');
    case 'riverbend':{
      const fifth=together([root,second]),sixth=together([root,'4.'+second.split('.')[1]]);
      return Array.from({length:length/6},(_,i)=>timed(i%2?sixth:fifth,4)+' '+timed(fifth,2)).join(' ');
    }
    case 'iron':return [root,root,chord,root,root,root,chord].map((n,i)=>timed(n,i===2?4:2)).join(' ');
    default:throw Error('Missing guitar pattern');
  }
}
function bassPart(name:string,length:number){
  const [root]=grip(name);
  const [fret,string]=root.split('.').map(Number);
  const note=fret+'.'+(string-2);
  if(length<=8)return timed(note,length);
  // Stay within a four-string bass even for the D and E diminished grips.
  const next=string>3?(fret+2)+'.'+(string-3):note;
  if(length===12)return timed(note,6)+' '+timed(next,6);
  if(length===24)return [note,next,note,next].map(n=>timed(n,6)).join(' ');
  return timed(note,8)+' '+timed(next,8);
}

function drumBar(song:StarterSong,index:number,last:boolean){
  const [count,unit]=song.meter;
  const length=count*16/unit;
  const rock=song.id==='iron'||song.id==='switchyard';
  if(last)return '(36 49).4 '+Array.from({length:(length-4)/2},()=>'r.8').join(' ');
  return Array.from({length:length/2},(_,i)=>{
    const kit:number[]=[];
    const compound=unit===8;
    const step=compound?3:2;
    if(i===0||count===4&&i===4||count===12&&i===6||rock&&i===3)kit.push(36);
    if(i===step||count===4&&i===6||count===12&&i===9)kit.push(rock||song.id==='riverbend'?38:37);
    if(i===0&&index%8===0&&rock)kit.push(49);
    else if(compound?i%3!==1:count!==3||i%2===0)kit.push(42);
    return (kit.length?'('+kit.join(' ')+')':'r')+'.8';
  }).join(' ');
}

export function starterScore({song,part}:StarterSelection,settings=new at.Settings()){
  const sheet=sheets[song.id];
  const melody=sheet.melody.split('|').map(melodyBar);
  const changes=chordChanges(song.id);
  if(melody.length!==changes.length)throw Error('Bar count mismatch in '+song.title);
  const barLength=song.meter[0]*16/song.meter[1];
  const rhythm=(advanced:boolean)=>changes.map((names,i)=>names.map(name=>
    guitarPart(song,name,barLength/names.length,i,advanced)).join(' '));
  const bass=changes.map(names=>names.map(name=>bassPart(name,barLength/names.length)).join(' '));
  const drums=changes.map((_,i)=>drumBar(song,i,i===changes.length-1));
  const electric=song.id==='switchyard'||song.id==='iron';
  const rhythmProgram=electric?29:song.id==='greensleeves'?24:25;
  const leadProgram=electric?30:song.id==='riverbend'?27:24;
  const meter='\\ts ('+song.meter.join(' ')+') ';
  const guitar=(name:string,program:number,bars:string[],signature='')=>String.raw`\track "${name}" \instrument ${program} \staff{tabs} \tuning (E4 B3 G3 D3 A2 E2)
${signature}${bars.join(' | ')}`;
  const selected=part==='melody'?melody:rhythm(part==='advanced');
  const tex=[
    '\\tempo '+song.tempo,
    guitar(partNames[part][0],part==='melody'?leadProgram:rhythmProgram,selected,meter),
    part==='melody'?guitar('Rhythm guitar',rhythmProgram,rhythm(false)):guitar('Lead guitar',leadProgram,melody),
    String.raw`\track "Bass" \instrument 33 \staff{tabs} \tuning (G2 D2 A1 E1)
${bass.join(' | ')}`,
    String.raw`\track "Drums" \instrument "percussion"
${drums.join(' | ')}`
  ].join('\n');
  const score=at.importer.ScoreLoader.loadAlphaTex(tex,settings);
  score.title=song.title;
  score.artist=song.artist;
  score.subTitle=partNames[part][0];
  score.tracks.forEach((track,i)=>track.playbackInfo.volume=[13,10,9,7][i]);
  // Label the underlying harmony even when the student picks an arpeggio.
  // Only the easy part accepts additional strums between written changes.
  const staff=score.tracks[0].staves[0];
  const prefix=part==='chords'?'sheet:':'harmony:';
  changes.forEach((names,i)=>names.forEach((name,j)=>{
    const start=j*barLength*240/names.length;
    const beat=staff.bars[i].voices[0].beats.find(b=>b.playbackStart===start);
    if(!beat)return; // A held melody note can span a change.
    const id=prefix+name;
    if(!staff.chords?.has(id)){
      const chord=new at.model.Chord();
      chord.name=name;
      chord.showDiagram=chord.showFingering=false;
      staff.addChord(id,chord);
    }
    beat.chordId=id;
  }));
  return score;
}
