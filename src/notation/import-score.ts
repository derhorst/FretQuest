import {tr} from '../i18n/i18n.ts';
import {textFiles,textScore} from './text-score.ts';
import {rocksmith} from './rocksmith.ts';
import * as alphaTab from '@coderline/alphatab';
import {parseMidi} from 'midi-file';

export const scoreExtensions='.txt,.tab,.crd,.cho,.chopro,.chordpro,.chords,.pro,.psarc,.gp,.gp3,.gp4,.gp5,.gp6,.gp7,.gp8,.gpx,.xml,.musicxml,.mxl,.cap,.capx,.capxml,.tef,.atex,.alphatex,.mid,.midi';
const standard=[40,45,50,55,59,64];
type Position={string:number;fret:number};

// Assign low to high, using each string once. Prefer open strings and compact shapes.
function place(pitches:number[]){
  const order=pitches.map((pitch,i)=>({pitch,i})).sort((a,b)=>a.pitch-b.pitch);
  if(!order.length || order.length>6) return;
  let best:Position[]|undefined, cost=Infinity;
  const shape:Position[]=[];
  function search(index:number,start:number,low:number,high:number,sum:number){
    if(index===order.length){
      const value=sum+5*Math.max(0,high-low);
      if(value<cost){best=shape.slice();cost=value;}
      return;
    }
    const {pitch,i}=order[index];
    for(let s=start;s<=6-order.length+index;s++){
      const fret=pitch-standard[s];
      if(!Number.isInteger(fret)||fret<0||fret>24) continue;
      shape[i]={string:s+1,fret};
      search(index+1,s+1,fret?Math.min(low,fret):low,Math.max(high,fret),sum+fret);
    }
  }
  search(0,0,24,0,0);
  return best;
}

function addTab(score:alphaTab.model.Score){
  // Keep the intended lead instrument and existing tab tracks in native arrangements.
  if(score.tracks.some(t=>t.staves[0]?.isStringed && !t.staves[0].isPercussion)) return;
  for(const track of score.tracks){
    const staff=track.staves[0];
    if(!staff || staff.isPercussion || staff.isStringed) continue;
    const groups=new Map<number,alphaTab.model.Note[]>();
    for(const bar of staff.bars) for(const voice of bar.voices) for(const beat of voice.beats){
      if(!beat.notes.length) continue;
      const time=beat.absolutePlaybackStart;
      const notes=groups.get(time)??[];
      notes.push(...beat.notes);
      groups.set(time,notes);
    }
    const assignments=new Map<alphaTab.model.Note,Position>();
    let playable=groups.size>0;
    for(const notes of groups.values()){
      const positions=place(notes.map(n=>n.realValue));
      if(!positions){playable=false;break;}
      notes.forEach((note,i)=>assignments.set(note,positions[i]));
    }
    if(!playable) continue;
    staff.stringTuning=alphaTab.model.Tuning.getDefaultTuningFor(6)!;
    staff.transpositionPitch=0;
    staff.capo=0;
    staff.showTablature=true;
    for(const [note,pos] of assignments) Object.assign(note,pos);
    track.name=(track.name||tr('Melody'))+tr(' · Auto tab');
  }
}

