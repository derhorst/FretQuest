import {tr} from '../i18n/i18n.ts';
import {course,type Lesson} from './course.ts';
import {workshops} from './workshops.ts';

const lessonsById=new Map(course.map(l=>[l.id,l]));
function resolve(id:string){
  const lesson=lessonsById.get(id);
  if(!lesson)throw Error('Missing lesson '+id);
  return lesson;
}
// Each module lists its learning objectives in playing order, keyed by lesson ID.
function unit(title:string,why:string,check:string,objectives:Record<string,string>){
  return {title,why,check,objectives,lessons:Object.keys(objectives).map(resolve)};
}
function grade(level:string,title:string,tone:string,goal:string,exam:string,units:ReturnType<typeof unit>[]){
  return {level,title,tone,goal,exam:exam.split(' ').map(resolve),units,lessons:units.flatMap(u=>u.lessons)};
}

export const grades=[
  grade(tr('Beginner'),tr("First sounds"),'#f3f5ff',
    tr("Learn to find a string, fret a note and play a two-chord accompaniment."),'basics2 sound1 time2',[
    unit(tr("Find your strings"),
      tr("The thickest string is number 6 and the thinnest is 1. Both are tuned to E, two octaves apart. A circle marks a string you play without fretting."),
      tr("Can you reverse direction without hitting a neighboring string? Let the pick travel only far enough to clear the string."),
      {
        start1:tr("Learn the string numbers and names by playing from low E to high e."),
        start2:tr("Switch between E and F with just enough pressure for a clear note."),
        neck1:tr("Find E, A and D in a changing order without brushing the next string."),
        basics1:tr("Travel across all six strings and turn around without losing your pulse.")
      }),
    unit(tr("Aim and listen"),
      tr("Each fret shortens the vibrating part of the string and raises the pitch. First aim with your eyes, then use your ears to check the result."),
      tr("Hum the note before you play. If the pitch is close but the sound rattles, move the fingertip closer to the fret wire."),
      {
        basics2:tr("Land on the far side of a skipped string without sounding it."),
        basics3:tr("Play E, F and G with two fingers and one open string."),
        ear1:tr("Match a pitch by ear and play it on the right open string."),
        ear9:tr("Recognize the direction of a two-note phrase and echo it.")
      }),
    unit(tr("Two minor shapes"),
      tr("Em and Am share the same two-finger spacing. Moving that pair together leaves your index finger free to complete Am."),
      tr("Pick the thinnest string by itself. If it is muted, arch the nearest finger and try the full shape again."),
      {
        chord1:tr("Build a two-finger shape and let all six strings ring together."),
        sound1:tr("Isolate a buzz or a muted string without releasing Em."),
        chord2:tr("Move the Em shape, add one finger and start your strum on A."),
        check1:tr("Check all five strings of Am, especially the open high e.")
      }),
    unit(tr("Your first accompaniment"),
      tr("Counting out loud separates the pulse from the chord change. A bass note tells the listener which chord is coming."),
      tr("Keep counting while you move. If the new chord arrives late, begin lifting your fingers just after the previous stroke."),
      {
        chord3:tr("Move two fingers together to switch cleanly between Em and Am."),
        beat1:tr("Give Em and Am four even downstrokes each."),
        time1:tr("Change chords halfway through each bar without breaking the count."),
        time2:tr("Pick the bass on beat one and strum on beat three for eight bars.")
      }),
    workshops.strumming,
  ]),
  grade(tr('Beginner'),tr("Open chords and pulse"),'#ffdb62',
    tr("Choose the right bass string, control the strum and keep an eight-bar progression moving."),'sound2 open3 time4',[
    unit(tr("Start on the right string"),
      tr("E uses six strings, A uses five and D uses four. Aim the start of the stroke at the lowest note in each shape."),
      tr("Play just the first string of each chord before a full stroke. Can you leave the thicker strings silent?"),
      {
        check2:tr("Fit three fingers into one fret and keep both open strings clear."),
        sound2:tr("Start on the open D and hear each note of the triangle above it."),
        open1:tr("Move between a line and a triangle while shifting the start of your strum."),
        open2:tr("Hear how a single finger changes E major into E minor.")
      }),
    unit(tr("Keep a finger in place"),
      tr("A finger shared by two shapes can guide the others. Find what stays still before deciding what has to move."),
      tr("Make the change silently twice. Watch for fingers that lift and land on the very same fret."),
      {
        sound4:tr("Use the G string as a guide through three open chords."),
        chord4:tr("Turn Am into C by moving only the ring finger."),
        sound3:tr("Keep the G and high e strings ringing under a full C shape."),
        check3:tr("Balance the two outside G notes with the open strings in between.")
      }),
    unit(tr("Hear the chord quality"),
      tr("The third is the note that separates a major chord from a minor chord. Compare D and Dm on the top string to hear this one-fret change."),
      tr("Try to sing the note that changed. If the bass dominates, lighten the stroke on the thicker strings."),
      {
        open3:tr("Return to G from two different shapes, then play C and D back to back."),
        open4:tr("Hear the top note drop from D to Dm and carry that minor sound into Am."),
        ear4:tr("Identify major or minor by ear, then reproduce the chord."),
        ear7:tr("Use the lowest note and chord quality to name a familiar shape.")
      }),
    unit(tr("Lead with the thumb"),
      tr("Let your thumb mark the bass while the fingers add higher notes. The same separation works when you alternate bass and strums."),
      tr("Tap your foot through the bar. Can you hear the first beat even with your eyes closed?"),
      {
        time3:tr("Give each chord one bass note and two lighter strums in 3/4."),
        pick1:tr("Roll a C chord from the thumb up through three melody strings."),
        pick2:tr("Alternate two bass notes under a steady picking pattern on Em."),
        time4:tr("Leave G and find your way back over eight bars of open chords.")
      }),
    workshops.walks,
  ]),
  grade(tr('Beginner'),tr("Melody and fingerpicking"),'#ffab65',
    tr("Join single notes into phrases and alternate melody, bass and strumming."),'neck4 roll1 final1',[
    unit(tr("Use fretboard landmarks"),
      tr("Use the open string and the third fret as reference points. Say the string and fret before playing, then try naming the pitch first."),
      tr("Can you find the note without sliding into it? Look at the destination before moving your hand."),
      {
        neck2:tr("Locate A, B and C by their distance from the open string."),
        neck3:tr("Find E, F and G in the first three frets of the bass register."),
        neck4:tr("Recall the right fret from a note name and string number."),
        solo1:tr("Give each finger its own fret and keep the hand still as you descend.")
      }),
    unit(tr("Pick in both directions"),
      tr("A downstroke and an upstroke fit inside one beat when playing eighth notes. Keep the movement small as you cross strings."),
      tr("Listen for an upstroke as loud as the downstroke. Try less pick depth if the upstroke catches."),
      {
        solo2:tr("Cross between B and high e without a gap in the melody."),
        beat2:tr("Fit one downstroke and one upstroke into each beat."),
        ear2:tr("Find a heard pitch on high e using the open string as a reference."),
        ear10:tr("Tell a half step from a whole step and play the distance you heard.")
      }),
    unit(tr("Shape a melody"),
      tr("The C major scale is a set of steps you can combine into phrases. Hear the highest note of each phrase and notice where it changes direction."),
      tr("Sing the contour before playing. Keep the space between notes even at the turn."),
      {
        solo3:tr("Play one octave of C major using open strings between fretted notes."),
        solo4:tr("Turn at the upper C once and descend at the same speed."),
        ear11:tr("Hear where a three-note line changes direction and play its shape."),
        ear5:tr("Remember three notes from a starting C and reproduce their order.")
      }),
    unit(tr("Combine bass and melody"),
      tr("The thumb can change strings while the fingers repeat a pattern. In 6/8, hear two main pulses with three smaller notes each."),
      tr("Play the bass part alone, then add the upper notes. Keep the same tempo when switching the shape."),
      {
        beat3:tr("Feel six eighth notes as two groups of three across Am and C."),
        pick3:tr("Keep the picking pattern going through a change from C to Am."),
        roll1:tr("Reverse the treble notes while your thumb alternates bass strings."),
        final1:tr("Combine a bass note and a full chord in a five-bar accompaniment.")
      }),
    workshops.fingerstyle,
  ]),
  grade(tr('Intermediate'),tr("Movable shapes"),'#63e9ac',
    tr("Connect notes smoothly, move power chords and hear the notes inside a minor chord."),'gym2 barre2 technique2',[
    unit(tr("Make both hands count"),
      tr("A hammer-on or pull-off creates a second note with the fretting hand. Keep the first finger planted while the other finger supplies the energy."),
      tr("Compare the volume of both notes. If the second is weak, make a smaller and quicker movement."),
      {
        gym1:tr("Sound a second note with the fretting hand after a single pick stroke."),
        gym2:tr("Pull each finger away cleanly so the lower note stays audible."),
        technique1:tr("Keep the same down-up motion as you move a two-note shape across strings."),
        rock2:tr("Slide the same three-note grip between G5 and A5 and mute unused strings.")
      }),
    unit(tr("Add color to A minor"),
      tr("Start with five notes. A passing E♭ adds blues tension, while B and F complete natural minor. Return to A to hear how each group resolves."),
      tr("Pause on the added note, then play the next scale tone. Can you hear the tension release?"),
      {
        scale1:tr("Play five different notes across three strings and return to A."),
        scale2:tr("Expand the A minor pentatonic to two notes on each string."),
        blues1:tr("Add E♭ between D and E and hear its tension in both directions."),
        scale3:tr("Turn five notes into seven by adding B and F to A minor pentatonic.")
      }),
    unit(tr("Build a reliable barre"),
      tr("Your index finger replaces the nut. Only the strings without another finger in front of it depend on the barre."),
      tr("Test one string at a time. If a string falls under a finger joint, shift the index slightly along the fret and check again."),
      {
        rock1:tr("Grow a two-string mini barre into a full six-string F chord."),
        rock3:tr("Turn an open Am into Bm with a barre at fret two."),
        barre1:tr("Locate the root of F or Bm before committing to the full grip."),
        barre2:tr("Move in and out of F in time with an eight-bar progression.")
      }),
    unit(tr("Hear the distance"),
      tr("An interval measures the distance between two pitches. Playing a chord one note at a time makes the distances inside it audible."),
      tr("Keep the first pitch in your head as the next note sounds. Try singing the pair back before touching the fretboard."),
      {
        ear3:tr("Measure the distance up from A and echo both notes."),
        ear6:tr("Recognize the same intervals descending to a shared A."),
        ear14:tr("Tell a major triad from a minor one when the notes sound separately."),
        technique2:tr("Pick the root, third and fifth before strumming Am and Em.")
      }),
    workshops.rock,
  ]),
  grade(tr('Intermediate'),tr("CAGED and chord tones"),'#72bcff',
    tr("Find the same chord in five positions and turn chord tones into a phrase."),'major2 caged6 color1',[
    unit(tr("Move a major scale"),
      tr("A major scale keeps the same sequence of whole and half steps in every key. Move the entire pattern to change the root."),
      tr("Say the root out loud on each return. Can you land on it without watching the cursor?"),
      {
        scale4:tr("Learn an octave shape you can move without using open strings."),
        major1:tr("Locate the two half steps that give G major its sound."),
        scale5:tr("Transpose your G major fingering to C by moving five frets."),
        major2:tr("Explore the full E shape above and below your starting G.")
      }),
    unit(tr("C, A and G shapes"),
      tr("In CAGED the letter names a familiar fingering. The location of its root tells you which chord you actually hear. Here the root stays C."),
      tr("Find the notes shared by two neighboring shapes. Use one as a landmark when moving your hand."),
      {
        caged1:tr("Find the two roots that define the open C shape."),
        caged2:tr("Keep the bass C fixed while moving from the C shape to the A shape."),
        caged3:tr("Join two shapes through the shared notes at fret five."),
        voicing1:tr("Hear the three middle voices of the A shape alone and together.")
      }),
    unit(tr("Complete the CAGED cycle"),
      tr("The E and D forms carry C higher up the neck. At fret 12 the open-string layout begins again one octave higher."),
      tr("Play the root separately and compare it with the lowest sounding note in the shape."),
      {
        caged4:tr("Find three C notes inside one six-string barre chord."),
        caged5:tr("Connect the E and D shapes using the root on the D string."),
        caged6:tr("Carry the same C major chord up and down the neck in five shapes."),
        voicing2:tr("Compare identical pitches on different strings in three registers.")
      }),
    unit(tr("Make a phrase land"),
      tr("The root, third and fifth are stable landing notes. A suspended chord temporarily replaces the third with its neighbor."),
      tr("Sing the final note before you play. Does it sound settled, or do you want to hear another note?"),
      {
        major3:tr("Pick out G, B and D from the scale to outline a G major chord."),
        major4:tr("Choose four notes, vary their rhythm and finish your phrase on G."),
        ear12:tr("Distinguish Asus2, A and Asus4 by the note on the B string."),
        color1:tr("Resolve suspended notes into A and D without lifting the whole grip.")
      }),
    workshops.triads,
  ]),
  grade(tr('Intermediate'),tr("Across the neck and into blues"),'#c29cff',
    tr("Connect all five major scale positions, outline a twelve-bar blues and answer a phrase."),'link2 link4 shuffle2',[
    unit(tr("Link patterns 1 to 3"),
      tr("An overlapping note gives your hand time to change position. Play the note in both places to hear where the patterns join."),
      tr("Practice the last two notes before the shift and the first two after it until the gap disappears."),
      {
        major5:tr("Use G on the D string to reach the notes around frets four to eight."),
        major6:tr("Connect two G roots across the A and B strings with the C shape."),
        link1:tr("Join the first two positions during a two-octave ascent."),
        link2:tr("Change position by playing the same G on two different strings.")
      }),
    unit(tr("Link patterns 3 to 5"),
      tr("Frets get closer together near the body. Use the double marker at fret 12 to find the octave and shorten your reaches."),
      tr("Try playing one route up and a different route down. Keep the highest G clear and unhurried."),
      {
        major7:tr("Find the octave at fret twelve and play the A shape around it."),
        major8:tr("Orient yourself above fret twelve using the low G on string six."),
        link3:tr("Reach the same high G through two different fingerings."),
        link4:tr("Ascend in pattern four and change position at the top to descend in five.")
      }),
    unit(tr("Navigate twelve bars"),
      tr("In A blues the three main roots are A, D and E. Count the form in three groups of four bars so the change in bar nine is easy to predict."),
      tr("Say the root of the next bar on beat four. Can you keep counting through the final turnaround?"),
      {
        blues2:tr("Hear how A7, D7 and E7 pull a blues away from home and back."),
        blues3:tr("Count a complete twelve-bar form with one chord attack per bar."),
        shuffle1:tr("Walk up to the sixth and come back down to an A7 chord."),
        shuffle2:tr("Lead a four-bar turnaround with roots and fifths in the bass.")
      }),
    unit(tr("Question and answer"),
      tr("Two phrases can share their opening and differ only at the end. A new ending can create tension or bring you back to the chord."),
      tr("Hum the answer during a short silence. Check that the final note sounds intentional when the chord arrives."),
      {
        ear8:tr("Hold five notes in memory by separating them into two small groups."),
        phrase1:tr("Keep the opening of a phrase and give it a new ending."),
        phrase2:tr("Approach the blue note from both sides and hear where it wants to go."),
        phrase3:tr("Aim the last note of each short line at the root of the next chord.")
      }),
    workshops.blues,
  ]),
  grade(tr('Advanced'),tr("Harmony in motion"),'#ff8393',
    tr("Hear individual voices, change key and combine bass, melody and chords in a final study."),'lines1 guide1 study4',[
    unit(tr("Break out of scale order"),
      tr("Thirds skip a scale step, groups of three overlap and sixths cross a string gap. Each gives the same scale a different contour."),
      tr("Sing only the first note of each group. Can you hear the simpler line hidden in the exercise?"),
      {
        major9:tr("Skip one scale note at a time to make a melody in thirds."),
        scale6:tr("Overlap three-note groups to move through a C major octave."),
        bridge1:tr("Connect the ends of a C major scale to the D and E chord shapes."),
        lines1:tr("Hear two lines move together while skipping the G string.")
      }),
    unit(tr("Listen inside a chord"),
      tr("In a II–V–I progression the third or seventh of one chord often stays still or moves one fret into the next. Follow a single voice through the change."),
      tr("Play the upper voice alone, then the chords. Listen for the same line inside the fuller sound."),
      {
        jazz1:tr("Compare C, Cmaj7 and C7 to hear how the seventh changes the chord."),
        jazz2:tr("Move from Dm7 through G7 and hear the tension settle on Cmaj7."),
        guide1:tr("Track the upper voice from F to E through three seventh chords."),
        guide2:tr("Follow C and B on one string while the harmony changes beneath them.")
      }),
    unit(tr("Transpose a cadence"),
      tr("A cadence leads the ear to a resting point. In C the roots are D, G, C. In G they are A, D, G. Their relationship stays the same."),
      tr("Name the destination chord before the first change. If you lose your place, play only the bass line and rebuild."),
      {
        ear13:tr("Identify two chords in order and play back the change."),
        jazz3:tr("Use the bass to guide the same chord progression through C and G."),
        keys1:tr("Isolate the root movement that holds both cadences together."),
        keys2:tr("Play two cadences without bass cues and count the longer tonic chords.")
      }),
    unit(tr("Bring it all together"),
      tr("Learn the bass and chords first, then the single-note line. The final eight bars ask you to switch between both textures and carry the pulse into a new key."),
      tr("Play the transition from bar four to five in isolation. Then try the full study without stopping at the key change."),
      {
        study1:tr("Balance a clear bass line against lighter chords in four bars of C."),
        study2:tr("Break four seventh chords into individual notes and sing each seventh."),
        study3:tr("Move from picked notes to a full strum on the fourth beat of each bar."),
        study4:tr("Combine melody, strumming and a key change in one eight-bar performance.")
      }),
    workshops.arrangement,
  ]),
];
export const ordered=grades.flatMap(g=>g.lessons);
const locations=new Map(grades.flatMap((g,level)=>g.units.flatMap((unit,moduleIndex)=>
  unit.lessons.map((l,i)=>[l.id,{unit,level:level+1,number:moduleIndex+1,position:i+1}] as const))));
