import {tr} from '../i18n/i18n.ts';
import {cleanAnchors,type Anchor} from './anchors.ts';
import {timingIssue} from './community-rating.ts';
import {isHash,validDuration} from './community-wire.ts';
import type {Template} from './guide.ts';
import {TimeMap,type Bar} from './sync.ts';
import {restoreChoice,suggestRepeats} from './repeat.ts';
import type {EventNote} from './align.ts';

type StorageReader=Pick<Storage,'getItem'>;
type Reference={duration:number;anchors:Anchor[]};

// The library overview only needs section times. Never accept or consume an
// imported reference here: the actual video duration is checked on playback.
export function videoOverviewMap(storage:StorageReader,key:string,bars:Bar[],events:()=>EventNote[]){
  try{
    const data=JSON.parse(storage.getItem(key)??'[]');
    const duration=Number(storage.getItem(key+'.duration'));
    const map=new TimeMap(bars,validDuration(duration)?duration:86400);
    map.restore(data?.version===2?data.anchors:data);
    // Older entries only stored the anchors. Estimate the end from the last
    // segment, keeping the score's own duration if there is no mapping.
    const end=validDuration(duration)?duration:map.media(bars.at(-1)!.time);
    if(!validDuration(end))return;
    const preview=new TimeMap(bars,end);
    preview.restore(map.anchors);
    const choice=storage.getItem(key+'.repeat');
    if(!choice||choice==='original')return preview;
    return restoreChoice(choice,preview,suggestRepeats(preview,events()))?.map??preview;
  }catch{return;}
}

export function sameVideoDuration(recording:number,video:number){
  // A cued iframe may report the length rounded up to the next whole second.
  // This is a compatibility check only. Never stretch markers to that value.
  return validDuration(recording)&&validDuration(video)&&
    (Math.abs(recording-video)<=.5||Math.ceil(recording)===video);
}

// YouTube supplies its duration only after the iframe has loaded. Keep the
// original time axis, including silence before bar one and after the last bar.
export function videoTiming(map:TimeMap,source:Reference,name:string){
  if(!sameVideoDuration(source.duration,map.duration))return;
  const anchors=cleanAnchors(source.anchors);
  if(anchors.length<2||anchors.at(-1)!.seconds>source.duration||timingIssue(anchors,source.duration))return;
  const last=anchors.at(-1)!;
  // Only the terminal boundary can fall just beyond a shorter encoded file.
  if(last.seconds>map.duration&&last.bar===map.bars.length-1)last.seconds=map.duration;
  const copy=new TimeMap(map.bars,map.duration);
  copy.restore(anchors.map(({bar,seconds,confidence,uncertain})=>({bar,seconds,confidence:confidence??1,uncertain})));
  if(timingIssue(copy.anchors,map.duration))return;
  const template:Template={name,local:true,times:map.bars.map(b=>copy.media(b.time)),
    uncertain:copy.anchors.filter(a=>a.uncertain).map(a=>a.bar)};
  return {version:2,template,anchors:copy.anchors};
}

function localDuration(storage:StorageReader,key:string){
  const duration=Number(storage.getItem(key+'.duration'));
  if(validDuration(duration))return duration;
  // Older releases stored the duration only in the recording label.
  const stamp=storage.getItem(key+'.label')?.match(/ · (\d+):(\d{2}\.\d{2})$/);
  return stamp?Number(stamp[1])*60+Number(stamp[2]):0;
}

export function videoReference(storage:StorageReader,scoreId:string,video:string,localIds:string[],map:TimeMap){
  const prefix='guitar-detect.sync.v1.'+scoreId+'.';
  const key=prefix+video;
  const saved=storage.getItem(key);
  if(saved&&saved!=='[]')return;
  const pending=storage.getItem(key+'.reference');
  if(pending&&pending!=='[]'){
    try{return videoTiming(map,JSON.parse(pending),tr('Community recording'));}
    catch{return;}
  }
  // An explicit reset must survive reloads. Only consider recordings that
  // belong to this library entry, never another song with a similar title.
  if(saved!==null)return;
  const matches=[];
  for(const id of new Set(localIds)){
    if(!isHash(id))continue;
    const source=prefix+id;
    try{
      const duration=localDuration(storage,source);
      const anchors=JSON.parse(storage.getItem(source)??'[]');
      if(anchors.some((a:Anchor&{skipped?:boolean})=>a.skipped))continue;
      const timing=videoTiming(map,{duration,anchors},storage.getItem(source+'.label')??tr('Local recording'));
      if(timing)matches.push(timing);
    }catch{ /* Ignore incomplete or incompatible local maps. */ }
  }
  if(matches.length===1)return matches[0];
}
