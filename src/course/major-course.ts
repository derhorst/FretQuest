import {tr} from '../i18n/i18n.ts';
import {positionNotes,rootTrip} from '../scales/scales.ts';

// G major in five overlapping CAGED positions. On adjacent strings the
// same pitch can occur twice. Keep one position for a continuous run.
export function majorBox(low:number,high:number){
  return rootTrip(positionNotes(7,'Major',low,high),7);
}
const boxes=[[2,5],[4,8],[7,10],[9,13],[12,16]].map(([lo,hi])=>majorBox(lo,hi));
export const octave=boxes[0].slice(0,8);
const roundTrip=(notes:string[])=>[...notes,...notes.slice(0,-1).reverse()];
const halfSteps=[octave[2],octave[3],octave[2],octave[3],octave[6],octave[7],octave[6],octave[7]];
const thirds=octave.slice(0,-2).flatMap((step,i)=>[step,octave[i+2]]);
export const majorLessons:[string,string,string][]=[
  [tr('Understand G major'),tr('Play G, then isolate the half steps B–C and F♯–G twice each. Now play the octave up and down. Listen for those smaller steps inside the pattern 2–2–1–2–2–2–1.'),[octave[0],...halfSteps,...roundTrip(octave)].join(' ')],
  [tr('Pattern 1 · E shape'),tr('Place your middle finger on G at fret 3 of string 6. Play to the highest note, descend below the starting note and return to G. Find all three gold G notes before starting.'),boxes[0].join(' ')],
  [tr('Target notes · G major'),tr('Degrees 1, 3 and 5 form G major. Play G, B and D, then the higher G. Let each note ring separately and listen for the return to the root.'),roundTrip([octave[0],octave[2],octave[4],octave[7]]).join(' ')],
  [tr('Your own phrase'),tr('Choose four notes and sing the sequence first, play it twice, the second time with a different rhythm, and finally you land on G. Only the sequence is evaluated.'),[...octave.slice(0,4),...octave.slice(0,4),octave[0]].join(' ')],
  [tr('Pattern 2 · D shape'),tr('Start on G at fret 5 of the D string. Connect the first two patterns. Shift your hand slightly across frets 4–8 instead of stretching.'),boxes[1].join(' ')],
  [tr('Pattern 3 · C shape'),tr('Start on the A string at fret 10. Find the second G on the B string at fret 8. Both roots belong to the movable C shape.'),boxes[2].join(' ')],
  [tr('Pattern 4 · A shape'),tr('Start on string 5 at fret 10. Play toward the bridge. The root at fret 12 of the G string belongs to the same A shape.'),boxes[3].join(' ')],
  [tr('Pattern 5 · G shape'),tr('Start at fret 15 on the low E string. Shift briefly to fret 16 for F♯ on the D string. The other notes are at frets 12–15.'),boxes[4].join(' ')],
  [tr('Thirds instead of scale steps'),tr('Return to pattern 1. Skip one note, then go back one step. Listen for major and minor thirds. Finish on G.'),roundTrip(thirds).join(' ')]
];
export function phraseSteps(choices:string[]){
  return [...choices,...choices,octave[0]];
}
export function scaleFinger(fret:number,frets:number[],sameString:number[]){
  const low=Math.min(...frets),high=Math.max(...frets);
  const start=high-low>3 && Math.min(...sameString)>low?low+1:low;
  return Math.min(4,Math.max(1,fret-start+1));
}
