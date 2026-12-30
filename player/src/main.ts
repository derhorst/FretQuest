import {tr} from './i18n.ts';
import {strumNext,resetStrum} from './strum-next.ts';
import {stringLabel} from './string-label.ts';
import {tuningFrame} from './tuner.ts';
import {markPattern} from './pattern.ts';
import {estimatedScores} from './text-score.ts';
import {countIn,countPattern} from './count-in.ts';
import {autoMic,openMic,cancelMicStart} from './microphone.ts';
import {cursorAt,cursorPoints,nearestOccurrence,type CursorPoint} from './recording-cursor.ts';
import {importSong,scoreExtensions} from './import-score.ts';
import {mountDrop} from './file-drop.ts';
import {initRecords,records} from './shared.ts';
import { showGrip } from './grip.ts';
import { SongLibrary } from './song-library.ts';
import type { Song, Backing } from './song-store.ts';
import { strumSignal, spoiled, clearVoices } from './test-signal.ts';
import { $ } from './dom.ts';
import { mountMenus } from './menus.ts';
import { mountScales, startBpm, goalBpm, bpmInput } from './scale-panel.ts';
import { nextScaleRound, perfectScale, scaleBest } from './scales.ts';
import { Youtube, videoId } from './youtube.ts';
import { fileId } from './file-id.ts';
import { Editor } from './editor.ts';
import { Ranking, points, rankingKey } from './ranking.ts';
import * as alphaTab from '@coderline/alphatab';
import {
  Fretboard,
  GuitarListener,
  TempoModePractice,
  WaitModePractice,
  noteName,
  type Frame,
  type ListenerOptions,
  type PracticeEvent,
  type PracticeMatcher,
  type TempoEvent,
  type TempoResult,
} from 'fretquest';
import { CALIBRATION_BEAT, CALIBRATION_BEATS, CALIBRATION_LEAD_IN, CALIBRATION_TEX, TapCollector, evaluateTaps } from './calibration.ts';
import { SongClock } from './clock.ts';
import { EXAMPLE_TEX } from './example.ts';
import { recordingTimeline, alignmentEvents, annotateChords, fretboardFor, listTracks, playbackTargetsFor, targetsFor, type ScoreTarget } from './score.ts';

type Beat = alphaTab.model.Beat;
type Mode = 'wait' | 'tempo' | 'rank';

await initRecords();

const ASSETS = new URL('../../node_modules/@coderline/alphatab/dist',import.meta.url).href;
const api = new alphaTab.AlphaTabApi($('score'), {
  core: { fontDirectory: `${ASSETS}/font/`, enableLazyLoading: false },
  display: { staveProfile: alphaTab.StaveProfile.Tab },
  notation: { rhythmMode: alphaTab.TabRhythmMode.ShowWithBars },
  player: {
    playerMode: alphaTab.PlayerMode.EnabledSynthesizer,
    soundFont: `${ASSETS}/soundfont/default.sf3`,
    enableCursor: true,
    enableUserInteraction: true,
    scrollMode: alphaTab.ScrollMode.Continuous,
    scrollOffsetY: -250,
  },
});

let score: alphaTab.model.Score | null = null;
let trackIndex = 0;
let fretboard = new Fretboard();
let mode: Mode = 'wait';
let listener: GuitarListener | null = null;
let context: AudioContext | null = null;
let bus: GainNode | null = null;
let latest: Frame | null = null;
const matcher: PracticeMatcher = {
  match: (expected, options) => listener!.match(expected, options),
  matchAttack: (expected, options) => listener!.matchAttack(expected, options)
};

// Wait mode: the notes as written.
let targets: ScoreTarget[] = [];
let practice: WaitModePractice<Beat> | null = null;
let flashUntil = 0;

// Tempo mode: the notes as the player performs them, repeats unrolled.
let played: ScoreTarget[] = [];
let tempo: TempoModePractice<Beat> | null = null;
let playing = false;
const clock = new SongClock();
let finishedAt = -Infinity;
/** Frames from the moments before the clock is known, so that the first note is not lost. */
let waiting: Frame[] = [];
type TimingMark={result:TempoResult;offset?:number};
const marks = new Map<number, TimingMark>();

// Latency measurement: its own, hidden alphaTab that plays nothing but the click track.
let clicks: alphaTab.AlphaTabApi | null = null;
let measuring = false;
const clickClock = new SongClock();
const taps = new TapCollector();

/** Test signal only: seconds by which its attacks are held back, like a slow audio input. */
let simulatedDelay = 0;

let autoTimer: number | null = null;
let autoNext = 0;
let scripted = false;
let demoNext = 0;
const checkSignal = $<HTMLInputElement>('checkSignal');
const autoPlan: string[] = [];

let scoreId = 'example-v1';
let scoreFile: File | undefined;
let fallbackTimeline:alphaTab.midi.MidiTickLookup|undefined;
let reading:{audio?:File}|undefined;
let loadingScore: {file: File; song?: Song; audio?: File} | undefined;
let restore: {song?: Song; audio?: File} | undefined;
let library: SongLibrary | undefined;
let version = 0;
let backing: Backing | undefined;
let backingFile: File | undefined;

function rememberSong() {
  if (scoreFile) void library?.remember(scoreFile,scoreId,trackIndex,backing,backingFile);
}

function clearSong() {
  reading=undefined;
  version++;
  loadingScore = restore = scoreFile = backing = backingFile = undefined;
  library?.clear();
  editor.close();
}

async function openScore(file: File, song?: Song, audio?: File) {
  const request = ++version;
  const pending=reading={audio};
  let bytes:ArrayBuffer,id:string;
  try {
    bytes=await file.arrayBuffer();
    id=await fileId(bytes);
  } finally {
    if(reading===pending) reading=undefined;
  }
  audio=pending.audio;
  if(audio && song?.backing?.kind==='youtube') song=undefined;
  if (request !== version) return;
  const parsed=await importSong(new Uint8Array(bytes),api.settings,file.name);
  if(request!==version) return;
  if(!listTracks(parsed).some(t=>t.playable)) throw Error(tr('Keine spielbare Gitarrenspur gefunden.'));
  setMessage('');
  clearSong();
  stopPlayback();
  scoreId = id;
  loadingScore = {file,song,audio};
  api.renderScore(parsed);
}

let recordingBeat: Beat | null = null;
let recordingPoints:CursorPoint[]=[];
const cursorOffset=$<HTMLInputElement>('cursorOffset');
let cancelCount: (()=>void) | undefined;

function beginCount(){
  const map=editor.map;
  const bar=currentTimeline()?.masterBars[0]?.masterBar;
  if(!map || !bar || !score || !map.bars[1]) return playRecording();
  const length=map.media(map.bars[1].time)-map.media(map.bars[0].time);
  const pattern=countPattern(bar.timeSignatureNumerator,bar.timeSignatureDenominator,length,clock.speed,score.tempo || 120);
  const ctx=new AudioContext({latencyHint:'interactive'});
  let silence: (()=>void) | undefined;
  const clear=()=>{
    silence?.();
    void ctx.close();
    cancelCount=undefined;
    setPlaying(false);
    $('listen').textContent=tr('Anhören');
  };
  const cancel=()=>{
    clear();
    stopAuto();
    if(mode==='rank') {ranking.abort();renderRanking();}
  };
  cancelCount=cancel;
  const display=(beat:number)=>{
    $('play').textContent=$('listen').textContent=tr('Stopp · ')+beat+' / '+pattern.beats;
  };
  display(0);
  void ctx.resume().then(()=>{
    if(!ctxIsActive()) return;
    silence=countIn(ctx,pattern,display,()=>{
      clear();
      playRecording();
    });
  }).catch(()=>{
    if(!ctxIsActive()) return;
    clear();
    playRecording();
  });
  function ctxIsActive(){return cancelCount===cancel;}
}

