// Instrumental teaching reductions. The corresponding historical editions are
// listed in starter-songs.ts. Pitches are sounding pitches in standard tuning.
// A suffix counts sixteenths (default 4). A slash divides a bar of harmony equally.
export type LeadSheet={harmony:string;melody:string};
const susannaLine='B3:2 D4:2 D4:3 E4:1 | D4:2 B3:2 G3:2 A3:2 | B3:2 B3:2 A3:2 G3:2';
const susannaAnswer='B3:2 D4:2 D4:3 E4:1 | D4:2 B3:2 G3:3 A3:1 | B3:1 B3:3 A3:2 A3:2';
const pickup='G3:1 A3:1';
const susannaVerse=susannaLine+' | A3:6 '+pickup+' | '+susannaAnswer+' | G3:6 '+pickup;

const bellsCall='E4:2 E4:2 E4 E4:2 E4:2 E4 | E4:2 G4:2 C4:3 D4:1 E4:8';
const bellsAnswer='F4:2 F4:2 F4:3 F4:1 F4:2 E4:2 E4:2 E4:2';
const greenA='C4 D4:2 E4:3 F4:1 E4:2 | D4 B3:2 G3:3 A3:1 B3:2';
const greenB='G4:6 G4:3 F4:1 E4:2 | D4 B3:2 G3:3 A3:1 B3:2';
const greenCadence='C4 A3:2 A3:3 G#3:1 A3:2 | B3 G#3:2 E3 A3:2';
const greenHome='C4:3 B3:1 A3:2 G#3:3 F#3:1 G#3:2 | A3:10 A3:2';

// First strain from the Stark print, transposed from A flat to C. Collapse
// the right-hand octaves, keeping the displaced accents and two endings.
const ragCall='R:1 C4:1 G4:1 C4:1 E4:1 G4:2 B3:1';
const ragBreak='R:1 C4:1 Eb4:1 Ab4:1 R:1 G4:1 R:1 G4:1';
const ragA=[ragCall,'G4:1 B3:1 D4:1 G4:5',ragCall,'G4:1 B3:1 D4:1 G4:3 R:1 G4:1',
  ragBreak,'R:1 C4:1 Eb4:1 Ab4:1 R:1 G4:1 R:2',
  'R:1 C3:1 Eb3:1 Ab3:1 R:1 C4:1 Eb4:1 Ab4:1','R:1 C4:1 F4:1 A4:1 R:1 A4:1 C5:1 F4:1',
  'B4:2 A4:2 A4:2 A4:1 A4:1','A4:1 F4:1 G4:1 D4:1 F4:1 G4:2 Bb3:1',
  'Bb3:1 E4:1 F4:1 D4:1 E4:1 F4:2 D4:1','F4:1 D4:1 E4:2 D4:2 R:1 E4:1',
  'E4:2 E4:2 E4:2 E4:1 E4:1','E4:1 C4:1 D4:1 A3:1 C4:1 D4:2 Ab3:1',
  'Ab3:1 B3:1 Db4:1 G3:1 B3:1 C4:2 G3:1'];
const ragHarmony='C G7 C G7 Ab Ab Ab F Bdim G7 G7 C Edim7 D7 G7 C';

export function chordChanges(id:string){
  return sheets[id].harmony.split(' ').map(row=>row.split('/'));
}

