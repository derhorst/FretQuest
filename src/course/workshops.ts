import type {Lesson} from './course.ts';
import {tr} from '../i18n/i18n.ts';
import {drills} from './ear-drills.ts';

type Study=Lesson & {objective:string};
type Pattern=Pick<Lesson,'rhythm'|'picking'|'strum'|'hold'|'relaxedTiming'>;

function study(id:string,path:string,requires:string,title:string,objective:string,tip:string,sequence:string,pattern:Pattern={}):Study{
  return {id,path,requires:requires.split(' '),title,objective,tip,steps:sequence.split(' '),recall:false,rhythm:'quarters',...pattern};
}

function byEar(number:number,requires:string,objective:string):Study{
  const {title,tip,options}=drills[number-3];
  return {id:'ear'+number,path:tr('Ear training'),requires:[requires],title,tip,objective,recall:false,
    steps:options.slice(0,3).flatMap(o=>o.steps)};
}

function workshop(title:string,why:string,check:string,lessons:Study[]){
  return {title,why,check,lessons,objectives:Object.fromEntries(lessons.map(l=>[l.id,l.objective]))};
}

const strumming=tr("Strumming");
const walks=tr("Bass runs");
const picking=tr('Fingerpicking');
const rock=tr('Barre chords and rock');
const triads=tr("Triads");
const arranging=tr("Arranging");