const editor = new Editor(() => {
  cancelCount?.();
  ranking.abort();
  stopAuto();
  setPlaying(false);
  clock.reset();
  waiting = [];
  recordingBeat = null;
  api.settings.player.enableSeekToClick=!editor.map;
  api.settings.player.enablePlaybackRangeSelection=!editor.map;
  $('listen').textContent = tr('Anhören');
  $<HTMLButtonElement>('play').disabled=!editor.map && !api.isReadyForPlayback;
  buildTempo();
  setVerdict('', '');
  updateRecording();
  placeCursor(false);
}, seekRecording);


function atStart() {
  return editor.map ? editor.audio.currentTime === 0 || editor.audio.ended : api.tickPosition === 0;
}

function stopPlayback() {
  cancelCount?.();
  if (!editor.map) return api.stop();
  editor.audio.pause();
  editor.audio.currentTime = 0;
  recordingState(false);
  updateRecording();
}

function pausePlayback() {
  cancelCount?.();
  if (editor.map) editor.audio.pause();
  else api.pause();
}

function togglePlayback() {
  if (editor.video && !editor.map) return;
  if (!editor.map) return api.playPause();
  if (!editor.audio.paused) return editor.audio.pause();
  if (measuring) cancelMeasuring();
  if (editor.audio.ended) editor.audio.currentTime = 0;
  if(atStart() && !scalePage && $<HTMLInputElement>('countIn').checked) return beginCount();
  playRecording();
}

function playRecording(){
  editor.audio.playbackRate = clock.speed;
  void editor.audio.play().catch(error => {
    if (error.name !== 'AbortError') setMessage(tr('Wiedergabe fehlgeschlagen: ') + error.message);
  });
}

function setPlaying(active: boolean) {
  if(active) $('exerciseEnd').hidden=true;
  playing = active;
  document.body.classList.toggle('playing', active);
  $('play').textContent = active ? 'Pause' : tr('Abspielen');
}

function recordingState(active: boolean) {
  if(!active && cancelCount) return;
  if(active) cancelCount?.();
  setPlaying(active);
  clock.reset();
  waiting = [];

  $('listen').textContent = active ? 'Pause' : tr('Anhören');
}

function seekRecording(time: number) {
  cancelCount?.();
  if (!editor.map || mode === 'rank') return;
  const seconds = Math.max(0, Math.min(time,editor.map.duration));
  editor.audio.currentTime = seconds;
  reposition(seconds);
}

function reposition(seconds:number) {
  cancelCount?.();
  clock.reset();
  waiting = [];
  tempo?.seek(seconds);
  demoNext = autoNext = played.findIndex(t=>t.time! >= seconds);
  for (const index of marks.keys()) if (played[index].time! >= seconds) marks.delete(index);
  drawMarks();
  renderStatus();
  updateRecording();
}

function updateRecording() {
  if (!editor.map) return;
  const seconds = editor.audio.currentTime;
  editor.update(seconds,playing);
  if (playing && listener?.audioContext && !editor.audio.seeking) updateSongClock(seconds,listener.audioContext.currentTime);
  // The display lead is in wall-clock milliseconds. Keep scoring and
  // waveform positions on the original media clock, including after a seek.
  const lead=playing && !editor.audio.seeking ? cursorOffset.valueAsNumber*clock.speed/1000 : 0;
  const beat=cursorAt(recordingPoints,seconds+lead);
  if (beat !== recordingBeat) {
    recordingBeat = beat;
    placeCursor(playing);
  }
}

editor.local.onplaying = () => { if (editor.map && !editor.video) recordingState(true); };
editor.local.onwaiting = () => clock.reset();
editor.local.onpause = () => {
  // A queued pause from rewinding must not stop the next demo.
  if (!editor.map || editor.video || cancelCount || !editor.local.paused) return;
  recordingState(false);
  updateRecording();
  stopAuto();
};
editor.local.onended = () => {
  if(editor.map && !editor.video && mode!=='wait') showExerciseEnd();
  if (editor.map && !editor.video && tempo && listener) for (const event of tempo.end(clock.speed)) handleTempo(event);
};
editor.local.onseeked = () => { clock.reset(); updateRecording(); };
$('listen').onclick = () => $('play').click();
function currentTimeline(){
  const cache=api.tickCache;
  return cache?.masterBars.length ? cache : fallbackTimeline;
}
function prepareRecording() {
  if (editor.video) editor.close();
  if(score && (!currentTimeline() || !played.length)){
    try{
      if(!currentTimeline()) fallbackTimeline=recordingTimeline(score,api.settings);
      buildTempo();
    }catch{
      setMessage(tr('Taktfolge konnte nicht berechnet werden. Bitte eine andere Notenspur wählen.'));
      return;
    }
  }
  const lookup = currentTimeline();
  if (!score || !lookup?.masterBars.length || !played.length) {
    setMessage(tr('Bitte zuerst eine spielbare Tabulatur laden.'));
    return;
  }
  setMessage('');
  if (measuring) cancelMeasuring();
  setMode('tempo');
  stopAuto();
  stopPlayback();
  const occurrences = new Map<number,number>();
  const bars = lookup.masterBars.map(bar => {
    const n = bar.masterBar.index + 1;
    const pass = (occurrences.get(n) ?? 0) + 1;
    occurrences.set(n,pass);
    return { label: tr('Takt ') + n + (pass > 1 ? ' · ' + pass : ''), time: lookup.tickToTime(bar.start,false)/1000 };
  });
  bars.push({ label:tr('Ende'), time: lookup.tickToTime(lookup.masterBars[lookup.masterBars.length-1].end,false)/1000 });
  return {bars,lookup,part:score};
}

const speedSelect=$<HTMLSelectElement>('speed');
const standardRates=Array.from(speedSelect.options);
const modeSelect=$<HTMLSelectElement>('mode');
const videoForm=$<HTMLFormElement>('youtubeForm');
function showVideoForm(show:boolean){
  videoForm.hidden=!show;
  $('youtubeToggle').setAttribute('aria-expanded',String(show));
  if(show) $('youtubeUrl').focus();
}
$('youtubeToggle').onclick=()=>showVideoForm(Boolean(videoForm.hidden));
$('closeVideo').onclick=()=>editor.close();

function compactVideo(enabled:boolean) {
  document.body.classList.toggle('compactVideo',enabled);
  $('compactVideo').textContent=enabled ? tr('Zeitleiste anzeigen') : tr('Zeitleiste ausblenden');
  $('compactVideo').setAttribute('aria-pressed',String(enabled));
}
$('compactVideo').onclick=()=>{
  compactVideo(!document.body.classList.contains('compactVideo'));
  if(document.body.classList.contains('compactVideo')) $('videoBox').scrollIntoView({block:'start'});
  else window.scrollTo(0,0);
};

function setVideoRate(rate:number) {
  clock.speed=rate;
  clock.reset();
  speedSelect.value=String(rate);
  api.playbackSpeed=rate;
}

editor.onVideoClosed=()=>{
  $('videoBox').hidden=true;
  $('videoFrame').replaceChildren();
  compactVideo(false);
  document.body.classList.remove('video');
  modeSelect.disabled=false;
  speedSelect.disabled=false;
  speedSelect.replaceChildren(...standardRates);
  setVideoRate(1);
};
videoForm.onsubmit=event=>{
  event.preventDefault();
  const id=videoId($<HTMLInputElement>('youtubeUrl').value);
  if(!id) return setMessage(tr('Bitte einen gültigen YouTube-Videolink einfügen.'));
  openVideo(id);
};

