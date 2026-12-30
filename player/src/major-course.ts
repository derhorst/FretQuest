import {tr} from './i18n.ts';
import {scales} from './scales.ts';

// G major in five overlapping CAGED positions. On adjacent strings the
// same pitch can occur twice. Keep one position for a continuous run.
const opens=[40,45,50,55,59,64];
const intervals=scales.get('Dur')!;
export function majorBox(low:number,high:number){
  const pitches=new Map<number,string>();
  opens.forEach((open,i)=>{
    for(let fret=low;fret<=high;fret++){
      const midi=open+fret;
      if(intervals.includes((midi-7)%12))pitches.set(midi,String(6-i)+fret);
    }
  });
  const ordered=[...pitches].sort(([a],[b])=>a-b);
  const root=ordered.findIndex(([midi])=>midi%12===7);
  const steps=ordered.map(([,step])=>step);
  // Start at the lowest tonic, cover the whole position, then resolve.
  return [...steps.slice(root),...steps.slice(0,-1).reverse(),...steps.slice(1,root+1)];
}
const boxes=[[2,5],[4,8],[7,10],[9,13],[12,16]].map(([lo,hi])=>majorBox(lo,hi));
export const octave=boxes[0].slice(0,8);
const roundTrip=(notes:string[])=>[...notes,...notes.slice(0,-1).reverse()];
const thirds=octave.slice(0,-2).flatMap((step,i)=>[step,octave[i+2]]);
export const majorLessons:[string,string,string][]=[
  [tr('G-Dur verstehen'),tr('Ein Bund ist ein Halbton. Folge den Abständen 2–2–1–2–2–2–1. Höre besonders auf H–C und Fis–G. Auf dem Griffbrett steht B für H. Starte langsam und ende auf G.'),roundTrip(octave).join(' ')],
  [tr('Muster 1 · E-Form'),tr('Beginne mit dem Mittelfinger auf G, Saite 6, Bund 3. Spiele bis zum höchsten Ton der Lage, dann bis unter den Startton und zurück zum G. Suche alle drei goldenen G vor dem Start.'),boxes[0].join(' ')],
  [tr('Zieltöne · G-Dur'),tr('Die Stufen 1, 3 und 5 bilden den G-Dur-Akkord. Spiele zuerst G, H und D, dann das höhere G. Lass die Töne einzeln klingen und höre auf die Rückkehr zum Grundton.'),roundTrip([octave[0],octave[2],octave[4],octave[7]]).join(' ')],
  [tr('Deine eigene Phrase'),tr('Wähle vier Töne und singe die Folge zuerst. Spiele sie zweimal, beim zweiten Mal mit einem anderen Rhythmus. Zum Schluss landest du auf G. Nur die Tonfolge wird bewertet.'),[...octave.slice(0,4),...octave.slice(0,4),octave[0]].join(' ')],
  [tr('Muster 2 · D-Form'),tr('Starte auf dem G der D-Saite im 5. Bund. Es verbindet die ersten beiden Muster. Verschiebe die Hand für die Bünde 4 bis 8 leicht mit, statt die Finger zu überstrecken.'),boxes[1].join(' ')],
  [tr('Muster 3 · C-Form'),tr('Beginne auf der A-Saite im 10. Bund. Finde das zweite G auf der H-Saite im 8. Bund. Beide Grundtöne gehören zum verschobenen C-Griff.'),boxes[2].join(' ')],
  [tr('Muster 4 · A-Form'),tr('Bleibe für den Start auf Saite 5 in Bund 10. Spiele nun Richtung Steg. Der Grundton im 12. Bund der G-Saite gehört zum selben A-förmigen Griff.'),boxes[3].join(' ')],
  [tr('Muster 5 · G-Form'),tr('Starte auf der tiefen E-Saite im 15. Bund. Für Fis auf der D-Saite rückst du kurz in Bund 16. Die übrigen Töne liegen in Bund 12 bis 15. Vergleiche die Tonhöhe mit Muster 1.'),boxes[4].join(' ')],
  [tr('Terzen statt Tonleiterschritte'),tr('Zurück in Muster 1. Überspringe jeweils einen Ton und gehe dann eine Stufe zurück. Höre auf den Unterschied zwischen großen und kleinen Terzen. Schließe auf G.'),roundTrip(thirds).join(' ')]
];
export function phraseSteps(choices:string[]){
  return [...choices,...choices,octave[0]];
}
export function scaleFinger(fret:number,frets:number[],sameString:number[]){
  const low=Math.min(...frets),high=Math.max(...frets);
  const start=high-low>3 && Math.min(...sameString)>low?low+1:low;
  return Math.min(4,Math.max(1,fret-start+1));
}
