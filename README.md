# FretQuest

[Open FretQuest](https://derhorst.github.io/FretQuest/) · [Guided course](https://derhorst.github.io/FretQuest/player/learn.html) · [My songs](https://derhorst.github.io/FretQuest/player/songs.html)

FretQuest is a browser-based guitar trainer and a TypeScript library for detecting notes,
chords and attacks. Use a microphone or audio interface to practice, or try the on-screen
exercises without an instrument. The interface defaults to English. Choose German
under **Settings → Profile & language**. Changing the language reloads the page.

## First session

1. Open **Learn guitar** and choose a lesson. Microphone access starts with the
   exercise. Allow access in your browser. A green microphone icon indicates an
   active input. Select it to turn the microphone off or on. Use headphones so
   the microphone picks up your guitar without the backing track. You can tune
   before you begin.
2. Choose any of the 112 lessons. The map groups them into seven levels, each
   with four modules of four lessons. Each module explains the skill and gives
   you a way to check it by ear or by feel. Use **By topic** to focus on one
   skill, such as fingerpicking, CAGED shapes or ear training.
3. Choose a short, standard or intensive exercise. Earn a star for finishing, another for
   playing without mistakes or hints, and a third for playing the entire exercise with
   the microphone. Each new star adds 50 XP.
4. Repeat the lesson or advance to the next one. Where the strum shortcut is available,
   mute the strings until the prompt appears, then strum firmly to continue.

**Short** plays one full pass. **Standard** gives you at least two passes and
36 playing steps, or three recall rounds or twelve questions in ear training.
**Intensive** doubles the standard length. Some lessons change direction, picking
order or starting chord between passes.

Open **Practice tips** during a lesson to review the module goal. **Hear this
round** previews a playing exercise and returns to your current step. Scoring
waits for you to play each target, so you can practice the tab at your own pace.
The preview stays off during recall exercises and level checks.

Each level check lists three selected lessons. Finish one pass of each without
mistakes or hints to earn the badge.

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

## Play along with a song

Open **My songs → Add song**. Drop a score and an optional recording together,
select files separately, paste tabs or enter a YouTube link. Check the title and
artist before saving. FretQuest first looks for score metadata, then audio tags
and filenames. You can edit the library entry later.

Star a song on its cover and filter your library by favorites, tuning or capo.
The difficulty estimate uses tempo and playable targets per bar. Open older entries
once to populate their track details.

Use **Play** for the score, **Practice** for repeating sections and **Edit** for
track and recording controls. In timed practice, press **A** at the start of a
passage and **B** at the end. Use **Review mistake** to loop around the first
timing or playing error. Leaving **Practice** clears the loop.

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
With an external recording or video, starting from the beginning gives a one-bar
count-in when enabled. Resuming from pause starts immediately. Synthesized backing
track options apply to MIDI playback. Opening a menu pauses playback.

### Import formats

- Guitar Pro, MusicXML (.xml, .musicxml, .mxl), TablEdit (.tef), Capella XML
  (.capx, .capxml) and alphaTex (.atex, .alphatex). The bundled
  [example score](player/beispiel-kapo.gp) includes a capo and a bass track.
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

Choose **Measure latency** in tempo mode. Listen to the first four of 16 clicks
and pick any string on each of the next twelve. The player saves the median delay
in this browser. Fewer than six detected attacks or a spread over ±60 ms requires
another attempt. The clicks use the same alphaTab playback path as accompaniment.
Repeat calibration after changing your input or output device.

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

FretQuest remembers this choice for each score and recording pair. Local practice
versions use a temporary WAV file with up to 512 MB of PCM data. Original files
remain intact. **Restore original** also restores marker editing. Matching bar
lengths can still produce audible cuts when vocals or instrumentation differ.

### YouTube

Choose an embeddable video with a fixed duration. Loading it connects to the
[YouTube IFrame Player API](https://developers.google.com/youtube/iframe_api_reference).
The player ignores start times in links so saved markers share a common clock.

In the sync assistant, choose the score timeline or a saved local recording of
the same score. The score timeline scales repeats and tempo changes to the video
duration. A local reference copies the analyzed bar times, which helps when the
video has extra credits. Pause on the first beat and confirm it. Confirm a second
position later in the video to correct drift. Review the preview before applying it.

FretQuest does not extract YouTube audio. Different arrangements need manual checks.
Markers outside the video are omitted. Repeats use backward seeks, which can buffer
or start slightly off the beat. Updating a local analysis requires reapplying its
template to the video.

## Storage and matching

Songs, tracks, recordings, high scores and sync markers stay in this browser profile
and origin. Hostnames, protocols and ports matter. A local installation and GitHub
Pages have separate libraries. Clearing site data removes local progress. Keep your
original files. Removing a library entry deletes unused local copies while preserving
the originals, markers and high scores. YouTube entries store the video ID.

The first recording replaces the score-only entry. Other recordings get separate
entries. Identical file contents share storage. Open older pairs once to add them to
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
The current app has no shared community server.

## Detection library

The core exports ES modules and runs in a browser, worker or Node.js. The browser
listener uses an AudioWorklet. Build the package first. Examples use the repository's
package name `fretquest`. To use it in another project, install the built local package
with `npm install /path/to/FretQuest`.

```ts
import { GuitarListener } from 'fretquest';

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
import { Fretboard, GuitarListener, TUNINGS } from 'fretquest';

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
import { WaitModePractice, TempoModePractice } from 'fretquest';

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
import { GuitarAnalyzer } from 'fretquest';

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
npm run player
```

Open [the trainer](http://localhost:4173/player/) or [the detection demo](http://localhost:4173/).
`npm test` builds first. `npm run build` compiles TypeScript, the spectrum WebAssembly
module and the Svelte UI. `npm run typecheck` checks TypeScript and Svelte.

For local HTTPS, install mkcert and run `npm run lan -- 192.168.1.42` using your own
private IPv4 address. Open `https://192.168.1.42:4173/player/` on the target device.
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
| `src/` | Detection, audio input, fretboard, pitch matching and practice engines |
| `player/ui/` | Svelte screens, navigation, dialogs, tuner and practice controls |
| `player/src/profile.ts` and `daily-goals.ts` | Preferences, activity history, recommendations and daily rewards |
| `player/src/course.ts`, `course-studies.ts` and `lesson-map.ts` | Lesson content, search, prerequisites and ordering |
| `player/src/score.ts` | alphaTab tracks, targets, chord labels and repeats |
| `player/src/main.ts`, `clock.ts` and `calibration.ts` | Playback, scoring, time mapping and calibration |
| `player/src/scales.ts`, `scale-grid.ts` and `scale-panel.ts` | Scale patterns, selection and personal bests |
| `player/src/editor.ts` and `analysis-worker.ts` | Waveform editing and alignment |
| `player/spectrum.wat` | Spectrum analysis compiled with wabt |
| `player/src/i18n.ts` and `german.ts` | English source strings and German translations |
| `player/build-ui.mjs` | Svelte compilation and shared browser modules |
| `demo/` | Local servers and static site packaging |

Use English for code, comments, UI source messages and documentation. Wrap dynamic
messages in `tr()` and add their German translations to `player/src/german.ts`.
Static templates are translated before user data is inserted. Keep record identifiers
stable when changing labels. The historical `guitar-detect.*` keys preserve existing
browser data.

Library storage is abstracted by `LibraryProvider` in `song-store.ts`. `RecordProvider`
in `shared.ts` supplies scores and sync maps through `initRecords`. `MatchProvider.find`
in `matching.ts` returns versioned match candidates. `Editor.matchProviders` currently
uses local data. `CommunityProvider` defines submission and voting interfaces for a
future service. Any such service should require consent, validate responses and votes,
limit results and keep original files, filenames and personal records private.

### Dev Container and GitHub Pages

Open the repository folder in a Dev Containers client and choose **Reopen in Container**.
The Node 22 image includes Git. The repository, including its .git directory, is bind-mounted
at `/workspaces/FretQuest`. Dependencies live in a separate volume. The first launch
runs `npm ci` and `npm run build`. Run `npm run player` and open
`http://localhost:4173/player/` through the forwarded port.
Run `npm ci` again after changing the lockfile.

The Svelte screens live in `player/ui`. The practice page mounts `Practice.svelte` before loading the notation engine so the library and navigation appear immediately.
The engine exposes typed actions and publishes updates through `practice-state.ts` and `recording-controls.ts`. TypeScript handles audio, scoring, alphaTab, the waveform canvas and draggable score markers. Svelte components
use the existing translations and storage keys. Add new Svelte entry points to
`player/build-ui.mjs`. Keep all asset URLs relative to the document or module.
Run `npm run typecheck` for TypeScript and Svelte diagnostics, then `npm test`.

To publish, select **GitHub Actions** in **Settings → Pages** on the GitHub repository.
Push the project root (including the lockfile and workflow) to main or run the workflow
manually. Only the generated `pages-dist/` artifact is deployed. `npm run pages`
produces the same static site locally. The root redirects to `./player/`.
Keep the bundled alphaTab files in the exported node_modules directory.
Songs, practice data and language preferences remain in browser storage per origin.
Moving from a LAN address to GitHub Pages does not transfer that data.