function openVideo(id:string) {
  const prepared=prepareRecording();
  if(!prepared) return;
  editor.close();
  api.stop();
  modeSelect.disabled=true;
  setVideoRate(1);
  speedSelect.disabled=true;
  showVideoForm(false);
  $('videoBox').hidden=false;
  $('audioInfo').textContent=tr('YouTube wird geladen …');
  const frame=document.createElement('div');
  $('videoFrame').replaceChildren(frame);
  const video:Youtube=new Youtube({
    ready(duration){
      api.stop();
      document.body.classList.add('video');
      editor.attach(scoreId,'youtube.'+id,prepared.bars,duration,'YouTube · '+id,alignmentEvents(prepared.part,prepared.lookup));
      backing={kind:'youtube',id};
      backingFile=undefined;
      rememberSong();
      speedSelect.disabled=false;
      speedSelect.replaceChildren(...video.rates.map(rate=>new Option(Math.round(rate*100)+' %',String(rate))));
    },
    state(active,ended){
      recordingState(active);
      updateRecording();
      if(ended) { stopAuto(); if(mode!=='wait') showExerciseEnd(); }
      if(ended && tempo && listener) for(const event of tempo.end(clock.speed)) handleTempo(event);
    },
    seek:reposition,
    rate:setVideoRate,
    error(message){
      editor.close();
      showVideoForm(true);
      setMessage(message);
    }
  });
  editor.video=video;
  void video.open(frame,id);
}

$('recording').onchange = async () => {
  const field = $<HTMLInputElement>('recording');
  const file = field.files?.[0];
  field.value = '';
  if (file) await selectAudio(file);
};

async function selectAudio(file:File){
  const pending=reading??loadingScore;
  if(pending){
    pending.audio=file;
    setMessage(file.name+tr(' vorgemerkt · Noten werden geladen …'));
    return;
  }
  if(!score){
    restore={audio:file};
    setMessage(file.name+tr(' vorgemerkt · Noten werden geladen …'));
    return;
  }
  await openAudio(file);
}

async function openAudio(file:File) {
  const prepared=prepareRecording();
  if (!prepared) return;
  const {bars,lookup,part}=prepared;
  const id=await editor.load(file,scoreId,bars,alignmentEvents(part,lookup),estimatedScores.has(part));
  if (id && editor.map) {
    backing={kind:'local',id,name:file.name};
    backingFile=file;
    rememberSong();
    api.stop();
    if (mode === 'wait') setMode('tempo');
  }
}

// ---------------------------------------------------------------- score

function setMessage(text: string): void {
  $('message').textContent = text;
}

function loadExample(): void {
  setMessage('');
  clearSong();
  scoreId = 'example-v1';
  api.tex(EXAMPLE_TEX);
}

let scoreTitle = '';
api.scoreLoaded.on((loaded) => {
  ranking.abort();
  score = loaded;
  fallbackTimeline=undefined;
  annotateChords(loaded);
  const tracks = listTracks(loaded);
  const select = $<HTMLSelectElement>('track');
  select.replaceChildren(...tracks.map((track) => new Option(track.playable ? track.name : `${track.name}${tr(" (keine Tabulatur)")}`, String(track.index))));
  for (const option of select.options) option.disabled = !tracks[Number(option.value)].playable;
  const pending = loadingScore;
  loadingScore = undefined;
  const first = tracks.find(t => t.playable && t.index === pending?.song?.track) ?? tracks.find(t => t.playable);
  scoreTitle = [loaded.title, loaded.artist].filter(Boolean).join(' – ') || tr('Ohne Titel');
  $('title').textContent = scoreTitle;
  if (pending?.song) library?.select(pending.song);
  if (!first) {
    targets = [];
    played = [];
    practice = null;
    tempo = null;
    selectRanking();
    setMessage(tr('Diese Datei enthält keine Spur mit Tabulatur.'));
    renderStatus();
    return;
  }
  select.value = String(first.index);
  if (pending) {
    scoreFile = pending.file;
    if (pending.song?.backing || pending.audio) restore = {song:pending.song,audio:pending.audio};
  }
  selectTrack(first.index, first.index !== 0);
  if (pending && !restore) rememberSong();
  if (restore) queueMicrotask(restoreRecording);
});

api.error.on((error) => setMessage(`${tr("Die Datei konnte nicht gelesen werden: ")}${error.message}`));
api.postRenderFinished.on(() => {
  placeCursor(false);
  drawMarks();
});
api.midiLoaded.on(() => {
  buildTempo();
  restoreRecording();
});
function restoreRecording(){
  if(!restore || !score) return;
  const {song,audio} = restore;
  restore = undefined;
  if (song?.backing?.kind === 'youtube' && !audio) {
    $<HTMLInputElement>('youtubeUrl').value = 'https://youtu.be/'+song.backing.id;
    openVideo(song.backing.id);
  } else if (audio) void openAudio(audio);
}
let startFromGrid=false;
let demoRound=false;
api.playerReady.on(() => {
  $<HTMLButtonElement>('play').disabled = false;
  $('play').textContent = tr('Abspielen');
  if(startFromGrid){
    startFromGrid=false;
    if((mode==='tempo' || (mode==='rank' && listener)) && !measuring) $('play').click();
    else if(!listener) setMessage(tr('Übung geladen. Zum Spielen muss das Mikrofon oder das Testsignal aktiv sein.'));
  }
});
let pressedBeat:Beat|null=null;
api.beatMouseUp.on(beat=>{
  if(!beat || beat!==pressedBeat || !editor.map || mode!=='tempo') return;
  const point=nearestOccurrence(recordingPoints,beat,editor.audio.currentTime);
  if(!point) return;
  if(point.seconds<0 || point.seconds>editor.map.duration){
    setMessage(tr('Diese Note liegt außerhalb der Aufnahme. Bitte die Taktmarken prüfen.'));
    return;
  }
  setMessage('');
  seekRecording(point.seconds);
  editor.center(point.seconds);
});
api.beatMouseDown.on((beat) => {
  pressedBeat=beat;
  if (mode !== 'wait' || !practice) return;
  const index = targets.findIndex((target) => target.data === beat || target.tick === beat.absolutePlaybackStart);
  if (index < 0) return;
  practice.seek(index);
  renderStatus();
  placeCursor(false);
});

function selectTrack(index: number, render: boolean): void {
  $('exerciseEnd').hidden=true;
  if (!score) return;
  stopAuto();
  if (playing || editor.map) stopPlayback();
  trackIndex = index;
  const track = score.tracks[index];
  fretboard = fretboardFor(track.staves[0]);
  targets = targetsFor(score, index);
  listener?.setFretboard(fretboard);
  practice = new WaitModePractice<Beat>(matcher, targets);
  buildTempo();
  if(editor.map) updateRecording();
  setVerdict('', '');
  const capo = fretboard.uniformCapo;
  $('tuning').textContent = `${tr("Stimmung: ")}${fretboard.tuning.map((midi,i) => stringLabel(midi,i,fretboard.strings)).join(' ')}${capo ? `${tr(" · Kapodaster im ")}${capo}${tr(". Bund")}` : ''}`;
  if (render) api.renderTracks([track]);
  applyMute();
  renderStatus();
  placeCursor(false);
}

