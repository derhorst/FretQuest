import {tr} from '../i18n/i18n.ts';
import type {Lesson} from './course.ts';

// The notation and pitch judge use the same string numbering as course.ts.
export const studies:Lesson[]=[
  {
    id:'basics1',path:tr("String control"),requires:['neck1'],recall:false,rhythm:'quarters',
    title:tr("Back down the strings"),
    tip:tr("Begin on thin e. Pick each open string down to low E, then climb back to thin e. Rest the pick against the next string to feel the spacing."),
    steps:'10 20 30 40 50 60 60 50 40 30 20 10'.split(' ')
  },
  {
    id:'basics2',path:tr("String control"),requires:['basics1'],recall:false,rhythm:'quarters',
    title:tr("Skip a string"),
    tip:tr("Play pairs of open strings with a silent string between them. Look at the landing string before you move. If two notes sound together, stop the first with the side of your hand."),
    steps:'60 40 60 40 50 30 50 30 40 20 40 20 30 10 30 10'.split(' ')
  },
  {
    id:'basics3',path:tr("String control"),requires:['basics2'],recall:false,rhythm:'quarters',
    title:tr("Three sounds on thin e"),
    tip:tr("Use the open string for E, your index finger for F at fret 1 and your ring finger for G at fret 3. Keep the index finger down as you reach for G. Listen for the smaller step from E to F."),
    steps:'10 11 13 11 10 13 11 10 13 11 13 10'.split(' ')
  },
  {
    id:'check1',path:tr("Sound control"),requires:['chord2'],recall:false,hold:true,
    title:tr("Clear notes in A minor"),
    tip:tr("Strum Am from the A string, then check each string. If the high e is silent, curl the finger on the B string so its side clears the e. Finish with one flowing strum."),
    steps:'Am 50 42 32 21 10 Am'.split(' ')
  },
  {
    id:'check2',path:tr("Sound control"),requires:['check1'],recall:false,hold:true,
    title:tr("Make room for A major"),
    tip:tr("Fit three fingertips into fret 2 on the D, G and B strings. Play the open A first when checking the strings. Keep the thinnest string clear and leave low E silent."),
    steps:'A 50 42 32 22 10 A'.split(' ')
  },
  {
    id:'check3',path:tr("Sound control"),requires:['check2'],recall:false,hold:true,
    title:tr("G major from bass to treble"),
    tip:tr("Build G from the two thick strings, then add your little finger on high e. Check the three open strings in the middle. Both outside strings should sound G in different octaves."),
    steps:'G 63 52 40 30 20 13 G'.split(' ')
  },
  {
    id:'time1',path:tr("Rhythm"),requires:['beat1'],recall:false,rhythm:'quarters',strum:'D-D-D-D-',
    title:tr("Two beats per chord"),
    tip:tr("Count four steady beats. Play Em twice and Am twice per bar. Prepare the new shape just after beat two, then reverse the order for the last two bars."),
    steps:'Em Em Am Am Em Em Am Am Am Am Em Em Am Am Em Em'.split(' ')
  },
  {
    id:'time2',path:tr("Rhythm"),requires:['time1'],recall:false,rhythm:'halves',hold:'bar',
    title:tr("Bass and brush"),
    tip:tr("Hold the shape for the entire bar. Pick the lowest sounding string on beat one, let it ring for two beats and brush the chord on beat three. Start on string 6 for Em and 5 for Am."),
    steps:'60 Em 50 Am 50 Am 60 Em 50 Am 60 Em 60 Em 50 Am'.split(' ')
  },
  {
    id:'time3',path:tr("Rhythm"),requires:['time2'],recall:false,rhythm:'waltz',hold:'bar',
    title:tr("Three beats to a bar"),
    tip:tr("Count ONE two three. Play the bass on one, then two lighter strums on two and three. Move from C through Am and D to G. Give each chord exactly three counts."),
    steps:'53 C C 50 Am Am 40 D D 63 G G'.split(' ')
  },
  {
    id:'time4',path:tr("Rhythm"),requires:['time3'],recall:false,rhythm:'halves',strum:'D---D---',
    title:tr("Eight bars of open chords"),
    tip:tr("Strum on one and three. The first four bars move away from G. The second four bring you home through Am and D. Count through the repeated C so the second half starts on time."),
    steps:'G G D D Em Em C C C C Am Am D D G G'.split(' ')
  },
  {
    id:'roll1',path:tr("Fingerpicking"),requires:['pick3'],recall:false,rhythm:'eighths',picking:['C','Am'],
    title:tr("Turn the picking pattern around"),
    tip:tr("Hold C for one bar and Am for the next. After the thumb plays the bass, pick high e, B and G in that order. On beat three move just the thumb to the D string."),
    steps:'53 10 21 30 42 10 21 30 50 10 21 32 42 10 21 32'.split(' ')
  },
  {
    id:'technique1',path:tr("Fretting hand"),requires:['gym2'],recall:false,rhythm:'eighths',
    title:tr("Cross strings in pairs"),
    tip:tr("Use index and ring fingers on frets 5 and 7. Start each pair with a downstroke and finish with an upstroke. Cross to the next string without lifting your fingers far from the neck."),
    steps:'45 47 35 37 25 27 15 17 17 15 27 25 37 35 47 45'.split(' ')
  },
  {
    id:'technique2',path:tr("Fretting hand"),requires:['technique1'],recall:false,rhythm:'quarters',
    title:tr("Spell a minor chord"),
    tip:tr("Pick A, C and E before strumming Am. Do the same with E, G and B for Em. Say root, minor third, fifth as you play. The strum combines the three sounds you just heard."),
    steps:'50 53 42 Am 60 63 52 Em 50 53 42 Am 60 63 52 Em'.split(' ')
  },
  {
    id:'barre1',path:tr("Barre chords and rock"),requires:['rock3'],recall:false,rhythm:'halves',hold:'bar',
    title:tr("Which string carries the root?"),
    tip:tr("Play each bass note before its chord. F starts on low E at fret 1, Bm on A at fret 2. Keep the low E silent for Bm. Release pressure between the two shapes."),
    steps:'61 F 52 Bm 61 F 52 Bm 52 Bm 61 F'.split(' ')
  },
  {
    id:'barre2',path:tr("Barre chords and rock"),requires:['barre1'],recall:false,rhythm:'halves',
    title:tr("A barre in an open progression"),
    tip:tr("Give each chord four beats with strums on one and three. From C to F keep the ring finger on the A string at fret 3. Release the barre as you move to Am."),
    steps:'C C F F Am Am G G C C F F G G C C'.split(' ')
  },
  {
    id:'voicing1',path:tr("CAGED"),requires:['caged3'],recall:false,rhythm:'quarters',
    title:tr("Three notes inside the A shape"),
    tip:tr("Find G, C and E across strings 4, 3 and 2 at fret 5. Play the three voices separately, then strum the full C chord in the A shape. The middle voice is the root."),
    steps:'45 35 25 C:A 25 35 45 C:A 45 35 25 C:A'.split(' ')
  },
  {
    id:'voicing2',path:tr("CAGED"),requires:['voicing1'],recall:false,rhythm:'quarters',
    title:tr("One C in two places"),
    tip:tr("Play C at fret 8 of low E and fret 3 of A. They are the same pitch. Repeat the comparison one octave higher on D and G, then on B and thin e. Notice the different tone colors."),
    steps:'68 53 68 53 410 35 410 35 213 18 213 18'.split(' ')
  },
  {
    id:'color1',path:tr("Open chords"),requires:['open4'],recall:false,rhythm:'quarters',
    title:tr("Release and resolve"),
    tip:tr("Lift the finger on the B string for Asus2, then return to A. For Dsus4 raise the top voice from fret 2 to fret 3 and let it fall back to D. Keep the other notes ringing."),
    steps:'A Asus2 A A D Dsus4 D D A Asus2 A A D Dsus4 D A'.split(' ')
  },
  {
    id:'link1',path:tr("Connecting scale positions"),requires:['major6'],recall:false,rhythm:'quarters',
    title:tr("Shift on the D string"),
    tip:tr("Climb from G on string 6 to G on string 4. Use this second G to move into pattern 2 and continue to the G on string 2. Name each G before moving on."),
    steps:'63 65 52 53 55 42 44 45 47 34 35 37 25 27 28 28'.split(' ')
  },
  {
    id:'link2',path:tr("Connecting scale positions"),requires:['link1'],recall:false,rhythm:'quarters',
    title:tr("Change position on a unison"),
    tip:tr("Play G at fret 5 of D and again at fret 10 of A. Continue up pattern 3 for one octave, then descend in pattern 2. Aim for the same volume before and after the shift."),
    steps:'45 510 47 49 410 37 39 27 28 27 25 37 35 34 47 45'.split(' ')
  },
  {
    id:'link3',path:tr("Connecting scale positions"),requires:['link2'],recall:false,rhythm:'quarters',
    title:tr("Two routes to high G"),
    tip:tr("Start both runs at fret 10 on A. The first ends at fret 8 of B, the second at fret 12 of G. Hear how the same scale fits under a different set of fingers."),
    steps:'510 47 49 410 37 39 27 28 510 512 49 410 412 39 311 312'.split(' ')
  },
  {
    id:'link4',path:tr("Connecting scale positions"),requires:['link3'],recall:false,rhythm:'quarters',
    title:tr("Return through pattern 5"),
    tip:tr("Climb one octave in pattern 4. Repeat the top G and come down in pattern 5 to low E at fret 15. Use the G string at fret 12 as your pivot."),
    steps:'510 512 49 410 412 39 311 312 312 416 414 412 515 514 512 615'.split(' ')
  },
  {
    id:'shuffle1',path:tr("Blues"),requires:['blues3'],recall:false,rhythm:'quarters',
    title:tr("Bass movement under A7"),
    tip:tr("Play A, C♯, E and F♯ as four even beats. Come back through E and C♯ to A, then strum A7. The F♯ adds a sixth above the bass. Keep it as clear as the root."),
    steps:'50 54 42 44 42 54 50 A7 50 54 42 44 42 54 50 A7'.split(' ')
  },
  {
    id:'shuffle2',path:tr("Blues"),requires:['shuffle1'],recall:false,rhythm:'quarters',
    title:tr("Turnaround roots"),
    tip:tr("Follow the last four bars of a blues in A. Play root, fifth and root before each seventh chord. Say the next root on beat four to prepare the move back to A."),
    steps:'60 52 60 E7 40 32 40 D7 50 42 50 A7 60 52 60 E7'.split(' ')
  },
  {
    id:'phrase1',path:tr("Phrasing"),requires:['blues1'],recall:false,rhythm:'quarters',
    title:tr("A question and its answer"),
    tip:tr("Play the first four notes as a question ending on E. Start the answer with the same two notes and land on A. Repeat the pair with a softer answer."),
    steps:'45 47 35 25 45 47 45 47 45 47 35 25 45 47 45 47'.split(' ')
  },
  {
    id:'phrase2',path:tr("Phrasing"),requires:['phrase1'],recall:false,rhythm:'quarters',
    title:tr("Resolve the blue note"),
    tip:tr("Move from D through E♭ to E, then approach E♭ from above and return to D. Sing both endings before playing. Compare the pull of the middle note in each direction."),
    steps:'55 56 57 47 57 56 55 65 55 56 57 47 57 56 55 65'.split(' ')
  },
  {
    id:'phrase3',path:tr("Phrasing"),requires:['phrase2'],recall:false,rhythm:'quarters',
    title:tr("Land on the new root"),
    tip:tr("Play a three-note lead-in followed by a chord. Each short line ends on the root of the next chord. Prepare your fretting hand while that root rings."),
    steps:'53 52 50 A7 43 42 40 D7 52 63 60 E7 53 52 50 A7'.split(' ')
  },
  {
    id:'lines1',path:tr("Melody"),requires:['major9'],recall:false,rhythm:'quarters',
    title:tr("Sixths across a string gap"),
    tip:tr("Play the low and high notes of each pair separately. Skip the G string on the way from D to B. The lower line climbs D, E, F♯, G while the upper line climbs B, C, D, E."),
    steps:'40 20 42 21 44 23 45 25 45 25 44 23 42 21 40 20'.split(' ')
  },
  {
    id:'guide1',path:tr("Voice leading"),requires:['jazz2'],recall:false,rhythm:'halves',
    title:tr("Follow the third and seventh"),
    tip:tr("Play F in Dm7, F again in G7 and E in Cmaj7. The F stays still as the chord changes underneath it, then falls by a semitone. Listen for that movement inside each strum."),
    steps:'11 Dm7 11 G7 10 Cmaj7 10 Cmaj7'.split(' ')
  },
  {
    id:'guide2',path:tr("Voice leading"),requires:['guide1'],recall:false,rhythm:'halves',
    title:tr("An inner voice on the B string"),
    tip:tr("Play the note on the B string first. Hold C, open the string for Cmaj7, then play fret 1 again for Am. Keep the notes below the moving voice steady."),
    steps:'21 C 20 Cmaj7 21 Am 20 Cmaj7 21 C 20 Cmaj7 21 Am 21 C'.split(' ')
  },
  {
    id:'keys1',path:tr("Changing key"),requires:['jazz3'],recall:false,rhythm:'quarters',
    title:tr("Root motion in two keys"),
    tip:tr("Play D, G, C and hold the final C for another attack. Repeat the motion from A through D to G. Hear how the same distances lead to a different home note."),
    steps:'40 63 53 53 50 40 63 63 40 63 53 53 50 40 63 63'.split(' ')
  },
  {
    id:'keys2',path:tr("Changing key"),requires:['keys1'],recall:false,rhythm:'halves',
    title:tr("Two cadences without bass cues"),
    tip:tr("Play two bars of II–V–I in C and two in G. Each tonic lasts twice as long as the preceding chord. Name the key before its first minor seventh chord."),
    steps:'Dm7 G7 Cmaj7 Cmaj7 Am7 D7 Gmaj7 Gmaj7 Dm7 G7 Cmaj7 Cmaj7 Am7 D7 Gmaj7 Gmaj7'.split(' ')
  },
  {
    id:'study1',path:tr("Final studies"),requires:['jazz3'],recall:false,rhythm:'quarters',
    title:tr("Study A · bass and chords"),
    tip:tr("Play four bars in C. Alternate a bass note and a light strum on each beat. Keep the bass louder and let the last chord of each bar ring until the change."),
    steps:'40 Dm7 50 Dm7 63 G7 40 G7 53 Cmaj7 42 Cmaj7 50 Am7 42 Am7'.split(' ')
  },
  {
    id:'study2',path:tr("Final studies"),requires:['study1'],recall:false,rhythm:'quarters',
    title:tr("Study B · trace the arpeggios"),
    tip:tr("Pick the root, third, fifth and seventh of Dm7, G7, Cmaj7 and Am7. Sing the last note of each group. It supplies the extra color you hear in a seventh chord."),
    steps:'40 43 32 21 63 52 40 43 53 42 30 20 50 53 42 30'.split(' ')
  },
  {
    id:'study3',path:tr("Final studies"),requires:['study2'],recall:false,rhythm:'quarters',
    title:tr("Study C · answer in chords"),
    tip:tr("Pick the first three notes of each arpeggio. On beat four answer with the complete chord. Bring the chord in at the same volume as the picked notes."),
    steps:'40 43 32 Dm7 63 52 40 G7 53 42 30 Cmaj7 50 53 42 Am7'.split(' ')
  },
  {
    id:'study4',path:tr("Final studies"),requires:['study3'],recall:false,rhythm:'quarters',
    title:tr("Finale · eight bars, two keys"),
    tip:tr("Start with four bars in C, then move to G. Pick two single notes and strum twice in each bar. Count through the change into bar five. Let the final Gmaj7 ring for a full breath."),
    steps:'40 43 Dm7 Dm7 63 52 G7 G7 53 42 Cmaj7 Cmaj7 53 30 Cmaj7 Cmaj7 50 53 Am7 Am7 40 44 D7 D7 63 52 Gmaj7 Gmaj7 63 40 Gmaj7 Gmaj7'.split(' ')
  },
];

