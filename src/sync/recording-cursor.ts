import type {model,midi} from '@coderline/alphatab';
import type {ScoreTarget} from '../notation/score.ts';
import type {TimeMap} from './sync.ts';

export interface CursorPoint { beat:model.Beat; seconds:number }

// Keep all passes in one section while giving every attack its own timing
// and result. A lead-in before the next section needs only the final pass.
export function recordingTargets(targets:ScoreTarget[],map:TimeMap){
  const repeats=new Map([...map.repeatedBars()].map(([i,r])=>[map.bars[i].time,r]));
  const result:ScoreTarget[]=[];
  for(const target of targets){
    const {barTime,barEnd,leadTime,time,duration}=target;
    const first=map.media(time!);
    const repeat=barTime===undefined?undefined:repeats.get(barTime);
    const lead=leadTime===undefined?undefined:repeats.get(leadTime);
    const end=map.media(time!+duration!);
    const mapped={...target,time:first,duration:(repeat?Math.min(end,repeat.start+repeat.span):end)-first,
      barTime:barTime===undefined?undefined:map.media(barTime),
      barEnd:barEnd===undefined?undefined:map.media(barEnd),
      leadTime:lead ? lead.start+(lead.count-1)*lead.span : leadTime===undefined?undefined:map.media(leadTime)};
    result.push(mapped);
    if(repeat)for(let pass=1;pass<repeat.count;pass++)result.push({...mapped,time:first+pass*repeat.span});
  }
  if(repeats.size)result.sort((a,b)=>a.time!-b.time!);
  return result;
}

// Include rests and ties. They are valid seek positions even though they are not
// microphone targets. Use playback order so each repeat has its own timestamp.
export function cursorPoints(staff:model.Staff,lookup:midi.MidiTickLookup,map?:TimeMap|null){
  const points:CursorPoint[]=[];
  const repeats=map?.repeatedBars();
  for(const [index,occurrence] of lookup.masterBars.entries()){
    const repeat=repeats?.get(index);
    const bar=staff.bars[occurrence.masterBar.index];
    if(!bar) continue;
    for(const voice of bar.voices){
      if(voice.isEmpty) continue;
      for(const beat of voice.beats){
        const tick=occurrence.start+beat.absolutePlaybackStart-occurrence.masterBar.start;
        const time=lookup.tickToTime(tick,false)/1000;
        const seconds=map?map.media(time):time;
        points.push({beat,seconds});
        if(repeat)for(let pass=1;pass<repeat.count;pass++)points.push({beat,seconds:seconds+pass*repeat.span});
      }
    }
  }
  // Prefer a sounding beat over a simultaneous rest in another voice.
  return points.sort((a,b)=>a.seconds-b.seconds || Number(b.beat.isRest)-Number(a.beat.isRest));
}

export function nearestOccurrence(points:CursorPoint[],beat:model.Beat,seconds:number){
  let nearest:CursorPoint|undefined;
  for(const point of points){
    if(point.beat!==beat && point.beat.absolutePlaybackStart!==beat.absolutePlaybackStart) continue;
    if(!nearest || Math.abs(point.seconds-seconds)<Math.abs(nearest.seconds-seconds)) nearest=point;
  }
  return nearest;
}

export function cursorAt(points:CursorPoint[],seconds:number){
  let lo=0,hi=points.length;
  while(lo<hi){
    const mid=(lo+hi)>>1;
    if(points[mid].seconds<=seconds+.001) lo=mid+1;
    else hi=mid;
  }
  return points[Math.max(0,lo-1)]?.beat??null;
}