/** The tempo mode follows alphaTab's own time axis, which exists once the MIDI data is there. */
function buildTempo(): void {
  marks.clear();
  drawMarks();
  recordingPoints=[];
  const lookup = currentTimeline();
  if (!score || !lookup) {
    played = [];
    tempo = null;
    return;
  }
  played = playbackTargetsFor(score, trackIndex, lookup);
  const map = editor.map;
  if (map) {
    recordingPoints=cursorPoints(score.tracks[trackIndex].staves[0],lookup,map);
    for (const target of played) {
      const time = target.time!;
      target.time = map.media(time);
      target.duration = map.media(time + target.duration!) - target.time;
    }
    const outside = played.filter(t=>t.notes.length && (t.time! < 0 || t.time! >= map.duration)).length;
    $('syncWarning').textContent = outside ? outside+tr(' Anschläge außerhalb der Aufnahme. Für die vollständige Spur zu MIDI wechseln.') : '';
    if(outside) played=played.filter(t=>t.time!>=0 && t.time!<map.duration);
  }
  tempo = new TempoModePractice<Beat>(matcher, played);
  if (map && editor.audio.currentTime > 0) tempo.seek(editor.audio.currentTime);
  selectRanking();
  renderStatus();
}

// ---------------------------------------------------------------- cursor and marks

function placeCursor(scroll: boolean): void {
  const cursor = $('cursor');
  const beat = mode === 'wait' ? practice?.current?.data : editor.map ? recordingBeat : null;
  const bounds = beat ? api.boundsLookup?.findBeat(beat) : null;
  if (!bounds) {
    cursor.hidden = true;
    return;
  }
  const bar = bounds.barBounds.masterBarBounds.visualBounds;
  const width = Math.max(14, bounds.visualBounds.w);
  cursor.hidden = false;
  cursor.style.left = `${bounds.visualBounds.x + bounds.visualBounds.w / 2 - width / 2}px`;
  cursor.style.top = `${bar.y}px`;
  cursor.style.width = `${width}px`;
  cursor.style.height = `${bar.h}px`;
  if (scroll && editor.video) {
    const sheet=$('wrap').parentElement!;
    const top=cursor.offsetTop;
    if(top<sheet.scrollTop || top+cursor.offsetHeight>sheet.scrollTop+sheet.clientHeight)
      sheet.scrollTop=Math.max(0,top-30);
  } else if (scroll) {
    const box = cursor.getBoundingClientRect();
    if (box.top < 260 || box.bottom > window.innerHeight - 80) cursor.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }
}

/** A coloured dot under every note that has been judged in the tempo mode. */
const dots = new Map<Beat,HTMLButtonElement>();
function drawMarks(changed?:number): void {
  const layer = $('marks');
  if (changed === undefined) {
    dots.clear();
    layer.replaceChildren();
  }
  if (mode === 'wait') return;
  // With repeats a beat is played more than once; the latest pass is shown.
  const byBeat = new Map<Beat, TimingMark>();
  if (changed !== undefined) byBeat.set(played[changed].data, marks.get(changed)!);
  else for (const [index, result] of marks) byBeat.set(played[index].data, result);
  const width = $('wrap').clientWidth;
  for (const [beat, {result,offset}] of byBeat) {
    const bounds = api.boundsLookup?.findBeat(beat);
    if (!bounds) continue;
    const bar = bounds.barBounds.masterBarBounds.visualBounds;
    const dot = document.createElement('button');
    dot.type='button';
    const ms=offset===undefined?null:Math.round(offset*1000);
    const timing=ms===null?tr('Ausgelassen'):ms===0?tr('0 ms · genau im Takt'):
      Math.abs(ms)+' ms '+(ms<0?tr('zu früh'):tr('zu spät'));
    dot.dataset.hint=(result==='wrong'?tr('Falsch · '):'')+timing;
    dot.setAttribute('aria-label',dot.dataset.hint);
    dot.className = `mark ${result}`;
    const x=bounds.visualBounds.x+bounds.visualBounds.w/2;
    if(x<100) dot.style.setProperty('--shift','0%');
    else if(x>width-100) dot.style.setProperty('--shift','-100%');
    dot.style.left = `${x - 5}px`;
    dot.style.top = `${bar.y + bar.h + 2}px`;
    dots.get(beat)?.remove();
    dots.set(beat,dot);
    layer.append(dot);
  }
}

// ---------------------------------------------------------------- status

function names(notes: ReadonlyArray<number>): string {
  return notes.map((midi) => noteName(midi)).join(' ');
}


function short(target: ScoreTarget): string {
  const pos=target.positions?.[0];
  if(pos && target.notes.length===1 && !target.chord){
    return stringLabel(target.notes[0],pos.string,fretboard.strings,pos.fret);
  }
  return target.chord ?? names(target.notes);
}


function setVerdict(text: string, kind: '' | 'hit' | 'warn' | 'miss' | 'early' | 'late'): void {
  $('verdict').textContent = text;
  $('verdict').className = `verdict ${kind}`;
}

const ranking = new Ranking();

function selectRanking() {
  if (mode !== 'rank') return;
  ranking.select(rankingKey(scoreTitle, trackIndex, clock.speed, !!bus, played));
  renderRanking();
}

function renderRanking() {
  if (mode !== 'rank') return;
  const total = played.filter(t => t.notes.length).length;
  $('points').textContent = (tempo ? points(tempo.stats) : 0) + ' / ' + total * 100 + tr(' Punkte');
  $('best').textContent = tr('Highscore ') + (ranking.entries[0]?.points ?? '–');
  const source = bus ? tr('Testsignal') : tr('Mikrofon');
  $('rankStatus').textContent = source + ' · ' + Math.round(clock.speed * 100) + ' % · ' +
    (ranking.message || (listener ? tr('Bereit') : tr('Eingang starten')));
  $('leaders').replaceChildren(...ranking.entries.map(entry => {
    const row = document.createElement('li');
    row.textContent = entry.points + tr(' Punkte · ') + new Date(entry.date).toLocaleDateString(document.documentElement.lang);
    if (entry === ranking.latest) row.className = 'latest';
    return row;
  }));
  if (!ranking.entries.length) $('leaders').textContent = tr('Noch kein Ergebnis');
}

function resetRanking() {
  if (mode !== 'rank') return;
  ranking.abort();
  clock.reset();
  waiting = [];
  tempo?.reset();
  marks.clear();
  drawMarks();
  selectRanking();
  renderStatus();
}

function renderStatus(): void {
  renderRanking();
  if (mode !== 'wait') {
    const playable = played.filter((target) => target.notes.length > 0).length;
    const stats = tempo?.stats;
    const judged = stats ? stats.onTime + stats.early + stats.late + stats.wrong + stats.missed : 0;
    $('progress').style.width = playable ? `${(judged / playable) * 100}%` : '0';
    $('progressText').textContent = `${judged}${tr(" von ")}${playable}`;
    $('stats').textContent = stats
      ? `${tr("Im Takt ")}${stats.onTime}${tr(" · zu früh ")}${stats.early}${tr(" · zu spät ")}${stats.late}${tr(" · falsch ")}${stats.wrong}${tr(" · ausgelassen ")}${stats.missed}${tr(" · zusätzlich ")}${stats.extra}` +
        (stats.onTime + stats.early + stats.late ? ` · Ø ${stats.meanOffset >= 0 ? '+' : '−'}${Math.abs(Math.round(stats.meanOffset * 1000))} ms` : '')
      : tr('Die Wiedergabe wird vorbereitet …');
    return;
  }
  const playable = targets.filter((target) => target.notes.length > 0).length;
  const current = practice ? (targets[practice.index] ?? null) : null;
  showNext(current, practice !== null && targets.length > 0 && !current);
  const hits = practice?.hits ?? 0;
  const misses = practice?.misses ?? 0;
  const done = practice ? targets.slice(0, practice.index).filter((target) => target.notes.length > 0).length : 0;
  $('progress').style.width = playable ? `${(done / playable) * 100}%` : '0';
  $('progressText').textContent = `${done}${tr(" von ")}${playable}`;
  $('stats').textContent = `${tr("Treffer ")}${hits}${tr(" · Fehlversuche ")}${misses}${tr(" · Trefferquote ")}${hits + misses ? `${Math.round((hits / (hits + misses)) * 100)} %` : '–'}`;
}