// A different pass practices the same skill from another starting point.
export const variations:Record<string,Pick<Lesson,'steps'|'tip'|'picking'>[]>={
  open3:[
    {steps:'C G D G C D G G'.split(' '),tip:tr("Start on C. Say the starting string of each chord before you move. Give the last G two strokes to settle.")},
  ],
  open4:[
    {steps:'Am Dm D Dm Am Dm'.split(' '),tip:tr("Begin on Am. Prepare Dm silently. Keep the ring finger on fret 3 of the B string when moving between Dm and D.")},
  ],
  time1:[
    {steps:'Am Am Em Em Am Am Em Em Em Em Am Am Em Em Am Am'.split(' '),tip:tr("Lead with Am. Change on three. Count straight through the four Em strokes across the middle bar line.")},
  ],
  time2:[
    {steps:'50 Am 60 Em 60 Em 50 Am 60 Em 50 Am 50 Am 60 Em'.split(' '),tip:tr("Start on the A string this time. Touch the bass lightly before picking it, then sweep from that same string on beat three.")},
  ],
  time3:[
    {steps:'63 G G 40 D D 50 Am Am 53 C C'.split(' '),tip:tr("Lead with G. Tap your foot only on the bass notes. Let the two quieter strokes fit evenly between taps.")},
  ],
  time4:[
    {steps:'G G C C Am Am D D G G Em Em C C G G'.split(' '),tip:tr("Keep the strokes on one and three. This time D takes you home halfway through. Let C lead back to G in the last two bars.")},
  ],
  beat3:[
    {steps:'53 30 21 42 30 21 50 32 21 42 32 21'.split(' '),picking:['C','Am'],tip:tr("Begin on C and count two groups of three per bar. Move just the ring finger to change to Am. Keep both thumb strokes equally strong.")},
  ],
  pick3:[
    {steps:'50 32 21 10 42 32 21 10 53 30 21 10 42 30 21 10'.split(' '),picking:['Am','C'],tip:tr("Start on Am. As the last high e rings, move the ring finger to fret 3 on A. Land the next thumb stroke on that C.")},
  ],
  roll1:[
    {steps:'50 10 21 32 42 10 21 32 53 10 21 30 42 10 21 30'.split(' '),picking:['Am','C'],tip:tr("Reverse the chord order. Keep the treble notes descending and listen for the last G string note changing from A to G.")},
  ],
  jazz2:[
    {steps:'G7 Cmaj7 Dm7 G7 Cmaj7 Cmaj7'.split(' '),tip:tr("Start with the tension of G7. Listen for F on the high e string dropping to open E. Repeat the resolution after Dm7.")},
  ],
  start1:[
    {steps:'10 20 30 40 50 60'.split(' '),tip:tr("Start at thin e this time. Move to the next thicker string after each note and say its name.")},
    {steps:'60 10 50 20 40 30'.split(' '),tip:tr("Pair the two outside strings, then work inward. Both E strings have the same name but sound two octaves apart.")},
  ],
  start2:[
    {steps:'11 10 11 10 11'.split(' '),tip:tr("Start with F already fretted. Lift just far enough for the open E to ring, then land on F again.")},
  ],
  neck1:[
    {steps:'40 50 60 50 40 60'.split(' '),tip:tr("Change direction after the first three strings. Picture the target before you pick.")},
  ],
  chord1:[
    {steps:'60 Em Em'.split(' '),tip:tr("Keep Em fretted. Pick the low E by itself, then make two gentle strums across all six strings.")},
    {steps:'52 42 Em'.split(' '),tip:tr("Check the fretted notes on A and D separately. If both are clear, finish with one full Em.")},
  ],
  chord2:[
    {steps:'50 Am Am'.split(' '),tip:tr("Pick the open A and then strum Am twice. Keep the low E out of all three attacks.")},
    {steps:'21 10 Am'.split(' '),tip:tr("Pick the B string at fret 1 and the open high e, then strum Am. Listen for both top notes ringing.")},
  ],
  chord3:[
    {steps:'Am Am Em Em Am Am'.split(' '),tip:tr("Change after two strokes. Count the pair out loud and move the two middle fingers together.")},
    {steps:'Am Em Am Em Am Em'.split(' '),tip:tr("Begin on Am. Make a change on each stroke and check the lowest sounding string as you go.")},
  ],
  chord4:[
    {steps:'C Am C Am C Am'.split(' '),tip:tr("Start on C. Hold the two shared fingers still and watch only your ring finger move.")},
  ],
  beat1:[
    {steps:'Am Am Am Am Em Em Em Em'.split(' '),tip:tr("Lead with Am for four beats, then switch to Em. Count aloud during the change.")},
  ],
  neck2:[
    {steps:'53 52 50 53 50 52'.split(' '),tip:tr("Descending this time. Start at C, then use the open A as a reference before climbing again.")},
  ],
  neck3:[
    {steps:'63 60 61 60 63 61'.split(' '),tip:tr("Find G first. Return to the open string between the fretted notes and compare the distances.")},
  ],
  open1:[
    {steps:'D A D A D A'.split(' '),tip:tr("Start on D. Keep the triangle in mind as you travel back and forth between the two shapes.")},
  ],
  open2:[
    {steps:'Em Em E E Em Em'.split(' '),tip:tr("Play Em twice, add your index finger for two E major strums, then lift it again for Em.")},
  ],
  pick1:[
    {steps:'53 10 21 30 53 10 21 30'.split(' '),tip:tr("Keep C held and reverse the three upper notes. Move from ring finger to middle to index after each thumb stroke.")},
  ],
  pick2:[
    {steps:'42 30 60 20 42 30 60 20'.split(' '),tip:tr("Begin with your thumb on D at fret 2, then return to low E. Keep picking the G and B strings between the bass notes.")},
  ],
  sound1:[
    {steps:'Em 10 20 30 42 52 60 Em'.split(' '),tip:tr("Check the same grip in reverse. Start with a strum, pick from the thinnest string down to the bass and strum again.")},
  ],
  sound2:[
    {steps:'D 12 23 32 40 D'.split(' '),tip:tr("Check the same grip in reverse. Start with a strum, pick from the thinnest string down to the bass and strum again.")},
  ],
  sound3:[
    {steps:'C 10 21 30 42 53 C'.split(' '),tip:tr("Check the same grip in reverse. Start with a strum, pick from the thinnest string down to the bass and strum again.")},
  ],
  check1:[
    {steps:'Am 10 21 32 42 50 Am'.split(' '),tip:tr("Check the same grip in reverse. Start with a strum, pick from the thinnest string down to the bass and strum again.")},
  ],
  check2:[
    {steps:'A 10 22 32 42 50 A'.split(' '),tip:tr("Check the same grip in reverse. Start with a strum, pick from the thinnest string down to the bass and strum again.")},
  ],
  check3:[
    {steps:'G 13 20 30 40 52 63 G'.split(' '),tip:tr("Check the same grip in reverse. Start with a strum, pick from the thinnest string down to the bass and strum again.")},
  ],
};
