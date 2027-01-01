import {Settings,type model} from '@coderline/alphatab';
import {tr} from '../i18n/i18n.ts';
import {fileId} from '../library/file-id.ts';
import {targetsFor,recordingTimeline,timelineBars,alignmentEvents} from '../notation/score.ts';
import {names} from './arrangement.ts';
import {estimatedScores} from '../notation/text-score.ts';
import {RecordingAudio} from '../sync/recording-audio.ts';
import {detectParts} from '../playback/song-parts.ts';
import {TimeMap} from '../sync/sync.ts';
import type {Timing} from './transfer.ts';

const stem=(file:File)=>file.name.replace(/\.[^.]+$/,'').normalize('NFKD').toLowerCase()
  .replace(/\b(official|audio|video|tabs?|guitar|lyrics|backing|track)\b/g,'').replace(/[^\p{L}\p{N}]/gu,'');
export function pairFiles(scores:File[],audio:File[]){
  const left=scores.map(stem),right=audio.map(stem);
  return left.map(name=>{
    if(left.length===1&&right.length===1)return audio[0];
    const unique=(list:string[])=>list.filter(s=>s===name).length===1;
    return name&&unique(left)&&unique(right)?audio[right.indexOf(name)]:undefined;
  });
}
export function summarize(score:model.Score,track:number){
  const notes=targetsFor(score,track);
  const bars=score.masterBars.map(b=>({label:b.section?.text||b.section?.marker,pattern:''}));
  const chords=new Set<string>();
  for(const note of notes){
    bars[note.data.voice.bar.index].pattern+=(note.chord??note.notes.join('.'))+'/';
    if(note.chord)chords.add(note.chord);
  }
  const first=score.tracks[track].staves[0].bars[0];
  const minor=first.keySignatureType===1;
  const key=names[((first.keySignature*7+(minor?9:0))%12+12)%12]+(minor?'m':'');
  const b=score.masterBars[0];
  const meter=b.timeSignatureNumerator+'/'+b.timeSignatureDenominator;
  const last=notes.at(-1);
  return {bars:bars.length,meter,key:first.keySignature||minor?key:undefined,tempo:score.tempo,parts:detectParts(bars,tr('Part')),chords:[...chords],
    duration:last?(last.time??0)+(last.duration??0):0,estimated:estimatedScores.has(score)};
}
export function checkTimeline(score:model.Score,timing:Timing,duration?:number){
  const bars=timelineBars(recordingTimeline(score,new Settings()));
  new TimeMap(bars,duration||86400).restore(timing.anchors);
}
export async function analyze(score:model.Score,file:File,signal:AbortSignal,status:(text:string)=>void){
  const lookup=recordingTimeline(score,new Settings());
  const bars=timelineBars(lookup),events=alignmentEvents(score,lookup);
  const estimated=estimatedScores.has(score);
  const source=new RecordingAudio(file,estimated);
  const id=await fileId(await file.arrayBuffer());
  signal.throwIfAborted();
  const [{pcm},duration]=await Promise.all([source.analysis(),source.duration(0)]);
  signal.throwIfAborted();
  const worker=new Worker(new URL('./dist/sync-worker.js',document.baseURI),{type:'module'});
  try{
    return await new Promise<Timing>((resolve,reject)=>{
      signal.addEventListener('abort',()=>reject(signal.reason),{once:true});
      worker.onerror=()=>reject(Error(tr('Analysis unavailable.')));
      worker.onmessage=({data})=>{
        if(data.status)return status(tr(data.status));
        if(data.error)return reject(Error(tr(data.error)));
        try{
          const map=new TimeMap(bars,duration);
          map.restore(data.anchors);
          resolve({anchors:map.anchors,meter:data.meter});
        }catch(e){reject(e);}
      };
      worker.postMessage({id,pcm,estimated,bars,events,duration,fixed:[]});
    });
  }finally{worker.terminate();}
}