// Short original lead-ins use the meter and vocabulary of each final study.
const openings:Record<string,string>={
  time2:'60 Em 60 Em',
  time4:'C Am D D',
  final1:'60 Em 50 Am',
  technique2:'50 42 53 Am 60 52 63 Em',
  color1:'D Dsus4 D D A Asus2 A A',
  shuffle2:'50 42 50 A7 40 32 40 D7',
  study4:'53 42 Cmaj7 Cmaj7 50 53 Am7 Am7'
};
export function levelCheck(level:number):Lesson[]{
  const [first,second,final]=grades[level-1].exam;
  return [first,second,{...final,steps:[...openings[final.id].split(' '),...final.steps]}];
}
export function lessonLocation(lesson:Lesson){
  return locations.get(lesson.id)!;
}
const unitTitles=new Set(grades.flatMap(g=>g.units.map(u=>u.title.toLowerCase())));
export function findLessons(lessons:Lesson[],query:string){
  const search=query.trim().toLowerCase();
  // An exact module name selects that module, including in the topic view.
  if(unitTitles.has(search))return lessons.filter(l=>lessonLocation(l).unit.title.toLowerCase()===search);
  const words=search.split(/\s+/);
  return lessons.filter(l=>{
    const {unit}=lessonLocation(l);
    const text=[l.title,l.path,l.tip,unit.title,unit.objectives[l.id]].join(' ').toLowerCase();
    return words.every(word=>text.includes(word));
  });
}

// Keep the selected order even after the completed lesson leaves the open-only list.
export function nextLesson(current:Lesson,topics:boolean,query:string,unfinished:boolean,progress:Record<string,number>){
  const order=topics?ordered.filter(l=>l.path===current.path):ordered;
  const i=order.findIndex(l=>l.id===current.id);
  if(i<0)return;
  return findLessons(order.slice(i+1),query).find(l=>!unfinished||!progress[l.id]);
}
