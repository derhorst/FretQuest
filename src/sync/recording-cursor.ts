import type {model,midi} from '@coderline/alphatab';
import type {TimeMap} from './sync.ts';

export interface CursorPoint { beat:model.Beat; seconds:number }

// Include rests and ties. They are valid seek positions even though they are not
// microphone targets. Use playback order so each repeat has its own timestamp.
export function cursorPoints(staff:model.Staff,lookup:midi.MidiTickLookup,map?:TimeMap|null){
  const points:CursorPoint[]=[];
  for(const occurrence of lookup.masterBars){
    const bar=staff.bars[occurrence.masterBar.index];
    if(!bar) continue;
    for(const voice of bar.voices){
      if(voice.isEmpty) continue;
      for(const beat of voice.beats){
        const tick=occurrence.start+beat.absolutePlaybackStart-occurrence.masterBar.start;
        const time=lookup.tickToTime(tick,false)/1000;
        points.push({beat,seconds:map?map.media(time):time});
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