const gripButton = $<HTMLButtonElement>('gripButton');
let shownTarget: ScoreTarget | undefined;

gripButton.onclick = () => {
  const selected = shownTarget;
  if (!selected) return;
  pauseForMenu();
  const sequence = mode === 'wait' ? targets : played;
  const index = sequence.indexOf(selected);
  const nearby = sequence.slice(Math.max(0,index-3),index+4)
    .flatMap(step => step.positions?.map(p => p.fret) ?? []);
  showGrip(selected, fretboard, nearby);
};

function showNext(target: ScoreTarget | null | undefined, finished = false): void {
  const next = target ? short(target) : finished ? tr('Geschafft') : '–';
  if ($('next').textContent !== next) $('next').textContent = next;
  if (shownTarget === target) return;
  shownTarget = target ?? undefined;
  const pos=target?.positions?.length===1 ? target.positions[0] : undefined;
  $('nextString').textContent=pos
    ? tr('Saite ')+(fretboard.strings-pos.string)+' · '+(pos.fret?tr('Bund ')+pos.fret:tr('leer')) : '';
  if(scalePage){
    const sequence=mode==='wait'?targets:played;
    const i=target?sequence.indexOf(target):-1;
    markPattern($('scalePattern'),target?.positions,i>=0?sequence[i+1]?.positions:undefined);
  }
  $('next').classList.toggle('idle', !target);
  gripButton.disabled = scalePage || !target?.positions?.length;
  gripButton.setAttribute('aria-label', tr('Griffdiagramm anzeigen · ') + next);
}

