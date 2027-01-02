# Fretted

[Open Fretted](https://derhorst.github.io/Fretted/) · [Guided course](https://derhorst.github.io/Fretted/learn.html) · [My songs](https://derhorst.github.io/Fretted/songs.html)

Fretted is a browser-based guitar trainer and a TypeScript library for detecting notes,
chords and attacks. Use a microphone or audio interface to practice, or try the on-screen
exercises without an instrument. The interface defaults to English. Choose German
under **Settings → Profile & language**. Changing the language reloads the page.

## First session

1. Open **Learn** and choose a lesson. Microphone access starts with the
   exercise. Allow access in your browser. A green microphone icon indicates an
   active input. Select it to turn the microphone off or on. Use headphones so
   the microphone picks up your guitar without the backing track. You can tune
   before you begin.
2. Choose any of the 140 lessons. The map groups them into seven levels, each
   with five modules of four lessons. Each module explains the skill and gives
   you a way to check it by ear or by feel. Use **By topic** to focus on one
   skill, such as fingerpicking, CAGED shapes or ear training.
3. Choose a short, standard or intensive exercise. Finish it for one star.
   Earn two, three or four stars at 60%, 80% or 90% accuracy. Five stars
   require 100% without hints. Accuracy is hits divided by hits plus mistakes.
   On-screen practice and microphone input use the same scale. The result
   shows this attempt and your personal best. Each new star adds 50 XP.
4. Repeat the lesson or advance to the next one. Where the strum shortcut is available,
   mute the strings until the meter fills. When the arrow moves across the strings,
   strum several strings once to activate the displayed action.

**Short** plays one full pass. **Standard** gives you at least two passes and
36 playing steps, or three recall rounds or twelve questions in ear training.
**Intensive** doubles the standard length. Some lessons change direction, picking
order or starting chord between passes.

Open **Practice tips** during a lesson to review the module goal. **Hear this
round** previews a playing exercise. The preview stays off during recall
exercises and level checks. In free practice, scoring waits for each note.

Dots below the tablature show the latest attempt at each note or chord.
Green means correct and red means wrong. In timed exercises, blue means early,
orange means late and a hollow circle marks a skipped note. Hover over a dot
or focus it to see the timing in milliseconds. Choose **Review notes** on the
results screen to see all rounds again. Click or tap a note or dot to practice
from there. During playback the metronome keeps the beat. When paused,
press **Play** for a fresh count-in. Replaying a note replaces its dot while
earlier mistakes still count. Skipping part of a lesson lets you practice a
section without earning stars or marking the whole lesson complete.

In rhythm lessons, set **Start BPM** (35–120) and press **Play**. The app
remembers your starting tempo for each lesson. Adaptive tempo changes only
affect the current attempt. Listen for one bar and follow the count in the
Play button, just as in scales and songs. Adjust **Metronome & count-in**
under **Settings → Audio and timing**. Play on the
underlined counts. An **&** is halfway between clicks. In 6/8 the two clicks
fall on 1 and 4. The exercise checks both the notes and the timing of each attack.
The cursor follows the metronome and pulses on each written attack, including
upstrokes between clicks. The beat continues across rounds without another
count-in, even if you miss several whole bars. Join back in on any beat.
Tempo adjustments take effect on the first beat of the next round.
If you miss every note in the exercise, you can review the score and retry
without recording a completion. Pausing or playing the example restarts the
current bar. Use headphones to keep clicks out of the microphone.
**Tap rhythm** practices just the timing on screen.

**Alternate picking in eighth notes** starts at 45 BPM unless you have saved
a different tempo. Standard and intensive sessions open with two rounds of
open D on the click and fret 2 between clicks. The full pattern adds fret 3
at the same tempo. Short sessions go straight to the full pattern. Follow
the arrows above the tab for each downstroke and upstroke.

The last module of each level applies the skills in a short study. On the strumming
guide, follow the arrows and let the chord ring through a dash. The preview plays
the upstrokes from the highest string down in pitch. In fingerstyle lessons the
diagram shows the held chord and highlights the string to pick. The letters
**p, i, m, a** stand for thumb, index, middle and ring. Check hand movements by
eye and ear. The microphone cannot verify stroke direction.

Use **Find my level** for an optional placement check. It plays one exercise per
level and recommends a starting point at the first mistake or hint. All lessons
remain available. You can also follow the Rock, Blues, Acoustic, Fingerstyle,
Rhythm guitar, Triads & arranging and Lead guitar routes. Each level check has three exercises. The boss performance adds
two opening bars to the last study. Finish all three without mistakes or hints
to earn the level badge.

The lesson coach highlights likely missing notes and compares heard and expected
pitches. Unclear attacks in free practice can prompt another try. Ranked runs
and level checks retain stricter scoring. After a playing lesson or a timed
chord session, **Practice this part** appears when the same change or bar
caused at least two mistakes. It offers the most difficult passage from that
attempt. A change across a bar line includes the preceding bar. Practice starts
at 75% of the target tempo (at least 30 BPM). Two consecutive clean passes
bring back the target tempo. Play two more clean passes to finish. A mistake
clears the streak, and the passage continues to the end at the same tempo. **Back to
results** returns to the original score and setlist without changing them.

Free practice has an optional BPM button. In regular lessons, two clean
rounds raise the tempo by 5 BPM up to 120 BPM. Mistakes reset the streak
and leave the tempo unchanged.

Under **Theory & playing techniques**, compare the sound of two chords, then
identify one by ear. Use standard tuning for the hammer-on, pull-off, slide and
bend drills. These check the pitch contour. A microphone cannot confirm the
physical motion or the exact finger used.

**Home** links to your latest exercise and suggests drills based on past mistakes.
Continuing opens the exercise from the beginning. Each daily challenge earns 10 XP
once per day. Each 500 XP advances your profile by one level. The weekly chart
estimates practice time from intervals between attempts in the same exercise,
excluding gaps of 30 seconds or longer. You can export your progress as JSON under
**Settings → Profile & language**. The export excludes sheet music and recordings.

The 14 ear training lessons cover open strings, pitch direction, intervals, melodic
contours, short phrases, chord qualities, chord changes and arpeggios. Read the
listening cue, identify the example and play it back. A correct quiz answer reveals
the actual notes, interval sizes or bass movement. Pause scoring to explore a hint on your guitar. Resume when ready.
Open **Practice → Ear training** for adaptive rounds by topic. In **Rhythm echo**,
listen to the clicks and tap back the rhythm. Timing starts with your first tap.

## Personal sessions

Choose a duration on **Home → Today’s setlist**. Longer plans add activities.

| Minutes | Activities |
| --- | --- |
| 5 | Warm-up or due review, chord changes and the next course lesson |
| 10 | The same three activities plus a play-along |
| 15 | Adds ear training before the song |
| 30 | Adds technique and rhythm lessons matched to your progress |

The play-along uses a favorite or recently played song. If you have no saved
songs or practice history, the plan suggests a starter song for your level.
After an individual item, choose **Next** to practice the next unchecked item
or **Back to setlist** to choose another activity. At the end of the list,
**Next** wraps to the first unfinished item. This keeps any saved timer separate.

**Start setlist** runs the timed plan. Finishing an exercise or reaching
the time limit checks off the item. The next activity is shown before you move
on. Use the button or the strum shortcut on the result screen to continue.
The timer pauses in hidden tabs and while dialogs are open. You can pause it
manually, skip a block or resume from Home in the same tab.
The chord block uses separate one-minute rounds. The 15-minute plan includes
three different chord pairs. Past mistakes take priority, with open chords
filling the remaining slots. The first correct chord starts each minute. Each
pair gets its own score and fresh metronome. The last round shows your result
and offers the course lesson next. Resuming a session restarts the current minute.

Tick an item to mark it done or use **Check all** for the visible setlist.
Switching durations keeps the checks on the corresponding activities. Hidden
activities retain their checks. A longer chord series needs its extra rounds.
Clear a check mark to undo it. Completed timed blocks and exercises completed
from a setlist link also check themselves off. Skipping a block leaves its
status unchanged. The checklist is local to this browser and resets at local
midnight. Manual checks do not award XP or change measured practice time.

Difficult lessons return for review the next day. Clean reviews increase the
interval up to 30 days.

In **Settings → Audio and timing**, choose the input and run **Test signal level**.
Mute the strings, then strum when prompted. A good reading sets the noise gate.
Name your guitar to save the input, latency, threshold, tuning and capo together.
Select the saved profile and save the settings to apply it. The display options
include left-handed diagrams and a light theme. The full-screen button also
provides a compact layout when the browser cannot enter native full screen.

**Settings → Audio and timing → Note & chord recognition** sets one level for
microphone-based lessons, drills, scales and songs, including scored runs. Save
and reload to apply it in this browser.

- **Relaxed (default)** allows up to 50 cents of deviation and tolerates more spill from
  other strings. In a voicing of four or more notes, one octave doubling can
  be missing if the same chord tone is still audible in another octave.
- **Normal** is the original scoring behavior. It checks all required notes
  and uses a 45-cent window for spectral matching.
- **Strict** narrows the pitch window to 25 cents and checks more closely
  for extra notes, including newly struck foreign tones in chord symbols.

These levels leave timing, the noise gate and the tuner's ±5-cent check unchanged.
When strings overlap, the tuner follows the newly plucked string. If a harmonic
masks its fundamental, mute the previous string or select the desired string.

## Practice modes

### Find notes

Play the requested note on the highlighted string or tap a fret. Select natural notes,
all twelve pitch classes or a single pitch class. Single-note drills use frets 1–12.
Choose a tuning and fret range to focus on one position. The microphone checks the
pitch and octave. The same pitch on another string can sound identical.

The one-minute timer starts on your first attempt or when you reveal a solution.
The ten-question round has no time limit and a separate high score. A correct answer
earns up to 100 points. Each mistake costs 25 points for that question. Revealing
the answer reduces its value to zero.

### Practice chords

Choose a single chord, a pair, random changes or **Review changes**. Review ranks
previous changes by mistakes and tracks each direction separately. The diagrams
use blue for the index finger, green for the middle finger, yellow for the ring finger
and purple for the little finger. A circle indicates an open string and × means mute.

Use standard tuning without a capo. Strum once, let the chord ring briefly and mute
between attempts. Your first correct chord starts the timer and metronome at 45 BPM.
Four consecutive correct changes add 5 BPM up to 150 BPM. Mistakes reset the streak.
The click guides your rhythm while scoring checks the chord.

In the one-minute round each correct chord after the first earns up to 100 points,
minus 25 per mistake on that chord. A complete microphone round can set a record.
Endless practice updates your change history without recording a high score.
The test signal does not affect either record.

### Practice scales

Start from a recent exercise, choose a common scale or open **Scale patterns**.
The neck overview shows five positions for major and minor pentatonic scales.
Choose a single position or connect two adjacent positions. Use **Settings → Display**
to label notes by pitch, interval or finger number.

Choose a root, scale, octave range and direction. The fretboard shows the whole
pattern, root notes, suggested fingers and the current and upcoming notes.
Enable **Repeat section** to practice selected scale degrees for several passes.
Degree 1 is the lowest root. Section records are separate from full-scale records.

In **Play in time**, set a starting tempo, target tempo and increment. The defaults
are 50, 160 and 5 BPM. The tempo range is 30–240 BPM and the increment is 1–210 BPM.
Two perfect rounds in a row raise the tempo. A mistake resets the streak at the
current speed. Two perfect rounds at the target finish the exercise. Rounds have
a 1.8-second break followed by the optional count-in.

A single complete microphone round with every note on time and no extra attacks
qualifies for a personal best. Fixed-tempo and scored rounds also qualify.
**Personal bests** shows the best full scale for each root and scale across ranges
and directions. Select a cell to load that exercise. Filter by the current variant
to compare a specific direction, range or section.

## Starter Songs

Open **My songs → Starter Songs** to play without importing files. This collection
opens by default in an empty library. Each course level also has an optional song
after its level check. Choose a part in the collection or switch parts above the tab.

- **Easy chords** scores the chord at each written change and allows additional strums.
- **Melody** follows the lead line one note at a time.
- **Advanced** uses a separate guitar pattern, such as alternating bass, syncopated
  picking or muted power chords.

Use **Audio** to mute your guide part, the second guitar, bass or drums individually.
All four tracks use the same local alphaTab score, so changing the speed or looping
a section keeps them together. No recording or sync analysis is required. The offline
download includes the scores and instruments. Progress and rankings are separate
for each arrangement. A favorite applies to the whole song.

The instrumental studies are short guitar adaptations. The historical sources are

- [Amazing Grace, tune NEW BRITAIN, The Southern Harmony, 1835](https://hymnary.org/hymn/SouH1835/8t)
- [Oh! Susanna, Atwill edition, 1848](https://tile.loc.gov/storage-services/public/music/mussm2-sm1848-440920/mussm2-sm1848-440920.pdf#page=2)
- [Jingle Bells, The One Horse Open Sleigh, 1857](https://tile.loc.gov/storage-services/public/music/mussm2-sm1857-620520/mussm2-sm1857-620520.pdf) with the Students’ Songs chorus variant (1880)
- [Will the Circle Be Unbroken?, Kingdom Songs, 1921, no. 148](https://hymnary.org/hymn/KS1921/148)
- [Greensleeves, Chappell, 1859](https://www.hymnsandcarolsofchristmas.com/Text/Chappell2/greensleeves.htm)
- [Maple Leaf Rag, Stark, 1899](https://tile.loc.gov/storage-services/public/music/musihas-200033265/musihas-200033265.pdf#page=3), the first strain in C with both endings

Switchyard Lights (rock), Riverbend Twelve (blues) and Iron Lantern (metal)
are original Fretted studies. The catalog and stable IDs live in
`src/library/starter-songs.ts`, the lead sheets in `src/library/starter-parts.ts`
and the arrangement generator in `src/library/starter-score.ts`.

## Play along with a song

Open **My songs → Add song**. Use **Import files** to drop one or more scores,
recordings or a single Fretted project. For a batch, give each score and recording
a matching base name. Fretted ignores case, separators and common labels like
“tabs” and “official audio”. Review the recording for each row and choose any
ambiguous pairs yourself. Identical pairs are marked as duplicates. **Paste tabs
or chords** accepts ASCII tabs, chord sheets and ChordPro on the same screen.
Editing the pasted text leaves other files in the import list intact.

Review title, artist, guitar track, tuning, capo, time signature, difficulty,
sections and chord names. The preview plays a short synthesized sample of the
selected track. You can attach a local recording or a YouTube link. **Check sync
now** runs audio analysis locally and counts the markers that need review. A
recording without saved markers is analyzed when first opened. **Save & open**
opens one song. Use **Import ready songs** to save multiple entries together.

Star a song on its cover and filter your library by favorites, tuning or capo.
The difficulty estimate uses tempo and playable targets per bar. Open older entries
once to populate their track details.

For an existing song, select **⋯ → Add YouTube link** or use **Add YouTube
link** in the arrangement editor. The video becomes the selected playback source
on the same song. Use the source selector in **My songs** to switch back to your
original recording or choose another linked video. Favorites and practice history
stay with the song. Each recording keeps its own timing. Use the
[sync assistant](#youtube) to align a new video.

### Create an arrangement

Choose **Add song → Create song**, or **⋯ → Edit arrangement** for a saved song.
Set tempo, meter, tuning and capo. **Step** sets the spacing between entries,
from quarter notes down to 32nd notes. The highlighted column is the current
position. Select **Next** or **Previous** to move without changing any notes.

- **Chords** advances after each chord by default. After the last beat, entering
  another chord adds a bar. Select a beat to replace it, or turn off
  **Auto-advance** to try several chords at the same position.
- **Tabs** shows the strings from high to low. Click a cell and type a fret
  from 0 to 24. Use Enter or **Next note** to continue on the same string.
  At the end, Enter creates another bar. Left and right move through existing
  positions, up and down switch strings. Put several frets in one column to
  play those notes together. Delete the fret value to clear just that string.
- **Duration** uses quarter notes. Changing it moves the next attack or inserts
  a rest. To move an existing note or chord, drag its column heading or use
  **Move earlier** and **Move later** under **Move notes, transpose & simplify**.

Click a measure in the live preview to edit it or listen from that measure.

Reorder sections with the drag handle or arrow buttons. **Linked repeat** reuses
the same bars wherever that section appears. **Independent copy** creates an
editable variation. You can transpose or simplify common extended chords. Check
the suggested fingerings when using alternate tunings. With local audio, set the
first beat and use Enter to place a typed chord while listening. This uses the
chosen BPM and grid. The player’s **Edit** view provides precise recording sync.

Edits support 40 undo steps. The latest notation draft is saved locally per source
song, with a separate draft for a new song. Reattach any newly selected recording
after reloading a draft. Saving an edited arrangement creates a separate version.
Converting a third-party score copies a single six-string track at one supported
meter and tempo, rounded to 32nd notes. Advanced techniques, additional voices,
repeat instructions and tempo changes can be lost. Keep the original file.

### Transfer a song

Choose **⋯ → Export project** to download a versioned `.fretted` file. By default
it includes the title, artist, source identifiers, selected track, saved sections,
lead-in preference, sync markers, meter and repeat choices when available. It
excludes personal scores and practice reports. The score and recording are
separate opt-ins. Include the score to transfer an arrangement created here to
another device. Only distribute files you have permission to share.

On the other device, open the project via **Add song → Import files**. Fretted
checks the file hashes and looks for missing originals in the local library.
Supply identical files when prompted. A YouTube source travels as a video ID.
For existing pairs, **Fill missing settings & open** preserves local markers,
section edits and practice history. The file transfer works offline.

### Learn a song by section

In **My songs**, use **▶ Play** to start a saved song or starter part directly.
Open **⋯** next to a saved song to edit its details or remove it from the library.
Select the title or part name to open the overview with tuning, tempo, duration
and sections. You can also return there with **Overview** in the player. Fretted reads
score markers, bracketed headings such as `[Verse 1]` and ChordPro section
directives. For unmarked scores it suggests sections using repeated four-bar
phrases and bar boundaries. Use **Edit sections** to move a start, rename,
split or merge a section. Repeated names and numbered choruses share accuracy
and best clean tempo. Each occurrence still has its own playback position.

**Play** starts at a section. **Loop** repeats it at a fixed speed. **Train**
starts adaptive practice there. **Start training** chooses a weak section or
resumes the saved plan. Practice starts near 60% of the original speed, using
the available playback rates. Two clean passes in a row raise the speed and
two passes with mistakes lower it. Once individual sections are learned at
full speed, the trainer combines them in order up to the complete song.
The optional preceding bar is for listening and does not affect the result.

The last microphone pass shows timing, difficult changes and bars to revisit.
Use **Practice change** for a supported chord pair or **Repeat passage** for
a focused loop. Today's setlist can bring back a difficult passage in its song
slot on the 10, 15 and 30 minute plans. A difficult change in that passage can
also become the first one-minute chord drill. Section edits, results and trainer
progress are stored in the current browser per arrangement and track.

Use **Play** for the score, **Practice** for repeating sections and **Edit** for
track and recording controls. In timed practice, press **A** at the start of a
passage and **B** at the end. Use **Review mistake** to loop around the first
timing or playing error. Leaving **Practice** clears the loop. Switching back
to **Play** restores 100% speed and keeps your saved training plan. Use
**Tempo** to adjust playback speed in **Play in time** or **Play for points**.

In **Practice → Play in time**, the bar strip shows microphone results by
occurrence, including repeats. Red indicates timing or playing errors. Pick a bar
or one of the three most difficult spots to loop it. The coach starts at 60%
or the closest available speed. Two complete, on-time passes raise the speed
one step, up to 100%. The best clean speed is saved for each bar.

To hear your own playing, start a local backing track with the microphone on,
then choose **Record guitar**. Stop and use **Listen with backing**. The take
stays in memory until you discard or replace it, load a different song or leave
the page. Use headphones to avoid recording the backing through the microphone.
This feature requires MediaRecorder and local audio. YouTube and MIDI playback
do not support recording takes.

Select a playable track. Its tuning and capo determine the fretboard. Generated
chord names reflect sounding pitches. A G shape with a capo at fret 2 sounds like A.
Chord names supplied by the score are preserved. Click a chord for the diagram.
Click a note or rest to seek. Hover over a timing marker to see the offset in milliseconds.

| Mode | Behavior |
| --- | --- |
| Wait for the right notes | The cursor waits for the target. Feedback identifies wrong or missing notes. Each written position appears once. |
| Play in time | Follow the track at the selected speed. Every played repeat is assessed. Markers distinguish early, late, correct, wrong and missed notes. |
| Play for points | Start at the beginning and finish the run to enter the local top ten. Changing speed restarts scoring. |

Each note or chord is one target. On-time hits earn 100 points. Early or late hits
earn 50. Wrong or missed targets earn zero. Extra attacks cost 25 points.
The score cannot fall below zero. Rankings depend on the song, note sequence,
track, speed and input type. Simulated input has its own leaderboard.

**Playback settings** includes count-in, metronome, track muting and latency compensation.
With an external recording or video, enabling the count-in gives you one bar
before starting or resuming from pause. Synthesized backing
track options apply to MIDI playback. Opening a menu pauses playback.

### Import formats

- Guitar Pro, MusicXML (.xml, .musicxml, .mxl), TablEdit (.tef), Capella XML
  (.capx, .capxml) and alphaTex (.atex, .alphatex). The
  [example score](test/fixtures/capo.gp) includes a capo and a bass track.
- MIDI formats 0 and 1 with a musical time base. Import uses a sixteenth-note grid
  per track and instrument channel. It groups simultaneous notes and clips overlaps
  at the next attack. Channel 10 percussion and channels outside the playable range
  are skipped. Bar-boundary tempo and meter changes are supported. Pedals,
  controllers and pitch bends are omitted.
- Rocksmith arrangement XML and open PSARC archives containing arrangement XML.
  Encrypted archives and SNG-only packages are unsupported.
- ASCII tab with six aligned lines, high string first. Align bar lines across all
  strings. Write hammer-ons, pull-offs and slides between fret numbers. Append
  `x2` to repeat a six-line block.
- Chord sheets and ChordPro. Place chords above lyrics or group them with bar lines,
  for example `| Am G | C |`. Chords in one bar share the time equally. Without bar
  lines, each chord normally gets one bar. ChordPro supports inline chords,
  `{title: Exercise}`, `{artist: Demo}`, `{tempo: 90}`, `{capo: 2}`,
  `{tuning: D A D G B E}` and `{define: Am frets x 0 2 2 1 0}`.
  Define custom shapes for alternate tunings. Text imports initially estimate
  rhythm in 4/4 at 90 BPM unless the input supplies other timing.

When a score lacks tab, the player tries to map the first staff to a 24-fret
guitar in standard tuning. Review the suggested positions for reach and shifts.

### Calibrate latency

Open **Settings → Audio and timing** or the player's **Audio** menu.
**Test click** plays two metronome clicks without microphone access. Adjust the
metronome volume in Settings if needed.

- **Speakers** — choose **Measure latency** and keep quiet for four seconds.
  The microphone listens for six alternating clicks. At least four must agree
  within 20 ms of the median.
- **Headphones** — listen for two clicks, then pick one string on each of the
  next eight clicks. This also works with a guitar interface. At least six
  attacks with a median deviation of at most 60 ms are required. The result
  includes your own timing.

A successful measurement saves the compensation in this browser immediately.
Canceling or a failed attempt keeps your previous value. Repeat calibration
after changing your input or output device.

### Sync a local recording

1. Choose **Edit** to see the waveform and sync markers. To add audio, select
   **Open recording**. MP3, FLAC and Ogg depend on the browser's audio decoder.
   A new score and recording pair starts analysis automatically. Saved pairs reuse
   their existing markers. Choose **Sync automatically** to run the analysis again.
2. Listen while watching the waveform. Drag a bar number to its first beat or
   pin the current position. Click the timeline to seek. Changes pause playback
   and save automatically. Blue markers are pinned, green indicates a good match,
   yellow is uncertain, red needs review and gray is the original grid.
3. Review the intro, repeats and ending. A positive playhead offset displays notes
   earlier. The default is +40 ms. This setting moves the display only.

A worker uses WebAssembly to analyze energy across five octaves. It caches the
twelve pitch classes and attack strength every 50 ms in IndexedDB when available.
The reference uses all staves in playback order, including repeats. Percussion
contributes attacks. Bounded dynamic time warping aligns the recording between
pinned markers. A second pass checks chord changes and attacks at 32 positions per
bar and at note onsets, adjusting neighboring boundaries together. Corrections
over 100 ms are flagged for review. A finer 5 ms attack analysis can move an
automatic marker by roughly 45 ms when a bar begins with a written attack.

The score controls bar order. For unusually compressed or stretched passages the
player compares groups of one to eight bars with the next distinctive phrase.
It redistributes time when the new match is clearly stronger. Every bar retains
positive duration. Manual markers take priority. Estimated markers can still be
wrong, especially when recordings have different arrangements.

### Missing repeats

Open **Add missing repeats** after analysis. Review the suggested section or select
the entire affected score range, including the final bar, and enter the number of
missing bars. Check the first marker and the marker after the section. Preview the
transition before choosing the practice version.

Fretted remembers this choice for each score and recording pair. Local practice
versions use a temporary WAV file with up to 512 MB of PCM data. Original files
remain intact. **Restore original** also restores marker editing. Matching bar
lengths can still produce audible cuts when vocals or instrumentation differ.

### YouTube

Choose an embeddable video with a fixed duration. Loading it connects to the
[YouTube IFrame Player API](https://developers.google.com/youtube/iframe_api_reference).
The player ignores start times in links so saved markers share a common clock.
Song and section controls wait for the requested video and its duration.
During the count-in the video stays at the start or the paused position.
Fretted requests playback after the last beat. The first start may take a
moment to buffer. The cursor and scoring follow the video clock once YouTube
confirms playback. Use the same button to cancel while waiting. If the browser
blocks playback, press Play again to start without repeating the count-in.

In the sync assistant, choose the score timeline or a saved local recording of
the same score. The score timeline scales repeats and tempo changes to the video
duration. A local reference copies the analyzed bar times, which helps when the
video has extra credits. Pause on the first beat and confirm it. Confirm a second
position later in the video to correct drift. Review the preview before applying it.

When switching a saved song to YouTube, Fretted can reuse a single local
recording's markers for the same score if the durations match within half a
second or the video reports the recording length rounded up to a whole second.
A saved video sync takes priority. The transfer preserves the original
beat times, including any silence at the beginning. Check the first beat and a
later change in **Edit → Sync assistant** if the intro or recording differs.
For a constant offset, use **Shift all bars (ms)** on a recording reference
before pinning later beats. Positive values delay the score and grading.
Choose **Apply suggestion** to save the adjustment for this video.

Fretted does not extract YouTube audio. Different arrangements need manual checks.
Markers outside the video are omitted. Repeats use backward seeks, which can buffer
or start slightly off the beat. Updating a local analysis requires reapplying its
template to the video.

## Progress, device sync and offline practice

Open **Progress** with the bar chart in the top navigation. Set a minutes goal for the last
seven days, compare the last 7 and 30 days with prior periods and review your
skill accuracy. A skill badge needs 50 hits and 90% accuracy over 30 days.
The tempo chart starts when you set a new personal best on a scale.

Use **Settings → Profile & language → Export progress** on one device and
**Progress → Device sync** on another to merge the JSON file. For optional
WebDAV sync, use the same private HTTPS file ending in `.json` on each device.
The server must allow the app origin via CORS, support GET and conditional PUT,
allow Authorization, Content-Type, If-Match and If-None-Match headers and expose
a strong ETag. Enter your app password when syncing. Fretted does not save it.
If another device changes the file during a sync, retry from the latest version.

Transfers include lesson stars, reviews, practice statistics, bar results and
rankings, which can include song titles. Scores, recordings, input profiles
and sync markers stay local. The merge keeps the highest star rating per lesson and other personal bests
and takes the larger value for overlapping counters. This avoids counting a
repeat import twice but may undercount independent practice on two devices
on the same day. Sync runs only when requested.

On HTTPS or localhost, enable **Settings → Profile & language → Enable offline
practice** while online. Wait for confirmation before disconnecting. The browser
caches the player, notation engine, lessons and sounds. Your saved songs remain
in the browser library. YouTube and WebDAV require a connection. Use the
browser's install option where available. To refresh after an update, close
all Fretted tabs and reopen the app online.

## Storage and matching

By default, songs, tracks, recordings, high scores and sync markers stay in this browser profile
and origin. Hostnames, protocols and ports matter. A local installation and GitHub
Pages have separate libraries. Clearing site data removes local progress. Keep your
original files. Removing a library entry deletes unused local copies while preserving
the originals, markers and high scores. YouTube entries store the video ID.

The first local recording replaces the score-only entry. YouTube links can
share a library entry with the local recording. Each source keeps its own sync.
Identical file contents share storage. Open older pairs once to add them to
the search index. The star under **Local match** marks the best candidate. Its score
reflects marker coverage, density and confidence.

- File content and YouTube IDs identify exact recordings. Local audio comparisons
  use 100 ms windows across three sections and search offsets up to ±2 seconds.
- Score matching compares pitch classes and attacks per half bar, including repeats.
  Different bar counts prevent a match.
- Automatic reuse requires the same score, a very similar recording, no detected
  offset and consistent markers. Replacing pinned markers requires confirmation.
  Live versions, edits, remixes and tempo changes usually need fresh analysis.

The IndexedDB database `guitar-detect.songs` retains its original name for compatibility.
Version 2 stores library entries, files, records, sync maps and the search index.
Existing localStorage values are migrated on startup. The analysis cache is separate.

### Sharing scores

Choose **My songs → Saved songs → ⋯ → Share score** to publish an original or
redistributable score. Sign in, review the public name, credit and license, and
confirm that you can distribute every part of the original file. Include a
public HTTPS source for public-domain material. A YouTube ID is optional.
Publishing sends the complete score, including embedded metadata, all tracks
and any text. Check the contents first. Local audio files, practice data and
the local filename are excluded. Existing songs and marker submissions are
never uploaded as files automatically.

In **My songs → Community**, select **Save to My songs** to import a shared
score without an account. Fretted checks the file size and SHA-256, parses the
score and saves it in the local library. Public timing suggestions for the
same score are linked automatically. Exact YouTube matches can include markers.
Timing from a linked recording remains provisional until the video duration
is checked. Choose **Import options** on a marker result to add your own audio
or adjust the suggested details. A score without a recording also works.

**My contributions → Withdraw score** removes the public copy. This leaves
imported copies and separate marker contributions intact. The D1 service
accepts one publication per file hash, up to 256 KiB per score. See
[limits and file transport](community/README.md#public-score-files) for details.
There is no peer discovery, background seeding or R2 dependency.

### Community markers and tab matching

The optional [community sync Worker](community/README.md) runs locally with D1.
In **Edit → Community sync**, allow a lookup for one pair and select **Find markers**.
The lookup sends exact identifiers that can reveal the song. **Publish markers**
shares your timing and an optional public HTTPS link to the tab after confirmation.
Publishing markers excludes files and practice history. Valid contributions appear immediately.
Votes and marker coverage rank the suggestions. Select **Apply markers** to use one.
The Fretted Pages workflow uses the production Worker.
Forks have no configured public endpoint by default.

Open **My songs → Community** to browse contributions without signing in.
Search by title, artist, tab link or YouTube ID. For link-only entries select **Import**. Fretted
reuses a saved score when available. The same screen always offers a file
picker, drag and drop, and a text box for pasting tabs. Use **Open source** to
visit a linked tab. The import fills in shared details and selects the original
YouTube video, a linked video if needed, or the linked video you searched for.
Use **Edit song details and recording** to change the selection. For older
entries without a name, Fretted can suggest one from an Ultimate Guitar link.

Editing the tab keeps your changes to the song details. Use **Paste & play**
or Ctrl/Cmd+Enter after previewing a pasted tab. The importer tries the original
bytes, alternate line endings and a cleaned copy that preserves chord columns.
New contributions can include hashes of the track's notes and beat grid.
A musical match can reuse timing across differently formatted files. A matching
grid with different notes requires an explicit selection. Incompatible grids
leave timing unassigned. Authors with the original score can upgrade older
entries under **My contributions → Match reformatted tabs**.
For a video linked to a shared audio recording, the importer offers to use its
markers after checking the actual video duration. For older imports, open
**Edit → Community sync → Find markers**. If there is no exact video match,
Fretted checks the linked recording and offers **Apply markers**. Your saved
timing takes priority. Marker-only imports download no score or audio.

To make a contribution searchable by name, select **Share title and artist
in community search** when publishing, or **Share song name** under **My
contributions**. Both fields are optional for submissions. You can also search
your own contributions by local song name or ID on this device.

If you only have the recording, open **My songs → Add song → Find tabs for a recording**.
Choose an audio file or paste a YouTube link and select **Find tabs**. Select
**Import** for a result and paste the tab or choose a score file. Fretted checks
the score and offers the same marker import as a Community search.
Open **My songs → My contributions** to change a link, see votes or withdraw a submission.
Use **Add YouTube link** there to publish a related video explicitly. This lets
people find the tab from that video. Your local YouTube entries remain private.
GitHub and Google sign-in are optional and use separate accounts. Existing
member keys still work. Only configured providers are enabled. See the
[sign-in setup](community/README.md#optional-sign-in) for callback URLs and Worker secrets.

Each installation can designate one GitHub account for [community administration](community/README.md#administration).
Set `ADMIN_GITHUB_ID` on your Worker. An installation without an ID has no administrator.
After signing in with GitHub, the owner can open **My songs → My contributions → Administration**
to handle abuse and inspect the activity log. Publication stays automatic.

## Detection library

The core exports ES modules and runs in a browser, worker or Node.js. The browser
listener uses an AudioWorklet. Build the package first. Examples use the repository's
package name `fretted`. To use it in another project, install the built local package
with `npm install /path/to/Fretted`.

```ts
import { GuitarListener } from 'fretted';

const listener = new GuitarListener({ tuning: 'dropD', capo: 2 });
listener.on('note', note => console.log(note.name, note.positions));
listener.on('chord', chord => console.log(chord?.symbol, chord?.shape));
listener.on('onset', frame => console.log('Attack at', frame.time));
listener.on('error', console.error);

document.querySelector('button')?.addEventListener('click', () => listener.start());
```

Call `listener.stop()` when finished. Browser microphone access requires a secure
context such as HTTPS or localhost and may need a user gesture.

| Event | Payload | Meaning |
| --- | --- | --- |
| `frame` | `Frame` | Each analysis step, about 90 per second |
| `onset` | `Frame` | A note or chord was struck |
| `note` | `TrackedNote` | A single note started or was picked again |
| `noteend` | `TrackedNote` | A note faded or was replaced |
| `chord` | `DetectedChord \| null` | The sustained chord changed |
| `error` | `Error` | Audio pipeline or handler error |

`Frame.time` is the latest sample's timestamp on the audio context clock.
`levelDb` and `silent` describe the input level relative to `minLevelDb`.
`pitch` includes name, MIDI number, frequency, cents, clarity and possible positions.
`notes` lists simultaneous notes from low to high. `polyphonic` indicates multiple
pitches. `chord` is the current estimate. `activeNote` and `activeChord` are the
stabilized event values. `chroma` is a smoothed pitch-class profile starting at C.

### Tunings and capo

Library strings are zero-based, lowest string first. Fret numbers are relative to the
capo. A fretted note may be playable at several positions. The app displays string 1
at the top of a six-string guitar. Its open treble string is labeled lowercase e.

```ts
import { Fretboard, GuitarListener, TUNINGS } from 'fretted';

console.log(Object.keys(TUNINGS));
const listener = new GuitarListener({
  tuning: ['C2', 'G2', 'D3', 'G3', 'B3', 'D4'],
  capo: [0, 2, 2, 2, 0, 0],
});
listener.setTuning('dadgad');
listener.setCapo(3);

const board = new Fretboard({ tuning: 'standard', capo: 2 });
board.notesFromShape('320003');
board.positionsFor(57);
board.midiAt(0, 3); // 45 (A2)
```

Presets include standard, drop D, double drop D, drop C, half and whole steps down,
DADGAD, open tunings, seven-string guitar, baritone, bass, five-string bass and ukulele.
Set `a4` to change the reference frequency. A uniform capo at fret 2 turns the G shape
into `symbol: "A"` with `shape: "G"`.

### Match a target

```ts
const expected = listener.fretboard.notesFromShape('x32010');
const result = listener.match(expected);
console.log(result.hit, result.coverage, result.notes, result.extra);
console.log(listener.matchChord('Am').hit);
```

Use `match` to check specific sounding notes and `matchChord` for a chord in any
voicing. Per-note results include `present`, `score` and `cents`. Adjust `minCoverage`,
`strict`, `tolerance` in cents and `floorDb` for the exercise. For example, 0.8 coverage
allows five of six notes. Strict matching rejects extra pitches.

### Wait and tempo practice

```ts
import { WaitModePractice, TempoModePractice } from 'fretted';

const targets = [{ notes: [40], time: 0 }, { notes: [43], time: 0.5 }];
const wait = new WaitModePractice(listener, targets);
listener.on('frame', frame => {
  for (const event of wait.process(frame)) console.log(event);
});

// For a separate timed session, pass the song position for each input frame.
const timed = new TempoModePractice(listener, targets);
function evaluate(frame, songSeconds, playbackSpeed) {
  for (const event of timed.process(frame, songSeconds, playbackSpeed)) {
    if (event.type === 'hit') console.log(event.timing, event.offset * 1000, 'ms');
  }
  return timed.stats;
}
```

Map `frame.time` minus calibrated latency to playback position. A shared
`AudioContext` keeps playback and capture on one clock. Browser-reported
`listener.inputLatency` can be incomplete. The player uses `SongClock` to interpolate
between alphaTab updates. An attack targets the closest open note within ±250 ms.
Hits within ±90 ms are on time. Both windows use real playing time at any speed.

In tempo mode, text imports mark chord symbols with `strum: "symbol"` and
written ASCII chord attacks with `strum: "tab"`. Both check the chord tones
without requiring octave doublings. Only symbols allow free rhythm strokes
within the indicated duration and a late attack up to 400 ms for long chords.
The on-time threshold stays the same.

The player enables `allowChangeNoise` for synchronized recordings. If an unconfirmed
attack starts before the on-time window, a closer attack can replace it until that
window closes. A confirmed early hit keeps its timing. The library defaults to
`false` so standalone callers retain the original scoring behavior.

Repeated notes need a fresh attack. A target marked `legato: true` can follow a
hammer-on, pull-off or legato slide. Rests, tied continuations and dead notes do not
create targets. Single notes use pitch detection. Chords allow about 180 ms to settle
unless another timed attack arrives first. Stats include `onTime`, `early`, `late`,
`wrong`, `missed`, `extra` and `meanOffset`.

### Analyze PCM without a browser

```ts
import { GuitarAnalyzer } from 'fretted';

const analyzer = new GuitarAnalyzer({ sampleRate: 48000, tuning: 'standard', capo: 0 });
function processSamples(float32Samples) {
  for (const frame of analyzer.push(float32Samples)) {
    if (frame.noteStarted) console.log(frame.noteStarted.name);
  }
  return analyzer.match(['E2', 'B2', 'E3']);
}
```

### Detection and limitations

Single-note pitch uses the McLeod method with FFT autocorrelation. Polyphonic
detection finds peaks above the local noise floor, ranks playable notes by harmonic
support and subtracts each strongest candidate. A longer downsampled window helps
separate pitches below 600 Hz. Chord templates use pitch classes and the bass note
to resolve ambiguities. Attack detection compares positive spectral flux in a
20 ms window against its rolling median.

Analysis windows restart at the attack. When at least three new notes sound, a
previously present lower pitch that did not grow louder can be marked `ringing`
and excluded from chord naming. Higher ringing strings are harder to separate.
An individual picked note over sustained strings may be part of an arpeggio.

The following measurements used synthetic strings at 48 kHz. They exclude hardware
latency and do not guarantee results on a real instrument.

| Measurement | Observed value |
| --- | --- |
| Attack detection | Under 30 ms |
| Single-note event | Under 90 ms |
| Expected shape confirmed | Under 120 ms |
| Stable chord name | Up to 200 ms from silence or 300 ms after another chord |
| Tuner error | Under 3 cents |

Room noise, reverb, distortion and microphone response affect results. Adjust
`minLevelDb`, `minClarity` and `onset.threshold` as needed. Octave doublings may merge
with lower harmonics. A note an octave too low can pass loose matching. For a single
line, compare `frame.pitch` or the note event. Dense low chords can produce extra
pitches. During the first 70–120 ms after an attack the previous chord may still be
visible. Pitch follows bends and vibrato continuously, while target scoring uses
semitones. An audio signal alone cannot identify the exact finger or string used.

## Development

Use Node.js 22 and npm. From the repository root run

```sh
npm ci
npm test
npm run typecheck
npm run dev
```

Open [Fretted](http://localhost:4173/). The local server only exposes the built website.
`npm test` builds first. `npm run build` compiles TypeScript, the spectrum WebAssembly
module and the Svelte UI. `npm run typecheck` checks TypeScript and Svelte.

For local HTTPS, install mkcert and run `npm run lan -- 192.168.1.42` using your own
private IPv4 address. Open `https://192.168.1.42:4173/` on the target device.
Trust the local CA only on devices you manage. Never share the CA private key.
The LAN server serves an allowlist and keeps the last successful build during edits.

Enable test controls under **Settings → Debug and test signal** and save.
Open **Playback settings** in the player to replace the microphone with simulated
input. Auto-play normally evaluates simulated MIDI attacks directly in timed modes.
Enable **Test audio detection** to pass synthetic audio through the detector.
This is useful for checking the complete AudioWorklet path without an instrument.

### Project layout

| Location | Responsibility |
| --- | --- |
| `src/engine/` | Standalone detection library, fretboard, pitch matching and practice engines |
| `src/entries/` | Browser entry points that mount the Svelte pages |
| `src/shell/`, `src/home/` | Navigation, settings, dashboard and daily setlist |
| `src/audio/` | Microphone access, recognition presets, tuning, samples, count-in and calibration |
| `src/course/`, `src/drills/` | Lessons, ear training, chord rounds and fretboard quiz |
| `src/scales/` | Scale patterns, selection and personal bests |
| `src/library/` | Song storage, metadata, starter songs and file selection |
| `src/studio/` | Batch imports, visual arrangement editor and portable projects |
| `src/notation/` | Score imports, alphaTab targets, cursor and timing marks |
| `src/playback/` | Player coordination, transport, clock, sections, takes and scoring |
| `src/sync/` | Waveform editing, alignment worker and WebAssembly spectrum analysis |
| `src/progress/` | Profile, daily goals, setlists, session timer and record sync |
| `src/i18n/` | English source strings and German translations |
| `src/shared/` | Guitar diagrams, labels and shared controls |
| `public/` | HTML, page styles, artwork, manifest and service worker |
| `scripts/` | Browser build, local server and LAN server |
| `test/` | Automated tests, synthetic inputs and import fixtures |

Keep related Svelte components and TypeScript logic in the same feature folder.
The app consumes the detection library via the public `fretted` API. Keep
`src/engine/` independent of the app. The library build emits `dist/index.js`
and its TypeScript declarations. The website build emits `pages-dist/`.

Use English for code, comments, UI source messages and documentation. Wrap dynamic
messages in `tr()` and add their German translations to `src/i18n/german.ts`.
Static templates are translated before user data is inserted. Keep record identifiers
stable when changing labels. The historical `guitar-detect.*` keys preserve existing
browser data.

Library storage is abstracted by `LibraryProvider` in `song-store.ts`. `RecordProvider`
in `shared.ts` supplies scores and sync maps through `initRecords`. `MatchProvider.find`
in `matching.ts` returns versioned match candidates. `Editor.matchProviders` searches
local data automatically. `CommunitySync.svelte` initiates community queries on user
request and uses the same ranking logic. The browser and Worker validate the protocol
with `src/sync/community-wire.ts`. See [community setup and ranking](community/README.md).

### Dev Container and GitHub Pages

Open the repository folder in a Dev Containers client and choose **Reopen in Container**.
The Node 22 image includes Git. The repository, including its .git directory, is bind-mounted
at `/workspaces/Fretted`. Dependencies live in a separate volume. The first launch
runs `npm ci` and `npm run build`. Run `npm run dev` and open
`http://localhost:4173/` through the forwarded port.
Run `npm ci` again after changing the lockfile.

Each TypeScript entry in `src/entries/` produces a browser module under `dist/`
in the website. The practice page mounts `Practice.svelte` before importing
the notation engine so that the navigation and player controls appear immediately.
The player exposes typed actions and publishes updates through `practice-state.ts`
and `recording-controls.ts`. The sync worker and the offline asset list are built by
`scripts/build-ui.mjs`. Keep URLs relative to the document or module so the
same site works at the domain root and under a project path.

To publish, select **GitHub Actions** in **Settings → Pages** on the GitHub repository.
Push the project root (including the lockfile and workflow) to main or run the workflow
manually. Only the generated `pages-dist/` artifact is deployed. `npm run pages`
produces the same static site locally. The app opens directly at `/Fretted/`.
The interface uses system fonts. The notation workers, Bravura music font and
sounds live under `dist/notation/` in that site.
Songs, practice data and language preferences remain in browser storage per origin.
Moving from a LAN address to GitHub Pages does not transfer that data.
