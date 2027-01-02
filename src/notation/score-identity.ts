import type {model} from '@coderline/alphatab';
import {fileId} from '../library/file-id.ts';
import {targetsFor} from './score.ts';
import type {Fingerprint} from '../sync/community-catalog.ts';

const digest=(value:unknown)=>fileId(new TextEncoder().encode(JSON.stringify(value)).buffer);

// Use the original score before timing corrections. Printed lyrics, title,
// whitespace and file format don't identify a performance.
export async function fingerprint(score:model.Score,track:number):Promise<Fingerprint>{
  const staff=score.tracks[track].staves[0];
  const bars=score.masterBars.map(b=>[b.start,b.calculateDuration(),b.timeSignatureNumerator,
    b.timeSignatureDenominator,b.isRepeatStart,b.repeatCount,b.alternateEndings]);
  const events=targetsFor(score,track);
  const grid=events.map(t=>[t.data.voice.bar.index,t.tick,t.durationTicks,t.notes.length>0]);
  const gridId=await digest(['grid-v1',bars,grid]);
  const contentId=await digest(['notes-v1',gridId,staff.tuning,staff.capo,
    events.map(t=>[t.notes,t.positions?.map(p=>[p.string,p.fret])])]);
  return {gridId,contentId,track};
}