type Hit={pitch:number;end:number};
type Part={name:string;hits:Map<number,Hit[]>};
function midiTex(bytes:Uint8Array){
  const {header,tracks}=parseMidi(bytes);
  const ppq=header.ticksPerBeat;
  if(!ppq || header.format>1) throw Error(tr('MIDI requires format 0 or 1 with a musical time basis.'));
  const parts:Part[]=[];
  const meters=new Map<number,[number,number]>([[0,[4,4]]]);
  const tempos=new Map<number,number>([[0,120]]);
  let end=0;
  for(const track of tracks){
    const channels=new Map<number,Part>();
    const held=new Map<number,Hit>();
    let tick=0,name='';
    for(const event of track){
      tick+=event.deltaTime;
      const at=Math.round(tick*4/ppq);
      if(at<0 || at>100000) throw Error(tr('MIDI file too long.'));
      if(event.type==='trackName') name=event.text.replace(/[^\p{L}\p{N} _.-]/gu,'').trim();
      if(event.type==='timeSignature') meters.set(at,[event.numerator,event.denominator]);
      if(event.type==='setTempo' && event.microsecondsPerBeat>0) tempos.set(at,Math.round(60000000/event.microsecondsPerBeat));
      if((event.type!=='noteOn' && event.type!=='noteOff') || event.channel===9) continue;
      const key=event.channel*128+event.noteNumber;
      const old=held.get(key);
      if(old){old.end=Math.max(old.end,at);end=Math.max(end,old.end);held.delete(key);}
      if(event.type!=='noteOn' || !event.velocity) continue;
      let part=channels.get(event.channel);
      if(!part){
        part={name:(name||'MIDI')+tr(' · Channel ')+(event.channel+1),hits:new Map()};
        channels.set(event.channel,part);
        parts.push(part);
      }
      const hit={pitch:event.noteNumber,end:at+1};
      const notes=part.hits.get(at)??[];
      notes.push(hit);
      part.hits.set(at,notes);
      held.set(key,hit);
      end=Math.max(end,at+1);
    }
  }
  if(end*parts.length>1000000) throw Error(tr('MIDI file too large.'));
  const output:string[]=[];
  for(const part of parts){
    const notes=new Map<number,{text:string;end:number}>();
    for(const [at,hits] of part.hits){
      const positions=place([...new Set(hits.map(h=>h.pitch))]);
      if(!positions) break;
      const tabs=positions.map(p=>p.fret+'.'+(7-p.string));
      notes.set(at,{text:tabs.length===1?tabs[0]:'('+tabs.join(' ')+')',end:Math.max(...hits.map(h=>h.end))});
    }
    if(notes.size!==part.hits.size) continue;
    const tokens=['\\track "'+part.name+'" \\staff{tabs} \\tuning (E4 B3 G3 D3 A2 E2)'];
    let length=16;
    let sustain:{text:string;end:number}|undefined;
    for(let start=0;start<end;start+=length){
      if(start) tokens.push('|');
      const meter=meters.get(start);
      if(meter){
        length=meter[0]*16/meter[1];
        if(!Number.isInteger(length)||length<1||length>128) throw Error(tr('Unsupported MIDI time signature.'));
        tokens.push('\\ts '+meter.join(' '));
      }
      if(start && tempos.has(start) && !output.length) tokens.push('\\tempo '+tempos.get(start));
      for(let pos=start;pos<start+length;){
        const attack=notes.get(pos);
        if(attack) sustain={text:attack.text.replace(/\d+\./g,'-.'),end:attack.end};
        const note=attack??(sustain && sustain.end>pos?sustain:undefined);
        let stop=Math.min(start+length,note?.end??Infinity);
        for(let i=pos+1;i<stop;i++) if(notes.has(i)){stop=i;break;}
        const units=2**Math.floor(Math.log2(Math.min(16,stop-pos)));
        tokens.push((note?.text??'r')+'.'+16/units);
        pos+=units;
      }
    }
    output.push(tokens.join(' '));
  }
  if(!output.length) throw Error(tr('No complete MIDI track found in the guitar range.'));
  return '\\tempo '+tempos.get(0)+'\n'+output.join('\n');
}

export function importScore(bytes:Uint8Array,settings=new alphaTab.Settings()){
  const midi=bytes[0]===77 && bytes[1]===84 && bytes[2]===104 && bytes[3]===100;
  const data=midi?new TextEncoder().encode(midiTex(bytes)):bytes;
  const score=alphaTab.importer.ScoreLoader.loadScoreFromBytes(data,settings);
  if(!midi) addTab(score);
  return score;
}


export async function importSong(bytes:Uint8Array,settings=new alphaTab.Settings(),name=''){
  if(/\.fretarr$/i.test(name)){
    const {decodeArrangement,renderArrangement}=await import('../studio/arrangement.ts');
    return renderArrangement(decodeArrangement(bytes),settings);
  }
  if(textFiles.test(name)){
    if(bytes.length>2000000) throw Error(tr('Text file too large.'));
    const decoded=new TextDecoder().decode(bytes);
    return textScore(decoded.includes('\uFFFD')?new TextDecoder('windows-1252').decode(bytes):decoded,settings);
  }
  const header=new TextDecoder().decode(bytes.subarray(0,4096));
  if(header.startsWith('PSAR')) return rocksmith(bytes,settings,true);
  if(/<song[\s>]/i.test(header) && /<arrangement[\s>]/i.test(header)) return rocksmith(bytes,settings,false);
  return importScore(bytes,settings);
}
