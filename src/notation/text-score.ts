import {tr} from '../i18n/i18n.ts';
import * as at from '@coderline/alphatab';
import {shapes} from '../drills/chord-drill.ts';

export const textFiles=/\.(txt|tab|crd|cho|chopro|chordpro|chords|pro)$/i;
export const untimedChords=new WeakSet<at.model.Beat>();
export const estimatedScores=new WeakSet<at.model.Score>();
const pitches=['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
const standard=[40,45,50,55,59,64];
const quality:Record<string,string>={
  '':'022100',m:'022000','5':'022xxx','7':'020100',m7:'020000',maj7:'021100',
  sus2:'024400',sus4:'022200','7sus4':'020200',add9:'024100','6':'022120',
  m6:'022020','9':'020102',m9:'020002',dim:'0120xx',dim7:'01202x',aug:'032110',
};
const extras:Record<string,string>={Cadd9:'x32033',Dsus2:'xx0230',Asus4:'x02230',Am7:'x02010',Em7:'022030',Dm7:'xx0211',Gmaj7:'320002',Dmaj7:'xx0222',Amaj7:'x02120',Fmaj7:'xx3210','D/F#':'200232','G/B':'x20033','C/G':'332010','C/E':'032010','Am/G':'302210','G/F#':'220003'};
const pattern=/^([A-H][#b]?)(maj7|maj|min7|min|m9|m7|m6|m|M7|5|6|7sus4|7|9|sus2|sus4|sus|add9|dim7|dim|aug)?(?:\/([A-H][#b]?))?$/;
const normalize=(s:string)=>s.replaceAll('♭','b').replaceAll('♯','#').replace(/^H/,'B').replace('/H','/B');
function pc(s:string){return (pitches.indexOf(s[0].toUpperCase().replace('H','B'))+(s[1]==='b'?-1:s[1]==='#'?1:0)+12)%12;}
function pitch(n:number){return pitches[n%12]+(Math.floor(n/12)-1);}
type Attack={at:number;tab:string;name?:string;words?:string;untimed?:boolean};
type Bar=Attack[];
const group=(notes:string[])=>notes.length===1?notes[0]:'('+notes.join(' ')+')';
export function chordFrets(name:string,custom=new Map<string,number[]>()){
  const found=pattern.exec(normalize(name));
  if(!found && !custom.has(name)) throw Error(tr('Unknown chord “')+name+tr('”. Specify a chord shape using {define: …}.'));
  let frets=custom.get(name);
  if(!frets){
    const [,root,raw='',bass]=found!;
    const suffix=({min:'m',min7:'m7',maj:'',M7:'maj7',sus:'sus4'} as Record<string,string>)[raw]??raw;
    const key=root+suffix;
    const shape=extras[normalize(name)]??shapes.get(key)?.[0]??extras[key];
    const shift=shape?0:(pc(root)+8)%12;
    frets=[...(shape??quality[suffix])].map(x=>x==='x'?-1:Number(x)+shift);
    if(bass && !extras[normalize(name)]){
      const first=frets.findIndex(f=>f>=0);
      const string=Math.max(0,first-1);
      const fret=(pc(bass)-standard[string]%12+12)%12;
      frets[string]=[fret,fret+12].sort((a,b)=>Math.abs(a-shift)-Math.abs(b-shift))[0];
    }
  }
  return frets;
}
export function fretTab(frets:number[]){
  if(frets.every(f=>f<0))return 'r';
  return group(frets.flatMap((f,i)=>f<0?[]:[f+'.'+(6-i)]));
}

const stringLine=/^\s*([A-Ga-gHh][#b]?\d?)?\s*(?:\||(?=--))([\d\s|.\-xXhHpPsbBrR~^()\/\\:*<>+=]+)\s*$/;
function ascii(rows:RegExpExecArray[],bars:Bar[],tuning:number[],explicit:boolean){
  if(!explicit && rows.every(r=>r[1])){
    rows.slice().reverse().forEach((row,i)=>{
      const label=row[1],oct=label.match(/\d$/);
      const note=pc(label);
      const midi=oct?12*(Number(oct[0])+1)+note:standard[i]+((note-standard[i]%12+18)%12-6);
      if(bars.length && tuning[i]!==midi) throw Error(tr('Tuning changes within the tab.'));
      tuning[i]=midi;
    });
  }
  const lines=rows.map(r=>r[2].trimEnd().replace(/\|+$/,'').split(/\|+/));
  if(lines.some(l=>l.length!==lines[0].length)) throw Error(tr('The bars of the six strings do not match.'));
  for(let b=0;b<lines[0].length;b++){
    const columns=new Map<number,string[]>();
    const width=Math.max(...lines.map(l=>l[b].length));
    for(const [s,line] of lines.entries()){
      for(const m of line[b].matchAll(/\d+/g)){
        if(Number(m[0])>24) throw Error(tr('Fret outside the 0–24 range.'));
        const notes=columns.get(m.index)??[];
        const next=line[b].slice(m.index+m[0].length);
        const effect=/^[hp]\d/i.test(next)?'{h}':/^[s\/\\]\d/i.test(next)?'{sl}':'';
        notes.push(Number(m[0])+'.'+(s+1)+effect);
        columns.set(m.index,notes);
      }
    }
    const sorted=[...columns].sort(([a],[b])=>a-b);
    if(sorted.length>32) throw Error(tr('More than 32 notes per bar. Add bar lines.'));
    let last=-1;
    bars.push(sorted.map(([col,notes],i)=>{
      const at=Math.min(32-sorted.length+i,Math.max(last+1,Math.round(col*32/width)));
      last=at;
      return {at,tab:group(notes)};
    }));
  }
}

const sectionPrefix=/^((?:intro|verse|pre[- ]?chorus|chorus|bridge|refrain|strophe|outro|solo|interlude|break|instrumental)\s*\d*):\s*/i;
function sectionHeading(line:string){
  const directive=line.match(/^\{(?:start_of_(verse|chorus|bridge|tab|interlude)|so([cvb]))(?:\s*:\s*([^}]+))?\}$/i);
  if(directive){
    const name=directive[1]??({c:'chorus',v:'verse',b:'bridge'} as Record<string,string>)[directive[2].toLowerCase()];
    return directive[3]?.trim()||name[0].toUpperCase()+name.slice(1);
  }
  return line.match(/^\[([^\[\]]+)\]$/)?.[1]?.trim();
}

export function textScore(text:string,settings=new at.Settings()){
  if(text.length>500000) throw Error(tr('Text too long (maximum 500,000 characters).'));
  const repeats=new Map<number,number>();
  const lines=text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').replaceAll('\t','    ').split('\n').map(line=>{
    // Some exports concatenate all header fields without whitespace.
    if(/^\s*(tuning|stimmung):/i.test(line)) line=line.split(/(?=Key:|Capo:|Kapo:)/i).join('\n');
    return line;
  }).flatMap(l=>l.split('\n')).map((line,i)=>{
    const repeat=line.match(/\|\s*x\s*(\d+)\s*$/i);
    if(!repeat || !stringLine.test(line.slice(0,repeat.index!+1))) return line;
    repeats.set(i,Number(repeat[1]));
    return line.slice(0,repeat.index!+1);
  });
  const bars:Bar[]=[],custom=new Map<string,number[]>(),headings=new Map<number,string>();
  let title='',artist='',tempo=90,capo=0,explicit=false,hasTabs=false;
  const tuning=standard.slice();
  const valid=(s:string)=>pattern.test(normalize(s))||custom.has(s);
  // Learn grouping only from complete multi-bar rows in this document.
  const patterns=new Map<string,string[][]>();
  for(const line of lines){
    const groups=line.split('|').map(g=>g.trim()).filter(Boolean).map(g=>g.split(/\s+/));
    if(groups.length>1 && groups.flat().every(valid)) patterns.set(groups.flat().join(' '),groups);
  }
  function chordBar(names:string[],lyrics:string[]=[],untimed=false){
    if(names.length>32) throw Error(tr('Too many chords in one bar.'));
    bars.push(names.flatMap((name,i)=>/^(N\.?C\.?|[-%])$/i.test(name)?[]:
      [{name,tab:fretTab(chordFrets(name,custom)),at:Math.round(32*i/names.length),words:lyrics[i],untimed}]));
  }
  for(let i=0;i<lines.length;i++){
    let line=lines[i].trim();
    if(!line || line.startsWith('#')) continue;
    const heading=sectionHeading(line);
    if(heading&&!valid(heading)){
      headings.set(bars.length,heading.slice(0,80));
      continue;
    }
    const prefix=line.match(sectionPrefix);
    if(prefix){
      headings.set(bars.length,prefix[1].trim());
      line=line.slice(prefix[0].length);
      if(!line)continue;
    }
    if(bars.length>3000) throw Error(tr('Too many bars.'));
    const meta=line.match(/^\{?([\w-]+)\s*:\s*([^}]+)\}?$/);
    if(meta){
      const v=meta[2].trim();
      switch(meta[1].toLowerCase()){
        case 'title':case 'titel':case 't':title=v;continue;
        case 'artist':case 'interpret':case 'subtitle':case 'st':artist=v;continue;
        case 'tempo':case 'bpm':tempo=parseInt(v);continue;
        case 'capo':case 'kapo':capo=/^(no capo|none|kein kapo)$/i.test(v)?0:parseInt(v);continue;
        case 'tuning':case 'stimmung':{
          const notes=v.match(/[A-Ga-gHh][#b]?\d?/g)??[];
          if(notes.length!==6) throw Error(tr('Enter tuning from low to high, e.g. D A D G B E.'));
          notes.forEach((s,j)=>{tuning[j]=/\d$/.test(s)?(Number(s.at(-1))+1)*12+pc(s):standard[j]+((pc(s)-standard[j]%12+18)%12-6);});
          explicit=true;continue;
        }
        case 'define':{
          const def=v.match(/^(\S+)\s+(?:base-fret\s+(\d+)\s+)?frets\s+(.+?)(?:\s+fingers\s+.*)?$/i);
          if(!def) throw Error(tr('Invalid ChordPro chord definition.'));
          const frets=def[3].split(/\s+/).map(f=>/^[xX-]$/.test(f)?-1:Number(f)===0?0:Number(f)+Number(def[2]??1)-1);
          if(frets.length!==6||!frets.some(f=>f>=0)||frets.some(f=>!Number.isInteger(f)||f>24||f< -1)) throw Error(tr('Chord definition requires six valid fret positions.'));
          custom.set(def[1],frets);continue;
        }
      }
    }
    if(line.startsWith('{') || /^\|\s*\S+\s+(hammer[- ]?on|pull[- ]?off|slide|bend|vibrato)\b/i.test(line)) continue;
    if(stringLine.test(line)){
      const rows=lines.slice(i,i+6).map(l=>stringLine.exec(l));
      if(rows.length===6 && rows.every(r=>r!==null)){
        const first=bars.length;
        ascii(rows,bars,tuning,explicit);
        const times=Math.max(1,...rows.map((_,j)=>repeats.get(i+j)??1));
        if(times>32 || first+(bars.length-first)*times>3000) throw Error(tr('Too many tab repeats.'));
        const part=bars.slice(first);
        for(let pass=1;pass<times;pass++) bars.push(...part);
        hasTabs=true;i+=5;continue;
      }
      if(/\d/.test(line)) throw Error(tr('Line ')+(i+1)+tr(': Please insert six tab lines from the high to the low string.'));
    }
    if(line.includes('|') && line.includes('[') && /^[\s|\[\]A-Ha-z0-9#♯♭/.-]+$/.test(line)){
      const groups=line.split('|').filter(part=>part.trim()).map(part=>part.replaceAll('[',' ').replaceAll(']',' ').trim().split(/\s+/));
      if(groups.every(group=>group.every(valid))){
        groups.forEach(group=>chordBar(group));continue;
      }
    }
    const inline=[...line.matchAll(/\[([^\]]+)\]/g)];
    if(inline.some(m=>valid(m[1]))){
      inline.forEach((m,j)=>{
        const words=(j===0?line.slice(0,m.index):'')+line.slice(m.index+m[0].length,inline[j+1]?.index);
        chordBar([m[1]],[words.trim()],true);
      });
      continue;
    }
    if(/^\[.*\]$/.test(line)) continue;
    const clean=line.replace(/\s+#\s.*$/,'').trim();
    if(clean.includes('|')){
      for(const section of clean.split(/\|+/)){
        const names=section.trim().split(/\s+/).filter(Boolean);
        if(names.length) chordBar(names);
      }
      continue;
    }
    const tokens=[...(!prefix&&clean===line?lines[i]:clean).matchAll(/\S+/g)];
    if(!tokens.some(m=>valid(m[0]))) continue;
    if(!tokens.every(m=>valid(m[0]))){
      if(tokens.every(m=>/^[A-H][#b]?[a-zA-Z0-9/#()+-]*$/.test(m[0])) && tokens.some(m=>/\d/.test(m[0]))) throw Error(tr('Unknown chord in line ')+(i+1));
      continue;
    }
    const next=lines[i+1]??'';
    if(stringLine.test(next) && lines.slice(i+1,i+7).filter(l=>stringLine.test(l)).length===6) continue;
    const lyrics=next.trim() && !/[\[\]{}|]/.test(next) && !next.trim().split(/\s+/).every(valid) && !/^\w+:/.test(next) && !sectionPrefix.test(next.trim());
    const names=tokens.map(m=>m[0]);
    const words=tokens.map((m,j)=>lyrics?next.slice(j?m.index:0,tokens[j+1]?.index).trim():'');
    const groups=patterns.get(names.join(' '))??names.map(n=>[n]);
    for(const group of groups) chordBar(group,words.splice(0,group.length),!patterns.has(names.join(' ')));
    if(lyrics)i++;
  }
  if(bars.length>3000) throw Error(tr('Too many bars.'));
  if(!bars.some(bar=>bar.length)) throw Error(tr('No playable tabs or chords found.'));
  if(!(tempo>=20&&tempo<=400&&capo>=0&&capo<=24)) throw Error(tr('Please use Tempo 20-400 and Capo 0-24.'));
  const score=buildScore(bars,headings,{title,artist,tempo,capo,tuning},settings);
  estimatedScores.add(score);
  score.tracks[0].name=hasTabs?tr('ASCII tab'):tr('Chords');
  return score;
}

export function buildScore(bars:Bar[],headings:Map<number,string>,
  {title,artist,tempo,capo,tuning,meter='4/4'}:{title:string;artist:string;tempo:number;capo:number;tuning:number[];meter?:string},
  settings:at.Settings){
  const [num,den]=meter.split('/').map(Number);
  const unitsPerBar=num*32/den;
  const tex=bars.map(bar=>{
    const tokens:string[]=[];
    for(let i=0;i<Math.max(1,bar.length);i++){
      const hit=bar[i];
      let remaining=hit?(bar[i+1]?.at??unitsPerBar)-hit.at:unitsPerBar;
      for(let rest=i===0?(hit?.at??0):0;rest>0;){
        const units=2**Math.floor(Math.log2(rest));
        tokens.push('r.'+32/units);rest-=units;
      }
      let tab=hit?.tab??'r';
      while(remaining>0){
        const units=2**Math.floor(Math.log2(remaining));
        // Slurs and slides must originate on the last tied subdivision.
        tokens.push((remaining===units?tab:tab.replace(/\{(?:h|sl)\}/g,''))+'.'+32/units);
        tab=tab.replace(/\d+\./g,'-.');remaining-=units;
      }
    }
    return tokens.join(' ');
  });
  const header='\\tempo '+tempo+' \\track "'+tr('Guitar')+'" \\staff{tabs} \\tuning ('+tuning.slice().reverse().map(pitch).join(' ')+') \\capo '+capo;
  const score=at.importer.ScoreLoader.loadAlphaTex(header+'\n\\ts '+meter.replace('/',' ')+' '+tex.join(' | '),settings);
  score.title=title;score.artist=artist;
  for(const [index,name] of headings){
    const bar=score.masterBars[index];
    if(bar){
      bar.section=new at.model.Section();
      bar.section.text=name;
    }
  }
  const staff=score.tracks[0].staves[0];
  staff.bars.forEach((bar,i)=>{
    const attacks=bar.voices[0].beats.filter(b=>b.notes.some(n=>!n.isTieDestination));
    bars[i].filter(hit=>hit.tab!=='r').forEach((hit,j)=>{
      const beat=attacks[j];
      if(!beat) return;
      if(hit.untimed)untimedChords.add(beat);
      if(hit.words) beat.text=hit.words;
      if(hit.name){
        const chord=new at.model.Chord();
        chord.name=hit.name;chord.showDiagram=false;chord.showFingering=false;
        const id='sheet:'+hit.name;
        if(!staff.chords?.has(id)) staff.addChord(id,chord);
        beat.chordId=id;
      }
    });
  });
  return score;
}

// Durations in eighth notes. Split non-standard values into tied notes.
const values=[12,8,6,4,3,2,1];
const layouts=new WeakMap<at.model.Score,{beats:(at.model.Beat|undefined)[];key:string}>();

// The original four-quarter tick grid remains the source for audio lookup.
// Display beats may cross that grid, but every chord keeps its attack tick.
function printLength(first:at.model.Beat,eighths:number,voices:at.model.Voice[],index:number,
  start:number,width:number){
  for(const note of first.notes)note.tieDestination=null;
  let beat=first;
  for(let offset=0;offset<eighths;){
    const column=index+Math.floor((start+offset)/width);
    const voice=voices[column];
    const position=start+offset-(column-index)*width;
    const units=values.find(n=>n<=eighths-offset && n<=width-position)!;
    if(offset){
      const previous=beat;
      beat=new at.model.Beat();
      voice.addBeat(beat);
      previous.nextBeat=beat;
      beat.previousBeat=previous;
      for(const origin of previous.notes){
        const note=new at.model.Note();
        note.string=origin.string;
        note.fret=origin.fret;
        note.isTieDestination=true;
        note.tieOrigin=origin;
        origin.tieDestination=note;
        beat.addNote(note);
      }
      beat.finish(new at.Settings());
      // The recording map still spans the original four quarter-note ticks.
      beat.playbackStart=Math.round(3840*offset/eighths);
      beat.playbackDuration=Math.round(3840*(offset+units)/eighths)-beat.playbackStart;
    }else{
      voice.addBeat(first);
      first.playbackStart=0;
    }
    beat.playbackStart+=(index-column)*3840;
    beat.dots=units===12||units===6||units===3?1:0;
    beat.duration=8/(beat.dots?units*2/3:units);
    beat.displayStart=position*480;
    beat.displayDuration=units*480;
    offset+=units;
  }
}

export function showChordLengths(score:at.model.Score,map:import('../sync/sync.ts').TimeMap|null){
  if(!estimatedScores.has(score))return false;
  const voices=score.tracks[0].staves[0].bars.map(bar=>bar.voices[0]);
  const saved=layouts.get(score);
  const beats=saved?.beats??voices.map(v=>v.beats.length===1 && untimedChords.has(v.beats[0])?v.beats[0]:undefined);
  if(!beats.some(Boolean))return false;
  const aligned=map && map.bars.length===beats.length+1 && map.anchors.length===map.bars.length;
  const meter=map?.meter;
  const width:number=meter==='3/4'||meter==='6/8'?6:8;
  const counts=beats.map(()=>width);
  if(aligned){
    const candidates=[];
    for(let i=0;i<beats.length-1;i++){
      if(!beats[i]||!beats[i+1])continue;
      const [a,b,c]=map.anchors.slice(i,i+3);
      if(a.uncertain||b.uncertain||c.uncertain)continue;
      const raw=2*width*(b.seconds-a.seconds)/(c.seconds-a.seconds);
      const units=Math.round(raw);
      if(units<=0||units>=2*width||units===width||Math.abs(raw-units)>.42)continue;
      // Prefer the pair whose total still fits two bars at the local tempo.
      const nearby=map.anchors.slice(Math.max(0,i-4),i+7);
      const spans=nearby.slice(1).map((p,j)=>p.seconds-nearby[j].seconds).sort((x,y)=>x-y);
      const median=(spans[Math.floor((spans.length-1)/2)]+spans[Math.floor(spans.length/2)])/2;
      const error=Math.abs((c.seconds-a.seconds)/(2*median)-1);
      if(error>.18 && b.confidence!==undefined)continue;
      candidates.push({i,units,error,manual:b.confidence===undefined});
    }
    candidates.sort((a,b)=>Number(b.manual)-Number(a.manual)||a.error-b.error);
    for(const {i,units} of candidates){
      if(counts[i]!==width||counts[i+1]!==width)continue;
      counts[i]=units;
      counts[i+1]=2*width-units;
    }
  }
  const key=(meter??'')+':'+counts.join(',');
  if(saved?.key===key || (!saved&&!meter&&counts.every(n=>n===8)))return false;
  layouts.set(score,{beats,key});
  voices.forEach((v,i)=>{
    if(!beats[i])return;
    v.beats.length=0;
    const master=v.bar.masterBar;
    master.timeSignatureNumerator=meter?Number(meter[0]):counts[i]%2?counts[i]:counts[i]/2;
    master.timeSignatureDenominator=meter?Number(meter[2]):counts[i]%2?8:4;
  });
  let offset=0;
  beats.forEach((beat,i)=>{
    if(beat)printLength(beat,counts[i],voices,i,offset,meter?width:counts[i]);
    if(meter)offset+=counts[i]-width;
  });
  const sequence=voices.flatMap(v=>v.beats);
  sequence.forEach((beat,i)=>{
    beat.previousBeat=sequence[i-1]??null;
    beat.nextBeat=sequence[i+1]??null;
  });
  return true;
}

// A sync handle follows the chord attack even if it moved across a barline.
export function shiftedAttack(score:at.model.Score,index:number){
  const beat=layouts.get(score)?.beats[index];
  if(beat && (beat.voice.bar.index!==index || beat.displayStart!==0))return beat;
}
