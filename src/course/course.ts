import {studies} from './course-studies.ts';
import {workshops} from './workshops.ts';
import {tr} from '../i18n/i18n.ts';
import {drills} from './ear-drills.ts';
import {majorLessons} from './major-course.ts';
// Numeric steps start with the string (1 = high E), followed by the fret.
export type Lesson={id:string;path:string;title:string;tip:string;steps:string[];requires:string[];recall:boolean;
  rhythm?:'halves'|'quarters'|'eighths'|'waltz'|'sixEight';hold?:boolean|'bar';
  /** Start slower and allow a wider timing window for this exercise. */
  relaxedTiming?:boolean;
  /** Simpler opening passes before the full pattern in multi-round practice. */
  warmup?:{rounds:number;steps:string[];tip:string};
  // Eight hand movements per bar (D/U or - for a silent pass), or one held grip per picking bar.
  strum?:string;picking?:string[]};
export const course:Lesson[]=[];
// These branches introduce a technique before the other exercises in their topic.
const branches:Record<string,string[]>={sound4:['sound2','open2'],rock2:['chord4']};
const guidance:Record<string,Pick<Lesson,'picking'|'strum'|'relaxedTiming'|'warmup'>>={
  beat1:{strum:'D-D-D-D-'},
  beat2:{strum:'DUDUDUDU',relaxedTiming:true,warmup:{
    rounds:2,steps:'40 42 40 42 40 42 40 42'.split(' '),
    tip:tr('Stay on the D string. Pick down on the open string with each click. On “&”, press fret 2 with your middle finger and pick up.')
  }},
  beat3:{picking:['Am','C']},
  pick1:{picking:['C']},pick2:{picking:['Em']},pick3:{picking:['C','Am']}
};
function path(name:string,id:string,requires:string[],rows:[string,string,string,boolean?][],order?:number[]){
  // Reorder the listening path without changing existing progress keys.
  for(const number of order??rows.map((_,i)=>i+1)){
    const [title,tip,sequence,recall=false]=rows[number-1];
    const key=id+number;
    course.push({id:key,path:name,title,tip,steps:sequence.split(' '),requires:branches[key]??requires,recall,...guidance[key]});
    requires=[key];
  }
}
path(tr('Beginner'),'start',[],[
  [tr('Your six strings'),tr('Tune to E A D G B e without a capo. Pluck each string from thickest to thinnest. ○ means play the string open.'),'60 50 40 30 20 10'],
  [tr('Your first fret'),tr('Place your index finger just behind the first fret on the thinnest string. Alternate between open and fretted notes. If it buzzes, move closer to the fret.'),'10 11 10 11 10']
]);
path(tr('Fretboard'),'neck',['start2'],[
  [tr('The bass strings'),tr('Find the three thickest strings. Low E is string 6, A is 5 and D is 4. Let only one string ring at a time.'),'60 40 50 40 60 50',true],
  [tr('Three notes on A'),tr('Each fret raises the pitch by a semitone. Play open A, B at fret 2 and C at fret 3. Use your middle and ring fingers.'),'50 52 53 52 50 53'],
  [tr('Finding your way'),tr('On the low E string, F is at fret 1 and G at fret 3. Remember G by the first large fret marker.'),'60 61 63 61 63 60'],
  [tr('String master'),tr('Find the notes on the strings from memory. If you\'re stuck, use the tip.'),'63 53 50 61 52 60 40 53',true]
]);
path(tr('Melody'),'solo',['start2'],[
  [tr('Moving fingers independently'),tr('On the high E-string, each finger has a fret. Start with the index finger in the first fret and end with the little finger in the fourth.'),'11 12 13 14 13 12 11'],
  [tr('Changing strings'),tr('Alternate slowly between the two thinnest strings. Mute the previous note with your picking hand.'),'20 21 23 10 11 13 11 10 23 21 20'],
  [tr('C major ascending'),tr('Play from C to high C. Use your index finger for fret 1, middle finger for fret 2 and ring finger for fret 3.'),'53 40 42 43 30 32 20 21'],
  [tr('Up the scale and back'),tr('Play the scale up and back down. Count evenly and alternate your index and middle fingers as you pick.'),'53 40 42 43 30 32 20 21 20 32 30 43 42 40 53']
]);
path(tr('Chords'),'chord',['start2'],[
  [tr('E minor'),tr('Fret the A and D strings at fret 2 with your middle and ring fingers. Strum all six strings gently three times. Mute briefly between strums.'),'Em Em Em'],
  [tr('A minor'),tr('Move both fingers one string toward the floor. Put your index finger on the B string at fret 1. Strum from the A string.'),'Am Am Am'],
  [tr('The first change'),tr('Switch between the two minor chords. Keep your fingers close to the strings and move them together.'),'Em Am Em Am Em Am'],
  [tr('Switching to C major'),tr('Keep your index and middle fingers in place as you switch from Am to C. Only your ring finger moves.'),'Am C Am C Am C']
]);
// Shapes are named for their open form. Every voicing here sounds C major.
export const caged=new Map<string,[string,string]>([
  ['C:C',['x 3 2 0 1 0','-32-1-']],
  ['C:A',['x 3 5 5 5 3','-12341']],
  ['C:G',['8 7 5 5 5 x','43111-']],
  ['C:E',['8 10 10 9 8 8','134211']],
  ['C:D',['x x 10 12 13 12','--1243']]
]);
path('CAGED','caged',['start2'],[
  [tr('C shape · open position'),tr('CAGED connects five major chord shapes along the neck. Each letter names a shape. Here every shape produces C major.'),'53 21 C:C 53 C:C'],
  [tr('A shape · fret 3'),tr('Keep C on the A string. Your index finger takes the place of the nut in the open A shape.'),'53 35 C:A C:C C:A'],
  [tr('G shape · fret 5'),tr('You know the three notes at fret 5 from the A shape. Now play them with your index finger.'),'35 68 C:G C:A C:G'],
  [tr('E shape · fret 8'),tr('Barre fret 8 starting at low C. Add an E major shape and check each string.'),'68 410 18 C:E C:G C:E'],
  [tr('D shape · fret 10'),tr('The root on the D string at fret 10 connects the E and D shapes. Build a D shape above it.'),'410 213 C:D C:E C:D'],
  [tr('Connect all five shapes'),tr('Play C major up and down the neck. Listen to the change in tone. The pattern repeats at fret 12.'),'C:C C:A C:G C:E C:D C:E C:G C:A C:C']
]);
const bothWays=(up:string)=>[up,...up.split(' ').slice(0,-1).reverse()].join(' ');
path(tr('Scales'),'scale',['start2'],[
  [tr('A minor pentatonic'),tr('The minor pentatonic scale has five distinct notes. Play A, C, D, E and G up to the next A.'),'65 68 55 57 45 47 45 57 55 68 65'],
  [tr('The full box'),tr('Extend the pentatonic scale across all six strings. Play two notes on each string.'),bothWays('65 68 55 57 45 47 35 37 25 28 15 18')],
  [tr('A natural minor'),tr('Add B and F to the pentatonic scale. Listen for the half steps B–C and E–F.'),bothWays('65 67 68 55 57 58 45 47')],
  [tr('G major · movable shape'),tr('Start with your middle finger on G at fret 3. Listen for the half steps B–C and F♯–G.'),bothWays('63 65 52 53 55 42 44 45')],
  [tr('C major · shifting positions'),tr('Move the G major pattern up five frets. Start with your middle finger on C at fret 8.'),bothWays('68 610 57 58 510 47 49 410')],
  [tr('C major in groups of three'),tr('Play three adjacent notes. Start each new group one note higher and keep a steady pulse.'),bothWays('68 610 57 610 57 58 57 58 510 58 510 47 510 47 49 47 49 410')]
]);
path(tr('Major scales · five positions'),'major',['scale4'],majorLessons);
path(tr('Open chords'),'open',['chord1'],[
  [tr('Switching between A and D'),tr('Line up three fingers for A. Form a triangle for D and strum from the D string.'),'A D A D A D'],
  [tr('E major and E minor'),tr('Lift just your index finger from E major. Listen for the difference between the major and minor third.'),'E Em E Em E Em'],
  [tr('Connecting G, C and D'),tr('Form the whole chord before you strum. Skip the two lowest strings for D.'),'G C G D G C D G'],
  [tr('D minor and A minor'),tr('For D minor, place your index finger on the high e string at fret 1. Then switch to A minor.'),'D Dm Am Dm D Am']
]);
path(tr('Rhythm'),'beat',['chord3'],[
  [tr('Steady quarter notes'),tr('Count to four out loud. Play a downstroke on each count and switch chords after four beats.'),'Em Em Em Em Am Am Am Am'],
  [tr('Alternate picking in eighth notes'),tr('On the D string, play 0–2–3–2 twice. Pick down on each click and up on “&”. Keep your middle finger on fret 2 while your ring finger plays fret 3.'),'40 42 43 42 40 42 43 42'],
  [tr('Feeling 6/8'),tr('Accent the first and fourth notes. Count two groups of three beats.'),'50 32 21 42 32 21 53 30 21 42 30 21']
]);
path('Fingerpicking','pick',['chord4'],[
  [tr('Thumb and finger'),tr('Hold C. Play the bass note with your thumb, then pick the higher strings with your index, middle and ring fingers.'),'53 30 21 10 53 30 21 10'],
  [tr('Alternating bass'),tr('Hold Em. Alternate your thumb between the low E and D strings. Pick the higher strings in between.'),'60 30 42 20 60 30 42 20'],
  [tr('Bass across two chords'),tr('Keep your picking hand moving the same way. Switch from C to Am after eight notes.'),'53 30 21 10 42 30 21 10 50 32 21 10 42 32 21 10']
]);
path(tr('Barre chords and rock'),'rock',['chord4'],[
  [tr('Small and full F shapes'),tr('Start with the four thinnest strings. Roll your index finger slightly onto its side to form the barre.'),'Fsmall Fsmall F Fsmall F'],
  [tr('Moving power chords'),tr('Play the root, fifth and octave. Move the shape as a unit and mute the unused strings.'),'G5 A5 G5 A5 G5'],
  [tr('A-string barre chords'),tr('Move the open Am shape up two frets to B minor. Use your index finger for the barre.'),'Am Bm Am Bm Am Bm']
]);
path('Blues','blues',['scale1'],[
  [tr('The blue note'),tr('Add the flat fifth to the A minor pentatonic scale. Listen for the tension of the blue note.'),bothWays('65 68 55 56 57 45 47')],
  [tr('Three seventh chords'),tr('Play the I, IV and V chords in A as dominant sevenths. Briefly mute all strings before each change.'),'A7 D7 A7 E7 D7 A7'],
  [tr('Twelve bars in A'),tr('Each strum lasts one bar. Count four beats per chord. Listen for the return to the tonic and the tension in the final bar.'),'A7 A7 A7 A7 D7 D7 A7 A7 E7 D7 A7 E7']
]);
path(tr('Jazz and Harmony'),'jazz',['blues2'],[
  [tr('Major seventh chords'),tr('Compare the sound of the major seventh with a plain major chord.'),'C Cmaj7 C Cmaj7 C7 Cmaj7'],
  ['II–V–I in C',tr('Play Dm7, G7 and Cmaj7. Pay attention to the tension of the G7 and how it comes off with the switch to the Cmaj7.'),'Dm7 G7 Cmaj7 Dm7 G7 Cmaj7'],
  [tr('II–V–I in two keys'),tr('Switch from C major to G major. The chord functions stay the same. Play each root first, then the whole chord.'),'40 Dm7 63 G7 53 Cmaj7 50 Am7 40 D7 63 Gmaj7']
]);
path(tr('Sound control'),'sound',['chord1'],[
  [tr('E minor one string at a time'),tr('Hold Em and pick one string at a time. Listen for muted or buzzing strings, then strum the full chord.'),'Em 60 52 42 30 20 10 Em'],
  [tr('Clean D major'),tr('Strum from the D string. Check each note and keep your fingers arched.'),'D 40 32 23 12 D'],
  [tr('C major without buzzing'),tr('Play C from the A string. Keep your fingers clear of neighboring strings and check each note.'),'C 53 42 30 21 10 C'],
  [tr('Anchor fingers for A, D and E'),tr('Keep your index finger on the G string as you change chords. Slide it to the correct fret for E.'),'AnchorA D AnchorA E AnchorA D E AnchorA']
]);
path(tr('Fretting hand'),'gym',['solo1'],[
  [tr('Hammer-ons with three fingers'),tr('Keep your index finger on fret 1 of the B string. Pick the first note of each pair and hammer the next finger down quickly. No second pick stroke is needed.'),'21 22 21 23 21 24'],
  [tr('Pull-offs to the index finger'),tr('Fret both notes in advance. Pick the higher note and pull your finger slightly sideways. Keep your index finger at fret 1. Let both notes ring for the same length of time.'),'24 21 23 21 22 21']
]);
path(tr('Ear training'),'ear',['neck1'],[
  [tr('Recognize open strings'),tr('Listen to the note and try to match it to an open string. Then play that string.'),'60 50 40 30 20 10',true],
  [tr('Find a note on one string'),tr('Compare the pitch with the open high e string. Move up one fret at a time until the notes match.'),'10 11 12 13 14',true],
  ...drills.map((d):[string,string,string]=>[d.title,d.tip,d.options.slice(0,3).flatMap(o=>o.steps).join(' ')])
],[1,9,4,7,2,10,11,5,3,6,14,12,8,13]);
course.push(...studies,...Object.values(workshops).flatMap(w=>w.lessons));
path(tr('Beginner finale'),'final',['neck4','solo4','chord4'],[
  [tr('Your first play-along'),tr('Play the single note and then the whole chord. Keep the two attacks distinct.'),'60 Em 50 Am 53 C 50 Am 60 Em']
]);

path(tr('CAGED & scales'),'bridge',['caged6','scale6'],[
  [tr('From note to chord'),tr('Play C major up to the octave. Play the D shape at the top, descend and finish on C.'),'68 610 57 58 510 47 49 410 C:D 410 49 47 510 58 57 610 68 C:E']
]);

export type Progress=Record<string,number>;
export const recommended=(l:Lesson,p:Progress)=>l.requires.every(id=>p[id]>0);