function handleWait(event: PracticeEvent<Beat>): void {
  if (event.type === 'hit') {
    setVerdict(`${tr("Richtig: ")}${short(event.target as ScoreTarget)}${event.attempts > 1 ? ` (${event.attempts}${tr(". Versuch)")}` : ''}`, 'hit');
    flash('hit');
  } else if (event.type === 'miss') {
    setVerdict(wrongText(event.target as ScoreTarget, event.heard, event.missing), 'miss');
    flash('miss');
  } else {
    setVerdict(`${tr("Geschafft: ")}${event.hits}${tr(" Treffer, ")}${event.misses} ${event.misses===1?tr('Fehlversuch'):tr('Fehlversuche')}.`, 'hit');
    stopAuto();
    showExerciseEnd();
  }
  renderStatus();
  placeCursor(true);
}

function wrongText(target: ScoreTarget, heard: number[], missing: number[]): string {
  const sounded = heard.length ? names(heard) : tr('nichts Eindeutiges');
  const lacking = target.notes.length > 1 && missing.length ? `${tr(" Es fehlt: ")}${names(missing)}.` : '';
  return `${tr("Falsch: gehört ")}${sounded}${tr(", erwartet ")}${short(target)}.${lacking}`;
}

function handleTempo(event: TempoEvent<Beat>): void {
  const ms = (seconds: number) => `${seconds >= 0 ? '+' : '−'}${Math.abs(Math.round(seconds * 1000))} ms`;
  if (event.type === 'hit') {
    marks.set(event.index,{result:event.timing,offset:event.offset});
    const target = event.target as ScoreTarget;
    if (event.timing === 'onTime') setVerdict(`${tr("Im Takt: ")}${short(target)} (${ms(event.offset)})`, 'hit');
    else setVerdict(`${event.timing === 'early' ? tr('Zu früh') : tr('Zu spät')}: ${short(target)} (${ms(event.offset)})`, event.timing);
  } else if (event.type === 'wrong') {
    marks.set(event.index,{result:'wrong',offset:event.offset});
    setVerdict(wrongText(event.target as ScoreTarget, event.heard, event.missing), 'miss');
  } else if (event.type === 'missed') {
    marks.set(event.index,{result:'missed'});
    setVerdict(`${tr("Ausgelassen: ")}${short(event.target as ScoreTarget)}`, 'miss');
  } else if (event.type === 'extra') {
    setVerdict(`${tr("Zusätzlicher Anschlag")}${event.heard.length ? `: ${names(event.heard)}` : ''}`, 'warn');
  } else {
    const { onTime, early, late, wrong, missed } = event.stats;
    const total = onTime + early + late + wrong + missed;
    if (mode === 'rank') ranking.finish(event.stats, played.filter(t => t.notes.length).length);
    setVerdict(`${tr("Fertig: ")}${onTime + early + late}${tr(" von ")}${total}${tr(" richtig, davon ")}${onTime}${tr(" im Takt.")}`, 'hit');
  }
  renderStatus();
  if ('index' in event) drawMarks(event.index);
}

function flash(kind: 'hit' | 'miss'): void {
  const cursor = $('cursor');
  cursor.classList.remove('hit', 'miss');
  cursor.classList.add(kind);
  flashUntil = performance.now() + 350;
}

function renderLive(): void {
  requestAnimationFrame(renderLive);
  if (editor.map && playing) updateRecording();
  if (flashUntil && performance.now() > flashUntil) {
    $('cursor').classList.remove('hit', 'miss');
    flashUntil = 0;
  }
  const frame = latest;
  const heard = !frame || frame.silent ? '' : frame.pitch && !frame.polyphonic ? frame.pitch.name : (frame.activeChord?.symbol ?? frame.notes.map((note) => note.name).join(' '));
  if ($('heard').textContent !== (heard || '–')) $('heard').textContent = heard || '–';
  $('heard').classList.toggle('idle', !heard);
  $('level').style.width = frame ? `${Math.max(0, Math.min(100, ((frame.levelDb + 60) / 60) * 100))}%` : '0';
  if (mode !== 'wait') {
    const song = songNow() ?? api.timePosition / 1000;
    showUpcoming(song);
  }
}

function showUpcoming(song:number){
  const upcoming = played.find((target) => target.notes.length > 0 && target.time! >= song - 0.05);
  showNext(upcoming, played.length > 0 && !upcoming);
}

// ---------------------------------------------------------------- playback and clock

function latency(): number {
  return (Number($<HTMLInputElement>('latency').value) || 0) / 1000;
}

/** Where the piece is right now, on the clock of the listener's audio context. */
function songNow(): number | null {
  if (editor.map) return editor.audio.currentTime;
  const now = listener?.audioContext?.currentTime;
  return now === undefined || !playing ? null : clock.songAt(now);
}

const scalePage = new URLSearchParams(location.search).has('scales');
const adaptive = $<HTMLInputElement>('adaptive');
let exercise = '';
let attemptBpm = 0;

function showBest(bpm=0) {
  try {
    const best = scaleBest(records, exercise, bpm);
    $('scaleBest').textContent = tr('Besttempo · ') + (best ? best.toLocaleString(document.documentElement.lang) + ' BPM' : '–');
  } catch {
    $('scaleBest').textContent = tr('Besttempo · Speicher nicht verfügbar');
  }
}
let round = { bpm: startBpm(), clean: 0, done: false };
let repeatTimer: number | undefined;
const training = () => scalePage && adaptive.checked && mode === 'tempo';

function cancelRound() {
  clearTimeout(repeatTimer);
  repeatTimer = undefined;
  $('stopRound').hidden = true;
}

function showRound() {
  $('roundStatus').textContent = training()
    ? round.bpm + ' BPM · ' + (round.done ? tr('Ziel erreicht!') : round.clean + tr('/2 fehlerfrei · bis ') + goalBpm() + ' BPM')
    : '';
}

function resetTrainer() {
  if (!scalePage) return;
  attemptBpm = 0;
  demoRound = false;
  cancelRound();
  round = { bpm: startBpm(), clean: 0, done: false };
  document.body.classList.toggle('adaptive', training());
  if (training()) speedSelect.value = '1';
  api.playbackSpeed = clock.speed = Number(speedSelect.value);
  showRound();
}

function finishRound() {
  const bpm = attemptBpm;
  attemptBpm = 0;
  if (!scalePage || !tempo || !listener || measuring || repeatTimer !== undefined) return;
  const expected = played.filter(t => t.notes.length).length;
  if (!expected) return;
  if (bpm && !bus && perfectScale(expected,tempo.stats)) showBest(bpm);
  if (!training() || demoRound) return;
  round = nextScaleRound(round.bpm, round.clean, expected, tempo.stats, goalBpm(), bpmInput('scaleStep').valueAsNumber);
  showRound();
  if (round.done) return;
  $('stopRound').hidden = false;
  repeatTimer = window.setTimeout(() => {
    cancelRound();
    if (!training() || playing || measuring || !listener) return;
    $('play').click();
  }, 1800);
}

function showExerciseEnd(){
  if(measuring || !score || !targets.length) return;
  $('advance').title=scalePage?tr('Nächster Grundton'):tr('Meine Songs');
  $('exerciseEnd').hidden=false;
}

$('repeatExercise').onclick=()=>{
  $('restart').click();
  if(mode!=='wait') $('play').click();
};
$('advance').onclick=()=>{
  $('restart').click();
  if(!scalePage) return $('openLibrary').click();
  const root=$('rootNote') as HTMLSelectElement;
  root.selectedIndex=(root.selectedIndex+1)%root.options.length;
  root.dispatchEvent(new Event('change',{bubbles:true}));
};
$('stopRound').onclick = ()=>{cancelRound();showExerciseEnd();};
adaptive.onchange = () => {
  stopPlayback();
  resetTrainer();
};

api.playerStateChanged.on((event) => {
  if (editor.map) return;
  setPlaying(event.state === alphaTab.synth.PlayerState.Playing);
  clock.reset();
  if (playing && !listener) setMessage(tr('Für die Bewertung bitte Mikrofon oder Testsignal starten.'));
  if (!playing) stopAuto();
});

api.playerFinished.on(() => {
  if (editor.map) return;
  finishedAt = performance.now();
  if (tempo) for (const event of tempo.end(clock.speed)) handleTempo(event);
  finishRound();
  if(mode!=='wait' && repeatTimer===undefined) showExerciseEnd();
});

api.playerPositionChanged.on((event) => {
  if (editor.map) return;
  const song = event.currentTime / 1000;
  // Animation frames can be suspended while the audio clock continues.
  if(scalePage && mode!=='wait' && (document.hidden || event.isSeek)) showUpcoming(song);
  if (event.isSeek) {
    // At the end the player rewinds by itself; that must not wipe the results.
    if (song < 0.05 && (performance.now() - finishedAt < 1500 || tempo?.results.every((result, index) => result !== null || played[index].notes.length === 0))) {
      clock.reset();
      return;
    }
    clock.reset();
    if (mode === 'rank' && (song > 0.001 || marks.size)) ranking.abort();
    if (song > 0.001) attemptBpm = 0;
    tempo?.seek(song);
    for (const index of [...marks.keys()]) if (played[index].time! >= song - 1e-6) marks.delete(index);
    demoNext = autoNext = played.findIndex((target) => target.time! >= song);
    drawMarks();
    renderStatus();
    return;
  }
  const now = listener?.audioContext?.currentTime;
  if (playing && now !== undefined) updateSongClock(song, now);
});

function applyMute(): void {
  if (score) api.changeTrackMute([score.tracks[trackIndex]], $<HTMLInputElement>('muteOwn').checked);
}

function setMode(next: Mode): void {
  $('exerciseEnd').hidden=true;
  cancelCount?.();
  if (mode === 'rank' || next === 'rank') {
    ranking.abort();
    stopPlayback();
    tempo?.reset();
    marks.clear();
    waiting = [];
    clock.reset();
  }
  if (editor.map && (next === 'wait' || mode === 'wait')) stopPlayback();
  if (next === "rank") editor.cancelAnalysis();
  if (training() || (scalePage && next === 'tempo')) stopPlayback();
  mode = next;
  resetTrainer();
  $<HTMLSelectElement>('mode').value = next;
  $<HTMLButtonElement>('listen').disabled = next === 'wait';
  selectRanking();
  document.body.dataset.mode = next;
  stopAuto();
  if (next === 'wait' && playing) pausePlayback();
  setVerdict('', '');
  $('auto').textContent = next !== 'wait' ? tr('Automatisch mitspielen (mit Fehlern)') : tr('Automatisch durchspielen');
  renderStatus();
  placeCursor(false);
  drawMarks();
}

// ---------------------------------------------------------------- audio input

async function start(useSynth: boolean): Promise<void> {
  if (listener || useSynth) stop();
  setMessage('');
  try {
    const options: ListenerOptions = { fretboard };
    if (useSynth) {
      context = new AudioContext({ latencyHint: 'interactive' });
      bus = context.createGain();
      bus.connect(context.destination);
      options.source = bus;
    }
    const created = new GuitarListener(options);
    created.on('frame', onFrame);
    created.on('error', (error) => setMessage(error.message));
    if(useSynth) await created.start();
    else if(!await openMic(created,$<HTMLButtonElement>('mic'))) return;
    created.setFretboard(fretboard);
    $('mic').setAttribute('aria-pressed',String(!useSynth));
    listener = created;
    resetRanking();
    clock.reset();
    $('mic').textContent = useSynth ? tr('Mikrofon starten') : tr('Mikrofon stoppen');
    $('synth').textContent = useSynth ? tr('Testsignal beenden') : tr('Testsignal statt Mikrofon');
    $('testPanel').hidden = !useSynth;
  } catch (error) {
    if (useSynth) stop();
    const failure = error as Error;
    setMessage(failure.name === 'NotAllowedError' ? tr('Kein Zugriff auf das Mikrofon – bitte im Browser erlauben.') : `${tr("Start fehlgeschlagen: ")}${failure.message}`);
  }
}

function onFrame(frame: Frame): void {
  if(tuningFrame(frame)){resetStrum();return;}
  if(strumNext(frame,$('advance'),!$('exerciseEnd').hidden && !bus && !playing && !measuring))return;
  latest = frame;
  if (measuring) {
    const song = frame.onset ? clickClock.songAt(frame.time) : null;
    if (song !== null) {
      taps.add(song);
      renderClicks(song);
    }
    return;
  }
  if (mode === 'wait') {
    if (practice) for (const event of practice.process(frame)) handleWait(event);
    return;
  }
  if (scripted) return;
  if (!tempo || !playing || (editor.map && (editor.audio.seeking || editor.audio.readyState < 3))) {
    waiting = [];
    return;
  }
  // Until the player has reported its first position the mapping is unknown. The frames of
  // that moment are kept and judged afterwards, or a first note on beat one would be lost.
  waiting.push(frame);
  if (!clock.ready) {
    if (waiting.length > 60) waiting.shift();
    return;
  }
  for (const pending of waiting) {
    // A frame is stamped when it reaches the browser; the string was struck `latency` earlier.
    const song = clock.songAt(pending.time - latency())!;
    for (const event of tempo.process(pending, song, clock.speed)) handleTempo(event);
  }
  waiting = [];
}

function stop(): void {
  resetStrum();
  cancelCount?.();
  cancelMicStart();
  $('mic').setAttribute('aria-pressed','false');
  attemptBpm = 0;
  if (training()) { stopPlayback(); resetTrainer(); }
  if (mode === 'rank') {
    ranking.abort();
    stopPlayback();
  }
  stopAuto();
  if (measuring) cancelMeasuring();
  listener?.stop();
  listener = null;
  void context?.close();
  context = null;
  bus = null;
  resetRanking();
  latest = null;
  clearVoices();
  clock.reset();
  $('mic').textContent = tr('Mikrofon starten');
  $('synth').textContent = tr('Testsignal statt Mikrofon');
  $('testPanel').hidden = true;
}

// ---------------------------------------------------------------- latency measurement

/** The click track gets its own alphaTab, created the first time it is needed. */
function clickPlayer(): Promise<alphaTab.AlphaTabApi> {
  if (clicks) return Promise.resolve(clicks);
  return new Promise((resolve) => {
    const created = new alphaTab.AlphaTabApi($('clickScore'), {
      core: { fontDirectory: `${ASSETS}/font/`, enableLazyLoading: false },
      player: {
        playerMode: alphaTab.PlayerMode.EnabledSynthesizer,
        soundFont: `${ASSETS}/soundfont/default.sf3`,
        enableCursor: false,
        enableUserInteraction: false,
        scrollMode: alphaTab.ScrollMode.Off,
      },
    });
    created.metronomeVolume = 1;
    created.countInVolume = 0;
    created.playerPositionChanged.on((event) => {
      const now = listener?.audioContext?.currentTime;
      if (!measuring || event.isSeek || now === undefined) return;
      clickClock.update(event.currentTime / 1000, now);
      renderClicks(event.currentTime / 1000);
    });
    created.playerFinished.on(() => finishMeasuring());
    created.playerReady.on(() => {
      clicks = created;
      resolve(created);
    });
    created.tex(CALIBRATION_TEX);
  });
}

async function startMeasuring(): Promise<void> {
  cancelCount?.();
  cancelRound();
  if (measuring) return;
  if (!listener) {
    setMessage(tr('Zum Messen bitte zuerst Mikrofon oder Testsignal starten.'));
    return;
  }
  setMessage('');
  stopAuto();
  if (playing) pausePlayback();
  $('calibration').hidden = false;
  $('calibrationText').textContent = tr('Die Klickspur wird vorbereitet …');
  $('calibrationClicks').replaceChildren(
    ...Array.from({ length: CALIBRATION_BEATS }, (_, index) => {
      const dot = document.createElement('i');
      dot.className = index < CALIBRATION_LEAD_IN ? 'click lead' : 'click';
      return dot;
    }),
  );
  const player = await clickPlayer();
  taps.clear();
  clickClock.reset();
  measuring = true;
  $('calibrationText').textContent = `${tr("Du hörst ")}${CALIBRATION_BEATS}${tr(" Klicks. Die ersten ")}${CALIBRATION_LEAD_IN}${tr(" nur anhören, dann bei jedem Klick eine Saite anschlagen.")}`;
  player.stop();
  player.play();
}

/** Lights up the clicks that have passed and marks those that got an attack. */
function renderClicks(song: number): void {
  const dots = $('calibrationClicks').children;
  const current = Math.floor(song / CALIBRATION_BEAT);
  const tapped = new Set(taps.clicks);
  for (let index = 0; index < dots.length; index++) {
    dots[index].classList.toggle('passed', index <= current);
    dots[index].classList.toggle('tapped', tapped.has(index));
  }
}

function finishMeasuring(): void {
  if (!measuring) return;
  measuring = false;
  const result = evaluateTaps(taps.offsets);
  const spread = `${tr("Streuung ±")}${Math.round(result.spread * 1000)} ms`;
  if (result.ok) {
    const value = String(Math.round(result.latency * 1000));
    $<HTMLInputElement>('latency').value = value;
    localStorage.setItem('guitar-detect.latency', value);
    $('calibrationText').textContent = `${tr("Gemessen und übernommen: ")}${value} ms (${result.count}${tr(" Anschläge, ")}${spread}).`;
  } else if (result.reason === 'tooFew') {
    $('calibrationText').textContent = `${tr("Nur ")}${result.count}${tr(" Anschläge erkannt, das reicht nicht. Bitte noch einmal messen und lauter anschlagen.")}`;
  } else {
    $('calibrationText').textContent = `${tr("Die Anschläge lagen zu weit auseinander (")}${spread}${tr("). Bitte noch einmal messen und gleichmäßig auf den Klick spielen.")}`;
  }
}

function cancelMeasuring(): void {
  measuring = false;
  clicks?.stop();
  $('calibration').hidden = true;
}

/**
 * For trying the measurement without a guitar: the test signal strikes a string on every click,
 * held back by `simulatedDelay` the way a slow input would deliver it.
 */
function tapAlong(): void {
  let next = 0;
  const timer = window.setInterval(() => {
    if (!measuring || !context) return window.clearInterval(timer);
    const song = clickClock.songAt(context.currentTime);
    if (song === null) return;
    while (next < CALIBRATION_BEATS && next * CALIBRATION_BEAT <= song + 0.4) {
      const when = clickClock.contextTimeAt(next * CALIBRATION_BEAT)! + simulatedDelay + ((next * 7) % 5) * 0.004 - 0.008;
      if (when > context.currentTime + 0.03) strum([40], when);
      next++;
    }
  }, 40);
}

// ---------------------------------------------------------------- test signal

function strum(notes: readonly number[], when?: number) {
  if (context && bus) strumSignal(context, bus, notes, when);
}

function playCurrent(wrong: boolean): void {
  const target = practice?.current;
  if (target) strum(wrong ? spoiled(target.notes) : target.notes);
}

function stopAuto(): void {
  if (autoTimer !== null) window.clearInterval(autoTimer);
  autoTimer = null;
  scripted = false;
  checkSignal.disabled = false;
  $('auto').textContent = mode !== 'wait' ? tr('Automatisch mitspielen (mit Fehlern)') : tr('Automatisch durchspielen');
}

/**
 * Plays along with the running piece and makes mistakes on purpose, so that the judging can be
 * watched without a guitar: of every eight notes one is wrong, one is left out and one is late.
 */
function updateSongClock(song:number,now:number) {
  const first = !clock.ready;
  clock.update(song,now);
  if (first && autoTimer !== null && mode !== 'wait') autoTempoStep();
}

function demoKind(index:number){return index % 8 === 3 ? 'wrong' : index % 8 === 5 ? 'missed' : index % 8 === 6 ? 'late' : 'onTime';}

function autoTempoStep(): void {
  if (!context || !playing) return;
  const song = clock.songAt(context.currentTime);
  if (song === null) return;
  if (scripted && tempo) {
    while (demoNext >= 0 && demoNext < played.length) {
      const i = demoNext;
      const target = played[i];
      const kind = demoKind(i);
      const time = target.time! + (kind === 'late' ? .16 * clock.speed : 0);
      if (time > song) break;
      demoNext++;
      if (!target.notes.length) continue;
      const heard = kind === 'missed' ? [] : kind === 'wrong' ? spoiled(target.notes) : target.notes;
      for (const event of tempo.demoAttack(i,heard,time,clock.speed)) handleTempo(event);
    }
  }
  while (autoNext >= 0 && autoNext < played.length && played[autoNext].time! <= song + 0.4 * clock.speed) {
    const index = autoNext++;
    const target = played[index];
    if (target.notes.length === 0) continue;
    const when = clock.contextTimeAt(target.time!)! + simulatedDelay;
    const kind = demoKind(index);
    // The first clock report arrives just after the downbeat.
    if (when < context.currentTime - 0.10) {
      autoPlan[index] = scripted ? kind : 'missed';
      continue;
    }
    autoPlan[index] = kind;
    if (kind === 'missed') continue;
    strum(kind === 'wrong' ? spoiled(target.notes) : target.notes, Math.max(context.currentTime + 0.005, when + (kind === 'late' ? 0.16 : 0)));
  }
}

function toggleAuto(): void {
  if (autoTimer !== null) {
    stopAuto();
    if (mode !== 'wait') pausePlayback();
    return;
  }
  cancelCount?.();
  if (mode === 'rank' && editor.map && $('syncWarning').textContent) {
    setMessage(tr('Bitte im Tempo-Modus das Taktraster anpassen.'));
    return;
  }
  cancelRound();
  if (mode !== 'wait') {
    autoPlan.length = 0;
    demoNext = autoNext = 0;
    demoRound = scalePage;
    if (playing || !atStart()) stopPlayback();
    tempo?.reset();
    marks.clear();
    drawMarks();
    if (mode === 'rank') {
      resetRanking();
      ranking.begin();
      renderRanking();
    }
    scripted = !checkSignal.checked;
    checkSignal.disabled = true;
    togglePlayback();
    autoTimer = window.setInterval(autoTempoStep, 40);
  } else {
    playCurrent(false);
    autoTimer = window.setInterval(() => (practice?.finished ? stopAuto() : playCurrent(false)), 700);
  }
  $('auto').textContent = tr('Anhalten');
}

// ---------------------------------------------------------------- wiring

$('file').addEventListener('change', async (event) => {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  try { await openScore(file); }
  catch(error) { setMessage(file.name+tr(' konnte nicht geöffnet werden. ')+(error instanceof Error?error.message:'')); }
});
$('example').addEventListener('click', loadExample);
$('track').addEventListener('change', (event) => {
  selectTrack(Number((event.target as HTMLSelectElement).value), true);
  if (library?.active && !restore && (!backing || editor.map)) rememberSong();
});
$('mode').addEventListener('change', (event) => setMode((event.target as HTMLSelectElement).value as Mode));
$('mic').addEventListener('click', () => (listener && !bus ? stop() : void start(false)));
$('synth').addEventListener('click', () => (bus ? stop() : void start(true)));
$('restart').addEventListener('click', () => {
  $('exerciseEnd').hidden=true;
  cancelRound();
  stopAuto();
  ranking.abort();
  if (mode !== 'wait') {
    stopPlayback();
    tempo?.reset();
    marks.clear();
    drawMarks();
  } else {
    practice?.reset();
  }
  setVerdict('', '');
  renderStatus();
  placeCursor(true);
});
$('play').addEventListener('click', () => {
  if(cancelCount) return cancelCount();
  cancelRound();
  if (training() && !playing && atStart()) {
    if (round.done) resetTrainer();
    api.playbackSpeed = clock.speed = round.bpm / startBpm();
    clock.reset();
    waiting = [];
  }
  setMessage('');
  if (mode === 'rank' && !playing) {
    if (editor.map && $('syncWarning').textContent) {
      setMessage(tr('Bitte im Tempo-Modus das Taktraster anpassen.'));
      return;
    }
    if (!listener || measuring || !played.some(t => t.notes.length)) {
      setMessage(tr('Bitte spielbare Spur und Eingang wählen und die Messung abschließen.'));
      return;
    }
    if (atStart()) {
      resetRanking();
      ranking.begin();
      renderRanking();
    }
  }
  if (!playing && atStart()) {
    demoRound = false;
    attemptBpm = scalePage && listener && !bus && !measuring
      ? Math.round(startBpm() * clock.speed * 100) / 100 : 0;
    tempo?.reset();
    marks.clear();
    drawMarks();
  }
  togglePlayback();
});
$('speed').addEventListener('change', (event) => {
  cancelCount?.();
  attemptBpm = 0;
  clock.speed = Number((event.target as HTMLSelectElement).value);
  if (mode === 'rank') {
    ranking.abort();
    stopAuto();
    stopPlayback();
    resetRanking();
  }
  editor.audio.playbackRate = clock.speed;
  api.playbackSpeed = clock.speed;
  clock.reset();
});
$('metronome').addEventListener('change', (event) => (api.metronomeVolume = (event.target as HTMLInputElement).checked ? 1 : 0));
$('countIn').addEventListener('change', (event) => (api.countInVolume = (event.target as HTMLInputElement).checked ? 1 : 0));
$('muteOwn').addEventListener('change', applyMute);
$('measure').addEventListener('click', () => void startMeasuring());
$('calibrationClose').addEventListener('click', cancelMeasuring);
$('latency').addEventListener('change', (event) => localStorage.setItem('guitar-detect.latency', (event.target as HTMLInputElement).value));
$('right').addEventListener('click', () => playCurrent(false));
$('wrong').addEventListener('click', () => playCurrent(true));
$('auto').addEventListener('click', toggleAuto);

try { $<HTMLInputElement>('latency').value = localStorage.getItem('guitar-detect.latency') ?? '0'; }
catch { $<HTMLInputElement>('latency').value='0'; }
api.countInVolume = 1;
setMode(scalePage ? 'tempo' : 'wait');
function pauseForMenu() {
  cancelCount?.();
  cancelRound();
  stopAuto();
  if (playing) pausePlayback();
}

mountMenus(pauseForMenu);
if (scalePage) {
  mountScales(selection => {
    startFromGrid = selection.fromGrid;
    resetTrainer();
    setMessage('');
    stopAuto();
    if (playing) stopPlayback();
    exercise = selection.exercise;
    showBest();
    scoreId = 'scale-' + exercise + '-' + startBpm();
    api.tex(selection.tex);
  }, pauseForMenu);
} else {
  for(const id of ['file','newGP']) $<HTMLInputElement>(id).accept=scoreExtensions;
  library = new SongLibrary(openScore,pauseForMenu);
  mountDrop(async (file,audio)=>{
    if(file) {
      pauseForMenu();
      await openScore(file,undefined,audio);
    } else if(audio) {
      await selectAudio(audio);
    }
  });
  loadExample();

}
renderLive();
autoMic(()=>void start(false),stop);

// For poking around in the console.
Object.assign(window, {
  guitarPlayer: {
    api,
    clock,
    marks,
    autoPlan,
    get practice() {
      return practice;
    },
    get tempo() {
      return tempo;
    },
    get played() {
      return played;
    },
    get listener() {
      return listener;
    },
    get frame() {
      return latest;
    },
    get playing() {
      return playing;
    },
    playCurrent,
    tapAlong,
    get simulatedDelay() {
      return simulatedDelay;
    },
    set simulatedDelay(seconds: number) {
      simulatedDelay = seconds;
    },
    get measuring() {
      return measuring;
    },
  },
});