export const sheets:Record<string,LeadSheet>={
  grace:{
    harmony:'G G G C G G G D D G G C G G G/D7 G G',
    melody:`R:8 D3 | G3:8 B3:2 G3:2 | B3:8 A3 | G3:8 E3 | D3:8 D3 |
      G3:8 B3:2 G3:2 | B3:8 A3 | D4:12 | R:8 B3:2 D4:2 |
      D4:8 B3:2 G3:2 | B3:8 A3 | G3:8 E3 | D3:8 D3 |
      G3:8 B3:2 G3:2 | B3:8 A3 | G3:12 | G3:12`
  },
  susanna:{
    harmony:'D7 G G G D7 G G D7 G G G G D7 G G D7 G C C G D7 G G D7 G C C G D7 G G D7 G',
    melody:['R:6 '+pickup,susannaVerse,susannaLine,'A3:6 '+pickup,susannaAnswer,'G3:8',
      'C4 C4 | D4 E4 | B3:2 B3:2 A3:2 G3:2 | A3:6 '+pickup,susannaAnswer,'G3:8',
      'C4 C4 | D4 E4 | B3:2 B3:2 A3:2 G3:2 | A3:6 '+pickup,susannaAnswer,'G3:8'].join(' | ')
  },
  bells:{
    harmony:'C C/Fmaj7 Fmaj7/G7 G7/C C C/Fmaj7 Fmaj7/G7 G7/C C C Fmaj7/C G7 C C Fmaj7/C G7/C',
    melody:[
      'G3:2 E4:2 D4:2 C4:2 G3:8','G3:2 E4:2 D4:2 C4:2 A3:8',
      'A3:2 F4:2 E4:2 D4:2 B3:8','G4:2 G4:2 F4:2 D4:2 E4:8',
      'G3:2 E4:2 D4:2 C4:2 G3:8','G3:2 E4:2 D4:2 C4:2 A3:8',
      'A3:2 F4:2 E4:2 D4:2 G4:2 G4:2 G4:2 G4:2','A4:2 G4:2 F4:2 D4:2 C4:8',
      bellsCall,bellsAnswer,'E4:2 D4:2 D4:2 E4:2 D4 G4',
      bellsCall,bellsAnswer,'G4:2 G4:2 F4:2 D4:2 C4:8'
    ].join(' | ')
  },
  circle:{
    harmony:'D7 G C G/D7 G G C D7 D7 G C G/D7 G G C D7 G',
    melody:`R:12 E3:3 F#3:1 | G3 G3:8 C4:3 D4:1 | E4 E4:8 E4:3 D4:1 |
      C4:6 D4:2 C4 B3 | G3:12 E3:3 F#3:1 |
      G3 G3:8 C4:3 D4:1 | E4 E4:8 C4:3 C4:1 | D4:6 C4:2 D4 E4 | D4:12 D4:3 E4:1 |
      F#4 G4:8 F#4:3 E4:1 | C4 E4:8 C4:3 A3:1 | G3:6 B3:2 A3 F#3 | G3:12 E3:3 F#3:1 |
      G3 B3:8 A3:3 B3:1 | C4 C4:8 C4:3 D4:1 | D4:10 C4:4 B3:2 | G3:16`
  },
  greensleeves:{
    harmony:'Am Am G Am E7 Am G Am/E7 Am C G Am E7 C G Am/E7 Am',
    melody:['R:10 A3:2',greenA,greenCadence,greenA,greenHome,greenB,greenCadence,greenB,
      'C4:3 B3:1 A3:2 G#3:3 F#3:1 G#3:2','A3:12'].join(' | ')
  },
  maple:{
    harmony:ragHarmony+' '+ragHarmony,
    melody:[...ragA,'C4:1 A3:1 B3:2 C4:2 R:2',...ragA,'C4:1 A3:1 B3:2 C4'].join(' | ')
  },
  // Original studies, each with a separate accompaniment and lead part.
  switchyard:{
    harmony:'E5 G5 D5 A5 E5 G5 D5 D5 C5 G5 A5 E5 C5 D5 E5 E5',
    melody:`E3:6 B3:2 D4:2 B3:2 G3 | B3:6 G3:2 D3 G3 | F#3:2 A3:2 D4:6 A3:2 F#3 | E3 A3 C4:2 B3:2 A3 |
      E3:6 B3:2 D4:2 B3:2 G3 | B3:6 G3:2 B3 D4 | A3:2 D4:2 E4 D4 A3 | F#3:8 R A3 |
      C4:6 E4:2 G4 E4 | D4:6 B3:2 G3:8 | A3 C4:2 D4:2 E4:6 D4:2 | B3 G3 E3:8 |
      E4:6 D4:2 C4 G3 | A3:2 D4:2 F#4:6 E4:2 D4 | E4:2 D4:2 B3 G3:2 A3:2 B3 | E3:16`
  },
  riverbend:{
    harmony:'A7 D7 A7 A7 D7 D7 A7 A7 E7 D7 A7/E7 A7',
    melody:`A3:6 C4:4 C#4:2 E4:6 G4 E4:2 | F#4 D4:2 C4:6 A3:6 R:6 |
      A3 C4:2 C#4 E4:2 G4:6 E4:6 | C#4 B3:2 A3:6 G3:6 A3:6 |
      D4:6 F4 F#4:2 A4:6 C5 A4:2 | F#4 D4:2 C4:6 A3 C4:2 D4:6 |
      E4 G4:2 E4:6 C#4 B3:2 A3:6 | R:6 A3 C4:2 C#4 E4:2 G4:6 |
      G#4 B4:2 G#4:6 E4 D4:2 B3:6 | A3 C4:2 D4:6 F#4 E4:2 D4:6 |
      C#4 E4:2 G4:6 G#4 E4:2 D4:6 | C#4 B3:2 A3:6 A2:12`
  },
  iron:{
    harmony:'E5 E5 F5 E5 E5 G5 F5 B5 A5 C5 E5 B5 A5 G5 F5 E5',
    melody:`E3:2 E3:2 B3:6 F3:2 E3 | G3:2 F3:2 E3 D3:2 E3:2 G3 |
      F3:6 C4:2 B3:2 A3:2 F3 | E3 B3:2 A3:2 G3:6 F3:2 |
      E3:2 E3:2 B3:6 F3:2 E3 | G3:6 D4:2 C4 B3 | F3:2 G3:2 A3 C4:2 B3:2 F3 | B2:8 R:2 B3:2 F#3 |
      A3:6 E4:2 C4:2 B3:2 A3 | C4:6 G3:2 E3 G3 | B3:2 E4:2 F4:2 E4:2 B3 G3 | F#3 B3 D#4:8 |
      A3:2 E4:2 C4:6 B3:2 A3 | G3:2 D4:2 B3:6 A3:2 G3 | F3:2 C4:2 A3:2 G3:2 F3:2 E3:2 F3 | E3:16`
  }
};