// Each level closes with a practical module. Keep its goals and exercises together.
export const workshops={
  strumming:workshop(tr("Your first upstrokes"),
    tr("The hand moves down on each number and up on each “and”. A dash means pass the strings without touching them. Let the previous chord ring."),
    tr("Say all eight counts while moving your hand. Can you add the upstroke without speeding up the next downstroke?"),[
    study('strum1',strumming,'beat1',tr("One upstroke on Em"),
      tr("Add a single upstroke after beat four."),
      tr("Hold Em for two bars. Play four downstrokes. On the way back from four, brush up from thin e. Go straight into the next one."),
      'Em Em Em Em Em Em Em Em Em Em',{strum:'D-D-D-DU'}),
    study('strum2',strumming,'strum1',tr("Two light upstrokes"),
      tr("Catch the strings on the way up after beats two and four."),
      tr("Stay on Am and start each downstroke on the A string. Count one, two-and, three, four-and. Keep the pick shallow on the return."),
      'Am Am Am Am Am Am Am Am Am Am Am Am',{strum:'D-DUD-DU'}),
    study('strum3',strumming,'strum2 time1',tr("Make room for the change"),
      tr("Use a silent return stroke to change from Em to Am."),
      tr("Play the upstroke after two. After four let the hand come back without touching the strings. Use that space to move the two fretting fingers together."),
      'Em Em Em Em Em Am Am Am Am Am Em Em Em Em Em Am Am Am Am Am',{strum:'D-DUD-D-'}),
    study('strum4',strumming,'strum3',tr("Change on beat three"),
      tr("Keep the strum going through a change in the middle of the bar."),
      tr("Change shapes on three. The first upstroke comes after the change, so the new grip gets two quick strokes. Reverse the order in bar three."),
      'Em Em Am Am Am Em Em Am Am Am Am Am Em Em Em Am Am Em Em Em',{strum:'D-D-DUD-'})
  ]),
  walks:workshop(tr("Connect chords with a bass line"),
    tr("A short line can lead the ear to the next root. Each bar starts on a chord. Pick only the written string while the bass travels."),
    tr("Sing just the bass line. Can you hear the next chord coming before your hand lands?"),[
    study('walk1',walks,'open3',tr("Down the low E string"),
      tr("Connect G to Em through F♯ on string six."),
      tr("Strum G once. Pick frets 3, 2 and open on low E. Leave that string ringing as you form Em for the next bar. Walk back up to G."),
      'G 63 62 60 Em 60 62 63 G 63 62 60 Em 60 62 63'),
    study('walk2',walks,'walk1 chord4',tr("A moving bass under C"),
      tr("Walk from C to Am on the A string while keeping the top C in place."),
      tr("Keep the index finger on fret 1 of the B string. Play C, then use ring, middle and open on the A string. Rebuild Am as the open A rings."),
      'C 53 52 50 Am 50 52 53 C 53 52 50 Am 50 52 53'),
    study('walk3',walks,'walk2',tr("A bass pickup on four"),
      tr("Place a single connecting note just before each chord change."),
      tr("Strum on 1, 2 and 3. Pick just the bass note on 4. If you miss it, keep counting and join in on the next beat."),
      'G G G 62 Em Em Em 62 G G G 62 Em Em Em 60 C C C 52 Am Am Am 52 C C C 52 Am Am Am 50',{relaxedTiming:true}),
    study('walk4',walks,'walk3',tr("Eight bars with two bass runs"),
      tr("Switch from moving bass to steady chords without losing the count."),
      tr("Start the two runs in bars one and three. In bars five and six, shorten each run to a single pickup on four. Finish with four strokes each on D and G."),
      'G 63 62 60 Em Em Em Em C 53 52 50 Am Am Am Am G G G 62 Em Em Em 42 D D D D G G G G')
  ]),
  fingerstyle:workshop(tr("A steady thumb and a moving melody"),
    tr("The thumb takes the bass strings. Assign index to G, middle to B and ring to high e. Keep each finger near its string while the thumb changes strings."),
    tr("Listen to the example, then tap only the thumb notes on your knee. Can you keep that pulse when you add the melody?"),[
    study('finger1',picking,'pick2',tr("The thumb plays alone"),
      tr("Keep a quarter-note bass going across a change from C to Am."),
      tr("Pluck A and D alternately with your thumb. Leave the middle finger at fret 2 of D through both shapes. Only the bass on A changes."),
      '53 42 53 42 50 42 50 42 53 42 53 42 50 42 50 42',{picking:['C','Am','C','Am']}),
    study('finger2',picking,'finger1',tr("Fill the gaps with one finger"),
      tr("Play the same bass and add a high C between every two beats."),
      tr("Keep the bass on the numbers. Pick the B string with your middle finger on each “and”. Listen for a steady high C as the chord changes underneath."),
      '53 21 42 21 53 21 42 21 50 21 42 21 50 21 42 21',{rhythm:'eighths',picking:['C','Am']}),
    study('finger3',picking,'finger2 roll1',tr("Move the melody over the bass"),
      tr("Alternate three treble strings above a constant thumb pattern."),
      tr("Pick G, B, high e and B between the four bass notes. Let the ring finger bring out the highest note. Repeat the same motion on Am."),
      '53 30 42 21 53 10 42 21 50 32 42 21 50 10 42 21',{rhythm:'eighths',picking:['C','Am']}),
    study('finger4',picking,'finger3 beat3',tr("A rolling accompaniment in 6/8"),
      tr("Fit two treble notes between each pair of bass notes over four chords."),
      tr("Count ONE two three FOUR five six. Play the thumb on one and four. Let high e fall back to B at the end of each bar. Move the bass to string six for Em and G."),
      '53 30 21 42 10 21 50 32 21 42 10 21 60 30 20 42 10 20 63 30 20 40 13 20',{rhythm:'sixEight',picking:['C','Am','Em','G']})
  ]),
  rock:workshop(tr("Rock rhythm and syncopation"),
    tr("A chord can begin between foot taps and ring across the next tap. The hand still passes the strings on the silent downstroke."),
    tr("Tap all four beats. Does the foot still land on three when the pick misses the strings?"),[
    study('groove1',rock,'strum4 open2',tr("Leave beat three ringing"),
      tr("Sustain an upstroke across beat three, then catch the next upstroke."),
      tr("Play down on one and two. Come up just after two, swing past the strings on three, then play up again and down on four. Listen for two upstrokes in a row."),
      'Em Em Em Em Em E E E E E',{strum:'D-DU-UD-'}),
    study('groove2',rock,'groove1 rock2',tr("A short stroke on three strings"),
      tr("Bring the same offbeat rhythm to G5 and A5."),
      tr("Play only strings six to four. Rest the side of your index finger against the treble strings to keep them quiet. Slide the whole grip two frets after four."),
      'G5 G5 G5 G5 G5 A5 A5 A5 A5 A5',{strum:'D-DU-UD-'}),
    study('groove3',rock,'groove2',tr("Move the root to string five"),
      tr("Move a power chord across the neck without sounding low E."),
      tr("Start at fret 3. Move G5 one string toward the floor to get C5. Touch low E with the tip of your index finger. Repeat with A5 and D5 at fret 5."),
      'G5 G5 C5 C5 A5 A5 D5 D5 D5 D5 A5 A5 C5 C5 G5 G5',{strum:'D-D-D-D-'}),
    study('groove4',rock,'groove3',tr("Two shapes across the backbeat"),
      tr("Change strings on the upstroke just before beat three."),
      tr("Play two downstrokes on the first grip. Land the second grip early on the next upstroke. Let it ring over beat three. On the way back reverse the string change."),
      'G5 G5 C5 C5 C5 A5 A5 D5 D5 D5 D5 D5 A5 A5 A5 C5 C5 G5 G5 G5',{strum:'D-DU-UD-'})
  ]),
  triads:workshop(tr("Three strings, a whole chord"),
    tr("A triad contains a root, a third and a fifth. Its lowest note can be any of the three. The letter after the slash names that bass note."),
    tr("Play only strings three, two and one. Can you point to C in each shape before strumming?"),[
    study('triad1',triads,'voicing1',tr("Find C inside an open chord"),
      tr("Isolate G, C and E and hear them together as C/G."),
      tr("Leave your index finger on fret 1 of the B string. Pick G, B and high e, then brush only those three strings. Reverse the picking order and listen for C in the middle."),
      '30 21 10 C/G 10 21 30 C/G 30 21 10 C/G',{hold:'bar'}),
    study('triad2',triads,'triad1',tr("One fret between major and minor"),
      tr("Change C major into C minor by lowering the middle voice."),
      tr("Hold high e at fret 3 and G at fret 5. On the B string compare fret 5 with fret 4. Pick all three notes before each strum. E drops to E♭ while C and G stay put."),
      '35 25 13 C:triad 35 24 13 Cm:triad 13 24 35 Cm:triad 13 25 35 C:triad',{hold:'bar'}),
    study('triad3',triads,'triad2 caged4',tr("Three positions of C major"),
      tr("Move the lowest voice from G through C to E without changing the chord."),
      tr("Pick from string three to one, then strum the three notes. For C/E flatten your index finger across the two thin strings at fret 8. Find C on a different string in each shape."),
      '30 21 10 C/G 35 25 13 C:triad 39 28 18 C/E 35 25 13 C:triad',{hold:'bar'}),
    study('triad4',triads,'triad3',tr("Small moves through C, F and G"),
      tr("Follow the bass on the G string through three nearby shapes."),
      tr("Pick the G string before each three-string chord. Keep C at fret 5 for the first two grips. Move down one fret to B for G/B and hear it rise back to C."),
      '35 C:triad 35 F/C 34 G/B 35 C:triad 35 Am/C 35 F/C 34 G/B 35 C:triad',{hold:'bar',rhythm:'halves'})
  ]),
  blues:workshop(tr("Hear the changes in a blues"),
    tr("The major third and the minor seventh give a dominant seventh chord its pull. Aim at one of these two notes when the harmony moves."),
    tr("Play the single notes alone. Can a listener tell when the blues leaves A and when it returns?"),[
    byEar(15,'blues2',tr("Recognize the extra tension of a dominant seventh, then play the chord.")),
    study('aim1','Blues','ear15',tr("Aim at the third"),
      tr("Approach each major third from the fret below."),
      tr("Strum the seventh chord on one. Play the minor third on two and raise it one fret on three. Strum again on four and listen for that higher note inside the chord."),
      'A7 21 22 A7 D7 11 12 D7 E7 30 31 E7 A7 21 22 A7'),
    study('aim2','Blues','aim1',tr("Follow the flat seventh"),
      tr("Hear G in A7, C in D7 and D in E7."),
      tr("Play the root, the flat seventh and the full chord twice. Listen to the seventh as the other strings join it. Keep your picking hand close for the return to the bass."),
      '50 30 A7 A7 40 21 D7 D7 60 40 E7 E7 50 30 A7 A7'),
    study('aim3','Blues','aim2 shuffle2',tr("Twelve bars with an answer"),
      tr("Answer each chord with its third or seventh on beat three."),
      tr("Give the chord two beats and the answer two beats. Count three lines of four bars. Start the last line on E7 and leave the final D hanging over the turnaround."),
      'A7 22 A7 30 A7 22 A7 30 D7 12 D7 21 A7 22 A7 30 E7 31 D7 21 A7 22 E7 23',{rhythm:'halves'})
  ]),
  arrangement:workshop(tr("A part for a second guitar"),
    tr("With another player covering the bass you can choose a compact voicing for its top note. The notes on thin e can form a melody of their own."),
    tr("Sing the top line without the chords. Does it still stand out when you play all three voices?"),[
    byEar(16,'triad3',tr("Identify which chord tone is at the bottom of a broken major triad.")),
    study('arrange1',arranging,'ear16',tr("Keep C in the bass"),
      tr("Change harmony three times above C at fret 5."),
      tr("Stay on the three thin strings. C, Am/C and F/C all have C on the G string. Play it before each chord. Use a short barre across fret 5 for Am/C."),
      '35 C:triad 35 Am/C 35 F/C 35 C:triad 35 F/C 35 Am/C 35 F/C 35 C:triad',{hold:'bar',rhythm:'halves'}),
    study('arrange2',arranging,'arrange1',tr("Choose the highest voice"),
      tr("Trace G, A, B and C on high e and put a chord below each."),
      tr("Pick frets 3, 5, 7 and 8 on high e, answering each note with a triad. Descend along the same frets. The highest note of each chord should match the note you just played."),
      '13 C:triad 15 F/C 17 G/D 18 C/E 18 C/E 17 G/D 15 F/C 13 C:triad',{hold:'bar',rhythm:'halves'}),
    study('arrange3',arranging,'arrange2 study4',tr("Eight bars for two voices"),
      tr("Frame each triad with its bass and melody notes over eight bars."),
      tr("Pick the lowest voice, brush all three strings, pick the highest voice and brush again. Let the top line rise for four bars. On the way down change the harmony under A from F/C to Am/C."),
      '35 C:triad 13 C:triad 35 F/C 15 F/C 37 G/D 17 G/D 39 C/E 18 C/E 39 C/E 18 C/E 37 G/D 17 G/D 35 Am/C 15 Am/C 35 C:triad 13 C:triad',{hold:'bar'})
  ])
};
