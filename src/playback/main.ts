import {notationAsset} from '../notation/assets.ts';
import * as overlay from '../notation/score-overlay.ts';
import {sections,nextRate,currentIndex,upcomingIndex,type Section} from './sections.ts';
import {Take,takeState} from './take.ts';
import {starterKey,starterLink,partNames} from '../library/starter-songs.ts';
import {starterScore} from '../library/starter-score.ts';
import {activeStarter,barHistory,coachedBar,songCapo,capoLocked} from './practice-state.ts';
import {directPlay,songBook,songLoop,songReport,overviewOpen,overviewError,songRoute,inLead} from './practice-state.ts';
import {analyzing,repeatStatus} from '../sync/repeat-panel.ts';
import {SongBook,type SongLoop} from './song-book.ts';
import {begin,type Boundary,type Span,type Plan} from './song-parts.ts';
import {reviewSpan} from '../progress/song-review.ts';
import {finishSelection} from '../progress/setlist.ts';
import {read as loadProgress,save as saveProgress} from '../progress/profile.ts';
import {chordLabels,compactNotation,followStaff} from "./practice-notation.ts";
import {derived,get,writable} from 'svelte/store';
import {videoFormOpen,countProgress,playLabel,playDisabled,playbackReady,exerciseDone,loopPending,roundLabel,bestTempo,
  autoLabel,testSignal,scoreDetails,scoreName,tuningLabel,trackChoices,selectedTrack} from './practice-state.ts';
import {listenLabel,listenDisabled,recordingInfo,recordingDuration,cursorLead} from '../sync/recording-controls.ts';
import {tr} from '../i18n/i18n.ts';
import {strumNext,resetStrum} from '../audio/strum-next.ts';
import {stringLabel,stringName} from '../shared/string-label.ts';
import {tuningFrame,tuningOffer} from '../audio/tuner.ts';
import {markPattern} from '../scales/pattern.ts';
import {estimatedScores,showChordLengths,shiftedAttack} from '../notation/text-score.ts';
import {clickLevel,countIn,countLabel,midiCountPattern,recordingCountPattern} from '../audio/count-in.ts';
import {autoMic,micState,openMic,cancelMicStart,watchMic} from '../audio/microphone.ts';
import {cursorAt,cursorPoints,nearestOccurrence,type CursorPoint} from '../sync/recording-cursor.ts';
import {importSong,scoreExtensions} from '../notation/import-score.ts';
import {mountDrop} from '../library/file-drop.ts';
import {initRecords,records} from '../progress/shared.ts';
import { showGrip } from '../shared/grip.ts';
import {nextName,streak,boosted,performanceResult,loopRange,playerView,videoLoading,type PlayerView} from './practice-state.ts';
import {songDetails,updateSong,songStats} from '../library/song-stats.ts';
import {prefs,recognition,track as logActivity,focusPlay,pauseGame,stopTracking,ui} from '../progress/profile.ts';
import { SongLibrary } from '../library/song-library.ts';
import { listSongs, readSong, type Song, type Backing } from '../library/song-store.ts';
import {findSong,sources} from '../library/song-sources.ts';
import { strumSignal, spoiled, clearVoices } from '../audio/test-signal.ts';
import { $ } from '../shared/dom.ts';
import {calibrationDots,calibrationText,heardNote,leaderboard,level,pauseMenu,progress,
  upcoming,verdict} from './practice-state.ts';
import { mountScales, recordScaleStart, startBpm, goalBpm, stepBpm, nextRoot } from '../scales/scale-panel.ts';
import { nextScaleRound, perfectScale, scaleBest } from '../scales/scales.ts';
import { Youtube, videoId } from '../sync/youtube.ts';
import {videoOverviewMap} from '../sync/video-reference.ts';
import {identity,syncKey} from '../studio/transfer.ts';
import { fileId } from '../library/file-id.ts';
import { ScoreMarkers } from '../sync/score-markers.ts';
import { Editor } from '../sync/editor.ts';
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
} from 'fretted';
import { CALIBRATION_BEAT, CALIBRATION_BEATS, CALIBRATION_LEAD_IN, CALIBRATION_TEX, TapCollector, evaluateTaps } from '../audio/calibration.ts';
import { SongClock } from './clock.ts';
import { EXAMPLE_TEX } from '../notation/example.ts';
import { timelineBars, recordingTimeline, alignmentEvents, annotateChords, fretboardFor, listTracks, playbackTargetsFor, targetsFor, type ScoreTarget } from '../notation/score.ts';

type Beat = alphaTab.model.Beat;
type Mode = 'wait' | 'tempo' | 'rank';

await initRecords();

const scalePage = new URLSearchParams(location.search).has('scales');
const narrowTab=matchMedia('(max-width:350px)');
const sheet=$('wrap').parentElement!;
// Firefox can stall even after the synth worklet has loaded, when capture
// opens in a second context. Use alphaTab's alternate output for the synth
// and calibration clicks. Capture stays on its low-latency audio worklet.
const synthOutput = /\bFirefox\//.test(navigator.userAgent) &&
  typeof globalThis.AudioContext?.prototype.createScriptProcessor==='function'
  ? alphaTab.PlayerOutputMode.WebAudioScriptProcessor
  : alphaTab.PlayerOutputMode.WebAudioAudioWorklets;
const api = new alphaTab.AlphaTabApi($('score'), {
  core: { fontDirectory: notationAsset('font/'), enableLazyLoading: false },
  display: { staveProfile: alphaTab.StaveProfile.Tab, ...chordLabels(alphaTab) },
  notation: {
    rhythmMode: alphaTab.TabRhythmMode.ShowWithBars,
    elements:new Map([[alphaTab.NotationElement.ScoreTitle,false],[alphaTab.NotationElement.ScoreArtist,false]])
  },
  ...(scalePage?compactNotation(alphaTab,narrowTab.matches):matchMedia('(max-width:640px)').matches?compactNotation(alphaTab):{}),
  player: {
    playerMode: alphaTab.PlayerMode.EnabledSynthesizer,
    outputMode: synthOutput,
    soundFont: notationAsset('soundfont/default.sf3'),
    enableCursor: true,
    enableUserInteraction: true,
    scrollMode: scalePage?alphaTab.ScrollMode.Off:alphaTab.ScrollMode.Continuous,
    scrollOffsetY: -250,
  },
});

if(scalePage)narrowTab.addEventListener('change',()=>{
  api.settings.display.scale=compactNotation(alphaTab,narrowTab.matches).display.scale;
  api.updateSettings();
  if(api.score)api.render();
});

let score: alphaTab.model.Score | null = null;
let trackIndex = 0;
let fretboard = new Fretboard();
let appliedTranspose = 0;
let capoOverride:number|undefined;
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
const marks = new Map<number, overlay.TimingMark>();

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
const take=new Take();
window.addEventListener('pagehide',()=>take.clear());
let bars:Section[]=[],historyId='';
let activeBar:Section|undefined,passes=0,dirty=false;
let book:SongBook|undefined,session:SongLoop|undefined;
let inOverview=false;
overviewOpen.subscribe(value=>inOverview=value);
const route=songRoute(new URLSearchParams(location.search));
let pendingReview=route.review;
let playOnOpen=route.direct;
const outcomes=new Set<number>();
let loop:{a?:number;b?:number}={};
let loopChanged=false;
loopRange.subscribe(range=>{
  loop=range;loopChanged=true;
  session=undefined;songLoop.set(undefined);inLead.set(false);book?.clear();
  activeBar=undefined;passes=0;dirty=false;
  outcomes.clear();coachedBar.set(undefined);take.stop();
});
function setupBars(duration:number,arrangement:string,mediaDuration?:number){
  activeBar=undefined;coachedBar.set(undefined);
  const last=played.at(-1);
  historyId=scoreId&&!scalePage?'bars.'+arrangement+'.'+trackIndex:'';
  const stats=historyId?loadProgress<number[][]>(historyId,[]):[];
  const length=mediaDuration??Math.max(duration,(last?.time??0)+(last?.duration??0));
  bars=scalePage?[]:sections(played,length);
  bars.forEach((bar,i)=>{
    const row=stats[i];
    if(row&&row[0]===bar.number)[,bar.hits,bar.errors,bar.best]=row;
  });
  barHistory.set(bars);
  if(!bars.length||!score||!historyId){
    book=undefined;songBook.set(undefined);
    if(inOverview)overviewError.set(ui('No playable sections on this track.','Diese Spur enthält keine spielbaren Abschnitte.'));
    return;
  }
  overviewError.set('');
  const master=score.masterBars;
  const info=bars.map((bar,i)=>{
    const previous=bars[i-1]?.number??0;
    const repeat=bar.number<=previous;
    // A heading on an empty measure belongs to the next playable phrase.
    const marker=master.slice(repeat?bar.number-1:previous,bar.number).reverse()
      .find(b=>b.section?.text||b.section?.marker)?.section;
    const label=marker?.text?.trim()||marker?.marker?.trim();
    const sounds=bar.indices.map(index=>played[index].chord??played[index].notes.join('.'));
    return {label,repeat,pattern:sounds.filter((v,j)=>v!==sounds[j-1]).join('/')};
  });
  const prior=session;
  book=new SongBook({id:arrangement,scoreId,track:trackIndex,info,bars,tempo:score.tempo,
    duration:length,prefix:ui('Part','Teil')});
  songBook.set(book);
  if(prior){
    if(prior.end<=bars.length)installLoop(prior);
    else loopRange.set({});
  }
  if(pendingReview)queueMicrotask(openReview);
}
function updateBar(bar:Section,changes:Partial<Pick<Section,'hits'|'errors'|'best'>>){
  // Svelte compares each row by identity. Publish a new row for every new result.
  const updated={...bar,...changes};
  bars=bars.map(item=>item===bar?updated:item);
  if(activeBar===bar)activeBar=updated;
  barHistory.set(bars);
  if(historyId)saveProgress(historyId,bars.map(b=>[b.number,b.hits,b.errors,b.best]));
}
function recordBar(index:number,success:boolean){
  if(!realInput())return;
  const bar=bars[book?.position(index)??-1];
  if(!bar)return;
  if(bar===activeBar){outcomes.add(index);if(!success)dirty=true;}
  updateBar(bar,success?{hits:bar.hits+1}:{errors:bar.errors+1});
}
function coachRate(rate:number){
  speedSelect.value=String(rate);
  changeSpeed(rate);
  if(activeBar)coachedBar.set({number:activeBar.number,passes,rate});
}
function rates(){return Array.from(speedSelect.options,o=>Number(o.value));}
function realInput(){return !!listener&&!bus&&!demoRound&&!scalePage&&!measuring&&!inOverview;}
function trainBar(bar:Section){
  if(!bars.includes(bar)||mode!=='tempo')return;
  const a=Math.max(0,bar.start-.18*clock.speed),b=bar.end;
  if(b<=a)return;
  loopRange.set({a,b});activeBar=bar;
  coachRate(nextRate(0,0,rates()));jumpTo(a);
  setMessage(ui('Two clean passes to speed up.','Zwei fehlerfreie Durchgänge für mehr Tempo.'));
}
function finishPass(){
  take.stop();
  if(!activeBar)return;
  if(!dirty&&activeBar.indices.every(i=>outcomes.has(i))){
    passes++;
    const best=Math.round(clock.speed*100);
    if(best>activeBar.best)updateBar(activeBar,{best});
  }else passes=0;
  const speed=nextRate(clock.speed,passes,rates());
  if(speed!==clock.speed){passes=0;coachRate(speed);}
  passes=Math.min(2,passes);
  coachedBar.set({number:activeBar.number,passes,rate:speed});
  dirty=false;outcomes.clear();
}
function songHref(){
  const starter=get(activeStarter);
  if(starter)return starterLink(starter.song,starter.part);
  if(library?.entry)return 'practice.html?song='+encodeURIComponent(library.entry.key);
}

function showOverview(){
  pauseForMenu();
  // Going back during a slow load must cancel the pending start as well.
  if(editor.video && !editor.video.readyState && library?.entry?.backing?.kind==='youtube'){
    editor.close();
    restore={song:library.entry};
  }
  loopRange.set({});
  overviewOpen.set(true);
  playerView.set('play');
  if(deferredVideo())buildTempo();
  window.scrollTo(0,0);
}

function changeView(next:PlayerView){
  if(next==='edit')pauseForMenu();
  if(next==='practice'){
    if(mode!=='tempo')setMode('tempo');
  }else if(get(playerView)!==next){
    // End the live loop first so the saved training plan keeps its own rate.
    loopRange.set({});
    if(next==='play'&&clock.speed!==1)coachRate(1);
    renderStatus();
  }
  playerView.set(next);
}

function editParts(layout?:Boundary[]){
  book?.edit(layout);
  songBook.set(book);
}

function deferredVideo(){
  const song=restore?.song;
  return inOverview && !restore?.audio && song?.backing?.kind==='youtube'?song:undefined;
}

// Keep the iframe out of the hidden player. Resolve section positions and
// coaching speeds only after YouTube has supplied the real playback clock.
function loadOverviewVideo(view:PlayerView,start:()=>void){
  const song=deferredVideo();
  if(song?.backing?.kind!=='youtube')return false;
  restore=undefined;
  playerView.set(view);
  overviewOpen.set(false);
  window.scrollTo(0,0);
  openVideo(song.backing.id,start);
  return true;
}

function openPlayer(){
  if(get(videoLoading))return;
  if(loadOverviewVideo('play',openPlayer))return;
  playerView.set('play');
  overviewOpen.set(false);
  loopRange.set({});
  restart();
  if(mode==='tempo')coachRate(1);
  window.scrollTo(0,0);
  if(mode==='tempo'&&!get(playDisabled)&&!get(tuningOffer))play();
}

function installLoop(value:SongLoop,seek=true){
  const first=bars[value.start];
  const start=value.lead?first.leadTime??first.start:first.start;
  const a=Math.max(0,start-.04*value.rate),b=bars[value.end-1].end;
  loopRange.set({a,b});
  session=value;
  songLoop.set(value);
  renderStatus();
  coachRate(value.rate);
  if(seek)jumpTo(a);
}

function launch(span:Span,kind:'play'|SongLoop['kind'],lead:boolean,autoplay=true,resume?:Plan){
  if(get(videoLoading)||!book||!bars[span.start]||!bars[span.end-1])return;
  pauseForMenu();
  overviewOpen.set(false);
  playerView.set(kind==='play'?'play':'practice');
  loopRange.set({});
  if(mode!=='tempo')setMode('tempo');
  restart();
  if(kind==='play'){
    coachRate(1);
    jumpTo(Math.max(0,bars[span.start].start-.04));
  }else{
    const plan=resume??begin(span,rates(),kind==='loop'?1:0);
    if(kind==='coach'){
      book.saved.progress={...book.saved.progress,plan,complete:false};
      book.save();
    }
    installLoop({...plan,lead,kind});
  }
  window.scrollTo(0,0);
  if(autoplay&&!get(playDisabled)&&!get(tuningOffer))play();
}

function startPart(span:Span,repeat:boolean,lead:boolean){
  if(loadOverviewVideo(repeat?'practice':'play',()=>startPart(span,repeat,lead)))return;
  launch(span,repeat?'loop':'play',lead);
}

function openCoach(lead:boolean,span?:Span){
  if(!book)return;
  if(loadOverviewVideo('practice',()=>openCoach(lead,span)))return;
  const plan=book.recommend(bars,rates(),span);
  launch(plan,'coach',lead,true,plan);
}

function reviewPassage(span:Span,autoplay=true){
  launch(span,'review',loadProgress('coachLead',true),autoplay);
}

function openReview(){
  if(!pendingReview||!book||inOverview||restore||library?.entry?.backing&&!editor.map)return;
  const span=reviewSpan(pendingReview,trackIndex,bars.map(b=>b.number));
  pendingReview=null;
  if(span)reviewPassage(span,false);
  else showOverview();
}

function finishAnalysis(rate:number){
  if(!book||!realInput())return;
  const result=book.finish(bars,songHref(),rate,rates(),session);
  if(result){
    songBook.set(book);
    songReport.set(result.report);
  }
  return result;
}

function wrapLoop(){
  const running=session;
  if(tempo&&listener&&loop.b!==undefined)
    for(const event of tempo.end(clock.speed,loop.b))handleTempo(event);
  const result=finishAnalysis(clock.speed);
  finishPass();
  if(running)setVerdict('','');
  if(!running||!result)return true;
  if(result.complete&&result.report.counts.onTime+result.report.counts.early+result.report.counts.late){
    const href=songHref();
    if(href)finishSelection(href);
    if(running.kind==='review')finishSelection('practice.html'+location.search);
  }
  if(!result.plan){
    pausePlayback();
    loopRange.set({});
    const title=running.kind==='coach'?ui('Song mastered','Song gemeistert'):ui('Passage mastered','Passage gemeistert');
    performanceResult.set({title,hits:result.report.total,errors:0,detail:get(scoreName)});
    setVerdict(title,'hit');
    showExerciseEnd();
    return false;
  }
  const next={...running,...result.plan};
  if(next.rate!==running.rate||next.start!==running.start||next.end!==running.end){
    installLoop(next,false);
  }else {
    session=next;
    songLoop.set(next);
  }
  return true;
}

function recordTake(){
  if(get(takeState)==='recording'||get(takeState)==='playing'){take.stop();return;}
  if(!listener?.inputStream||bus||editor.video||!editor.map||editor.local.paused||mode!=='tempo'||!playing)
    return setMessage(ui('Play a local backing with the microphone on to record.','Starte eine lokale Aufnahme mit eingeschaltetem Mikrofon.'));
  setMessage('');take.record(listener.inputStream,editor.local,latency());
}

function rememberSong() {
  if (scoreFile&&score) void library?.remember(scoreFile,scoreId,trackIndex,backing,backingFile,
    songDetails(fretboard.tuning,fretboard.uniformCapo??0,targets.filter(t=>t.notes.length).length,score.masterBars.length,score.tempo),
    capoOverride);
}

function clearSong(overview=false) {
  videoLoading.set(false);
  directPlay.set(false);
  overviewOpen.set(overview);
  overviewError.set('');
  songReport.set(undefined);
  loopRange.set({});
  if(get(activeStarter)){
    activeStarter.set(undefined);
    history.replaceState(null,'','practice.html');
  }
  reading=undefined;
  version++;
  loadingScore = restore = scoreFile = backing = backingFile = undefined;
  library?.clear();
  editor.close();
  book=undefined;
  songBook.set(undefined);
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
  if(!listTracks(parsed).some(t=>t.playable)) throw Error(tr('No playable guitar track found.'));
  setMessage('');
  if(!song)pendingReview=null;
  clearSong(song?route.overview:true);
  stopPlayback();
  scoreId = id;
  loadingScore = {file,song,audio};
  api.renderScore(parsed);
}

let visualTime=0;
let playbackBeat: Beat | null = null;
let cursorTimeline:CursorPoint[]=[];
let recordingGaps:{from:number;to:number}[]=[];
// Subscribe once instead of allocating a store subscription on every audio frame.
let leadMs=40,finishedExercise=false;
cursorLead.subscribe(value=>leadMs=value);
exerciseDone.subscribe(value=>finishedExercise=value);
let cancelCount: (()=>void) | undefined;

function beginCount(start:()=>void){
  const bars=currentTimeline()?.masterBars;
  if(!bars?.length||!score)return start();
  const pattern=editor.map
    ? recordingCountPattern(editor.map,bars,editor.audio.currentTime,clock.speed,score.tempo||120)
    : midiCountPattern(bars,api.tickPosition,clock.speed,score.tempo||120);
  if(!pattern)return start();
  // Unlock the synth during the original gesture, before the count-in delay.
  if(!editor.map)api.player?.output.activate();
  const ctx=new AudioContext({latencyHint:'interactive'});
  let silence: (()=>void) | undefined;
  let releaseVideo: (()=>void) | undefined;
  // A direct link may load before the browser permits audio playback. Leave
  // Play available for the first user gesture instead of hanging at 0 / 4.
  const activation=window.setTimeout(()=>{
    if(ctxIsActive()&&ctx.state==='suspended')cancelActivation();
  },400);
  const clear=()=>{
    clearTimeout(activation);
    silence?.();
    releaseVideo?.();
    void ctx.close();
    cancelCount=undefined;
    countProgress.set('');
    setPlaying(false);
    listenLabel.set(tr('Listen'));
  };
  const cancel=()=>{
    clear();
    stopAuto();
    if(mode==='rank' && atStart()) {ranking.abort();renderRanking();}
  };
  function cancelActivation(){
    cancel();
    if(editor.video)setMessage(tr('Press Play to enable audio and start the count-in.'));
  }
  cancelCount=cancel;
  const display=(beat:number)=>{
    const label=countLabel(beat,pattern.beats);
    countProgress.set(label);
    if(editor.map)listenLabel.set('■ '+label);
  };
  display(0);
  void ctx.resume().then(()=>{
    if(!ctxIsActive()) return;
    releaseVideo=editor.video?.holdForCountIn();
    silence=countIn(ctx,pattern,display,()=>{
      clear();
      start();
    },prefs.clickVolume);
  }).catch(()=>{
    if(!ctxIsActive()) return;
    if(editor.video)return cancelActivation();
    clear();
    start();
  });
  function ctxIsActive(){return cancelCount===cancel;}
}

export const editor = new Editor(() => {
  recordingDuration.set(editor.map?.duration ?? 0);
  if(score && showChordLengths(score,editor.map)) api.render();
  cancelCount?.();
  ranking.abort();
  stopAuto();
  setPlaying(false);
  clock.reset();
  waiting = [];
  playbackBeat = null;
  api.settings.player.enableSeekToClick=!editor.map;
  api.settings.player.enablePlaybackRangeSelection=!editor.map;
  listenLabel.set(tr('Listen'));
  playbackReady.set(!!editor.map || api.isReadyForPlayback);
  const previousTranspose=appliedTranspose;
  buildTempo();
  // A background analysis can finish after the song was added to the library.
  const saved=library?.entry;
  if(previousTranspose!==appliedTranspose && backing?.kind==='local' && saved?.backing?.id===backing.id && editor.map &&
    syncKey(identity(saved))===editor.arrangementKey)rememberSong();
  scoreMarkers.refresh();
  setVerdict('', '');
  updateRecording();
  placeCursor(false);
}, seekRecording);
editor.fingerprint=async()=>{
  const file=scoreFile,track=trackIndex;
  if(!file)return;
  const {fingerprint}=await import('../notation/score-identity.ts');
  const {importSong}=await import('../notation/import-score.ts');
  const original=await importSong(new Uint8Array(await file.arrayBuffer()),undefined,file.name);
  if(original&&original.tracks[track])return fingerprint(original,track);
};

const scoreMarkers = new ScoreMarkers(editor, () => currentTimeline()?.masterBars.map(
  bar => bar.masterBar.index
) ?? [], index => {
  const attack=score && shiftedAttack(score,index);
  const bounds=attack && api.boundsLookup?.findBeat(attack);
  if(!bounds)return api.boundsLookup?.findMasterBarByIndex(index)?.visualBounds;
  const bar=bounds.barBounds.masterBarBounds.visualBounds;
  return {x:bounds.visualBounds.x,y:bar.y,w:bar.x+bar.w-bounds.visualBounds.x,h:bar.h};
});

let editing=false;
playerView.subscribe(view=>{
  editing=view==='edit';
  api.settings.player.scrollMode=scalePage||editing?alphaTab.ScrollMode.Off:alphaTab.ScrollMode.Continuous;
  editor.refreshSync();
  scoreMarkers.refresh();
});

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
  if (get(videoLoading)||(editor.video && !editor.map)) return;
  if (editor.map ? !editor.audio.paused : playing) return pausePlayback();
  if (measuring) cancelMeasuring();
  if (editor.map&&editor.audio.ended) editor.audio.currentTime = 0;
  const start=editor.map?playRecording:()=>api.play();
  // After a blocked start, keep the next Play inside the user's click.
  if(!editing && !editor.video?.needsGesture && $<HTMLInputElement>('countIn').checked)return beginCount(start);
  start();
}

function playRecording(){
  const audio=editor.audio;
  audio.playbackRate = clock.speed;
  void audio.play().catch(error => {
    if(audio!==editor.audio || error.name==='AbortError')return;
    if(editor.video?.needsGesture){
      stopAuto();
      if(mode==='rank'){ranking.abort();renderRanking();}
      setMessage(error.message);
    }else setMessage(tr('Playback failed: ') + error.message);
  });
}

function setPlaying(active: boolean) {
  if(active)exerciseDone.set(false);
  if((!active&&get(takeState)==='recording')||(active&&get(takeState)==='playing'))take.stop();
  playing = active;
  focusPlay.set(active);
  if(!active)stopTracking();
  document.body.classList.toggle('playing', active);
  playLabel.set(active ? 'Pause' : tr('Play'));
}

function recordingState(active: boolean) {
  if(!active && cancelCount) return;
  if(active) cancelCount?.();
  setPlaying(active);
  clock.reset();
  waiting = [];

  listenLabel.set(active ? 'Pause' : tr('Listen'));
  if(active)followVideoLine();
}

function seekRecording(time: number) {
  cancelCount?.();
  if (!editor.map || mode === 'rank') return;
  const seconds = Math.max(0, Math.min(time,editor.map.duration));
  editor.audio.currentTime = seconds;
  reposition(seconds);
}

function reposition(seconds:number) {
  take.stop();
  cancelCount?.();
  clock.reset();
  waiting = [];
  tempo?.seek(seconds);
  demoNext = autoNext = played.findIndex(t=>t.time! >= seconds);
  for (const index of marks.keys()) if (played[index].time! >= seconds) marks.delete(index);
  drawMarks();
  renderStatus();
  updateRecording();
  followVideoLine();
}

function updateRecording() {
  if (!editor.map) return;
  const seconds = editor.audio.currentTime;
  editor.update(seconds,playing);
  if (playing && listener?.audioContext && !editor.audio.seeking) updateSongClock(seconds,listener.audioContext.currentTime);
  // The display lead is in wall-clock milliseconds. Keep scoring and
  // waveform positions on the original media clock, including after a seek.
  const lead=playing && !editor.audio.seeking ? leadMs*clock.speed/1000 : 0;
  movePlaybackCursor(seconds+lead,playing);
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
  if(editor.map&&!editor.video&&editor.local.ended&&resumeFinalLoop())return;
  if(editor.map && !editor.video && mode!=='wait') showExerciseEnd();
  if (editor.map && !editor.video && tempo && listener) for (const event of tempo.end(clock.speed)) handleTempo(event);
};
editor.local.onseeked = () => { clock.reset(); updateRecording(); };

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
      setMessage(tr('Could not calculate playback timing. Select another track.'));
      return;
    }
  }
  const lookup = currentTimeline();
  if (!score || !lookup?.masterBars.length || !played.length) {
    setMessage(tr('Load a playable tab first.'));
    return;
  }
  setMessage('');
  if (measuring) cancelMeasuring();
  setMode('tempo');
  stopAuto();
  stopPlayback();
  const bars=timelineBars(lookup);
  return {bars,lookup,part:score};
}

const speedSelect=$<HTMLSelectElement>('speed');
const standardRates=Array.from(speedSelect.options);
function setVideoRate(rate:number) {
  const changed=clock.speed!==rate;
  clock.speed=rate;
  clock.reset();
  speedSelect.value=String(rate);
  api.playbackSpeed=rate;
  if(changed&&mode==='rank')resetRanking();
}

editor.onVideoClosed=()=>{
  $('videoBox').hidden=true;
  $('videoFrame').replaceChildren();
  document.body.classList.remove('video');
  videoLoading.set(false);
  speedSelect.replaceChildren(...standardRates);
  setVideoRate(1);
};
function loadVideo(link:string){
  const id=videoId(link);
  if(!id)return setMessage(tr('Please include a valid YouTube video link.'));
  openVideo(id);
}

function openVideo(id:string,onReady?:()=>void) {
  const prepared=prepareRecording();
  if(!prepared){videoLoading.set(false);return;}
  editor.close();
  api.stop();
  videoLoading.set(true);
  setVideoRate(1);
  $<HTMLInputElement>('youtubeUrl').value = 'https://youtu.be/'+id;
  videoFormOpen.set(false);
  $('videoBox').hidden=false;
  recordingInfo.set(tr('Loading YouTube…'));
  const frame=document.createElement('div');
  const view=get(playerView);
  $('videoFrame').replaceChildren(frame);
  const video:Youtube=new Youtube({
    ready(duration){
      const resume=onReady && !inOverview && get(playerView)===view;
      api.stop();
      document.body.classList.add('video');
      const song=library?.entry;
      const localIds=song?.scoreId===scoreId?sources(song).flatMap(b=>b?.kind==='local'?[b.id]:[]):[];
      editor.attach(scoreId,'youtube.'+id,prepared.bars,duration,'YouTube · '+id,alignmentEvents(prepared.part,prepared.lookup),localIds);
      backing={kind:'youtube',id};
      backingFile=undefined;
      rememberSong();
      speedSelect.replaceChildren(...video.rates.map(rate=>new Option(Math.round(rate*100)+' %',String(rate))));
      videoLoading.set(false);
      if(resume)onReady();
      else startDirectSong();
    },
    state(active,ended){
      videoLoading.set(video.starting?'starting':video.buffering);
      recordingState(active);
      if(video.starting)listenLabel.set('■ '+tr('Starting…'));
      updateRecording();
      if(ended&&resumeFinalLoop())return;
      if(ended) { stopAuto(); if(mode!=='wait') showExerciseEnd(); }
      if(ended && tempo && listener) for(const event of tempo.end(clock.speed)) handleTempo(event);
    },
    seek(seconds){
      if(mode==='rank')ranking.abort();
      reposition(seconds);
    },
    rate:setVideoRate,
    error(message){
      directPlay.set(false);
      if(onReady && !video.readyState && library?.entry?.backing?.kind==='youtube'){
        // Keep the selected song and let the next click retry YouTube.
        showOverview();
        overviewError.set(message);
        return;
      }
      editor.close();
      videoFormOpen.set(true);
      if(inOverview)overviewError.set(message);
      setMessage(message);
    }
  });
  editor.video=video;
  void video.open(frame,id);
}

async function selectAudio(file:File){
  const pending=reading??loadingScore;
  if(pending){
    pending.audio=file;
    setMessage(tr('Loading notes…'));
    return;
  }
  if(!score){
    restore={audio:file};
    setMessage(tr('Loading notes…'));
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
    startDirectSong();
  }else directPlay.set(false);
}

// ---------------------------------------------------------------- score

function setMessage(text: string): void {
  $('message').textContent = text;
}

function songLoadError(message:string){
  if(inOverview&&!book)overviewError.set(message);
  else setMessage(message);
}

function loadExample(): void {
  pendingReview=null;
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
  if(!get(activeStarter))annotateChords(loaded);
  const tracks = listTracks(loaded);
  trackChoices.set(get(activeStarter)?tracks.slice(0,1):tracks);
  const pending = loadingScore;
  loadingScore = undefined;
  capoOverride=pending?.song?.capoOverride;
  if((pending||get(activeStarter))&&!scalePage){
    const direct=playOnOpen&&!!(pending?.song||get(activeStarter));
    playOnOpen=false;
    directPlay.set(direct);
    playerView.set('play');
    if(direct&&mode!=='tempo')setMode('tempo');
  }
  const reviewTrack=pendingReview?Number(pendingReview.split('-')[0]):undefined;
  const first = tracks.find(t=>t.playable&&t.index===reviewTrack) ??
    tracks.find(t => t.playable && t.index === pending?.song?.track) ?? tracks.find(t => t.playable);
  scoreDetails.set({title:loaded.title||(!loaded.artist?tr('Untitled'):''),artist:loaded.artist||''});
  scoreTitle=get(scoreName);
  if (pending?.song) library?.select(pending.song);
  if (!first) {
    directPlay.set(false);
    targets = [];
    played = [];
    practice = null;
    tempo = null;
    selectRanking();
    songLoadError(tr('This file has no track with tablature.'));
    renderStatus();
    return;
  }
  selectedTrack.set(first.index);
  if (pending) {
    scoreFile = pending.file;
    if(pending.song?.backing?.kind==='youtube'&&!pending.audio&&!inOverview)videoLoading.set(true);
    if (pending.song?.backing || pending.audio) restore = {song:pending.song,audio:pending.audio};
  }
  selectTrack(first.index, first.index !== 0);
  if (pending && !restore) rememberSong();
  if (restore) queueMicrotask(restoreRecording);
});

api.error.on((error) => songLoadError(`${tr("Could not read the file: ")}${error.message}`));
api.postRenderFinished.on(() => {
  scoreMarkers.refresh();
  // Size the paper once per layout, not on every line change. A video can
  // be attached after the score has already rendered.
  if(!scalePage && api.boundsLookup){
    const height=api.boundsLookup.staffSystems.reduce((max,row)=>Math.max(max,row.realBounds.h),0);
    sheet.style.setProperty('--staff-height',Math.ceil(height)+'px');
  }
  placeCursor(followingVideo());
  drawMarks();
});
api.midiLoaded.on(() => {
  buildTempo();
  restoreRecording();
});
function restoreRecording(){
  if(!restore || !score) return;
  const {song,audio} = restore;
  if(deferredVideo())return;
  restore=undefined;
  if (song?.backing?.kind === 'youtube' && !audio) {
    openVideo(song.backing.id);
  } else if (audio) void openAudio(audio);
}
let startFromGrid=false;
let demoRound=false;
let waitSeeked=false;
api.playerReady.on(() => {
  playbackReady.set(true);
  if(!playing&&!cancelCount)playLabel.set(tr('Play'));
  startSelectedExercise();
  startDirectSong();
});
// MIDI may be ready well before a local recording or YouTube. Never start the
// synth in its place or start twice when the saved practice version arrives.
function startDirectSong(){
  if(!get(directPlay)||get(playDisabled)||get(tuningOffer)||get(micState)==='starting')return;
  if(library?.entry?.backing&&(!backing||!editor.map))return;
  if(get(analyzing)||get(repeatStatus).mode==='busy')return;
  directPlay.set(false);
  if(!playing&&!cancelCount&&!measuring&&mode==='tempo'&&get(playerView)==='play')play();
}
// Let the editor finish applying markers and restoring optional repeats first.
function checkDirectSong(){
  if(get(directPlay))queueMicrotask(startDirectSong);
}
analyzing.subscribe(checkDirectSong);
repeatStatus.subscribe(checkDirectSong);
micState.subscribe(checkDirectSong);
tuningOffer.subscribe(checkDirectSong);
function startSelectedExercise(){
  if(startFromGrid && !get(tuningOffer) && !get(playDisabled)){
    startFromGrid=false;
    if((mode==='tempo' || (mode==='rank' && listener)) && !measuring) play();
  }
}
tuningOffer.subscribe(open=>{if(!open)startSelectedExercise();});
let pressedBeat:Beat|null=null;
api.beatMouseUp.on(beat=>{
  if(!beat || beat!==pressedBeat || !editor.map || mode!=='tempo') return;
  const point=nearestOccurrence(cursorTimeline,beat,editor.audio.currentTime);
  if(!point) return;
  if(point.seconds<0 || point.seconds>editor.map.duration){
    setMessage(tr('This note is outside the recording. Check the markers.'));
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
  if(index!==practice.index)waitSeeked=true;
  practice.seek(index);
  renderStatus();
  placeCursor(false);
});

function recordingPitch(){
  const written=score?.tracks[trackIndex]?.staves[0]?.capo??0;
  const detected=editor.map?.transpose??0;
  editor.manualTranspose=capoOverride===undefined?undefined:capoOverride-written;
  if(!scalePage)songCapo.set(scoreFile?{automatic:Math.max(0,written+detected),override:capoOverride}:undefined);
  return editor.manualTranspose??detected;
}

function configureTargets(transpose:number){
  if(!score)return;
  if(transpose || appliedTranspose)api.changeTrackTranspositionPitch(score.tracks,transpose);
  appliedTranspose=transpose;
  fretboard = fretboardFor(score.tracks[trackIndex].staves[0],transpose);
  targets = targetsFor(score, trackIndex, 0, transpose);
  listener?.setFretboard(fretboard);
  waitSeeked=false;
  practice = new WaitModePractice<Beat>(matcher, targets, {
    ...recognition,
    onUnclear:()=>setVerdict(ui('Unclear attack · try again','Anschlag unklar · erneut spielen'),'warn')
  });
  const capo = fretboard.uniformCapo;
  tuningLabel.set(`${tr("Tuning: ")}${fretboard.tuning.map((midi,i) => stringLabel(midi,i,fretboard.strings)).join(' ')}${capo ? tr(' · Capo at fret {fret}').replace('{fret}',String(capo)) : ''}`);
}

function selectTrack(index: number, render: boolean): void {
  songReport.set(undefined);
  take.clear();loopRange.set({});streak.set(0);performanceResult.set(null);
  exerciseDone.set(false);
  if (!score) return;
  stopAuto();
  if (playing || cancelCount || editor.map) stopPlayback();
  trackIndex = index;
  const track = score.tracks[index];
  configureTargets(recordingPitch());
  buildTempo();
  if(editor.map) updateRecording();
  setVerdict('', '');
  if (render) api.renderTracks([track]);
  applyMute();
  renderStatus();
  placeCursor(false);
}

/** The tempo mode follows alphaTab's own time axis, which exists once the MIDI data is there. */
function buildTempo(): void {
  const transpose=recordingPitch();
  if(transpose!==appliedTranspose)configureTargets(transpose);
  marks.clear();
  drawMarks();
  cursorTimeline=[];
  recordingGaps=[];
  playbackBeat=null;
  const lookup = currentTimeline();
  if (!score || !lookup) {
    played = [];barHistory.set([]);bars=[];
    book=undefined;songBook.set(undefined);
    tempo = null;
    return;
  }
  played = playbackTargetsFor(score, trackIndex, lookup, transpose);
  const saved=deferredVideo();
  const arrangement=saved?syncKey(identity(saved)):editor.arrangementKey||scoreId;
  const map=saved?videoOverviewMap(records,arrangement,timelineBars(lookup),()=>alignmentEvents(score!,lookup)):editor.map;
  recordingGaps=map?.recordingGaps()??[];
  cursorTimeline=cursorPoints(score.tracks[trackIndex].staves[0],lookup,map);
  visualTime=playhead();
  playbackBeat=cursorAt(cursorTimeline,visualTime);
  placeCursor(false);
  if (map) {
    for (const target of played) {
      const time = target.time!;
      if(target.barTime!==undefined)target.barTime=map.media(target.barTime);
      if(target.barEnd!==undefined)target.barEnd=map.media(target.barEnd);
      if(target.leadTime!==undefined)target.leadTime=map.media(target.leadTime);
      target.time = map.media(time);
      target.duration = map.media(time + target.duration!) - target.time;
    }
    const outside = played.filter(t=>t.notes.length && (t.time! < 0 || t.time! >= map.duration)).length;
    $('syncWarning').textContent = outside ? outside+tr(' Switch to MIDI for the full track.') : '';
    if(outside) played=played.filter(t=>t.time!>=0 && t.time!<map.duration);
  }
  const finalBar=lookup.masterBars.at(-1);
  setupBars(finalBar?lookup.tickToTime(finalBar.end,false)/1000:0,arrangement,map?.duration);
  tempo = new TempoModePractice<Beat>(matcher, played, {
    ...recognition,
    allowChangeNoise:!!map,onTime:scalePage||mode==='rank'?.09:prefs.window/1000,
    neutralIfUnclear:()=>{
      if(scalePage||mode!=='tempo'||bus)return false;
      setVerdict(ui('Unclear attack · not scored','Anschlag unklar · ohne Wertung'),'warn');
      return true;
    }
  });
  if (map && editor.audio.currentTime > 0) tempo.seek(editor.audio.currentTime);
  selectRanking();
  renderStatus();
}

// ---------------------------------------------------------------- cursor and marks

function movePlaybackCursor(time:number,scroll:boolean){
  visualTime=time;
  const beat=cursorAt(cursorTimeline,time);
  if(beat===playbackBeat)return;
  playbackBeat=beat;
  if(mode!=='wait')placeCursor(scroll);
}

function placeCursor(scroll:boolean){
  const beat=mode==='wait'?practice?.current?.data:playbackBeat;
  overlay.placeCursor(api,beat,scroll&&!editing,scalePage,!!editor.video);
}

function followingVideo(){
  return !!editor.video && !inOverview && !finishedExercise && get(playerView)!=='edit';
}

function followVideoLine(){
  if(followingVideo())placeCursor(true);
}

// Changing the height of the controls or rotating the phone can hide a line
// without a beat change or an alphaTab redraw.
const videoLayout=new ResizeObserver(followVideoLine);
videoLayout.observe(sheet);
videoLayout.observe($('videoBox').parentElement!);

function drawMarks(changed?:number){
  if(mode==='wait'){
    overlay.drawMarks(api,[],new Map());
    return;
  }
  overlay.drawMarks(api,played,marks,changed);
}

// ---------------------------------------------------------------- status

function names(notes: ReadonlyArray<number>): string {
  return notes.map((midi) => noteName(midi)).join(' ');
}


function short(target: ScoreTarget): string {
  const pos=target.positions?.[0];
  if(pos && target.notes.length===1 && !target.chord){
    if(!scalePage && !pos.fret)return stringName(fretboard.tuning[pos.string],pos.string,fretboard.strings);
    return stringLabel(target.notes[0],pos.string,fretboard.strings,pos.fret);
  }
  return target.chord ?? names(target.notes);
}


function setVerdict(text: string, kind: '' | 'hit' | 'warn' | 'miss' | 'early' | 'late'): void {
  verdict.set({text,kind});
}

const ranking = new Ranking();

function selectRanking() {
  if (mode !== 'rank') return;
  ranking.select(rankingKey(get(activeStarter)?scoreId:scoreTitle, trackIndex, clock.speed, !!bus, played));
  renderRanking();
}

function renderRanking() {
  if (mode !== 'rank') return;
  const total = played.filter(t => t.notes.length).length;
  const source = bus ? tr('Test signal') : tr('Microphone');
  leaderboard.set({
    points:tempo?points(tempo.stats):0,total:total*100,
    entries:ranking.entries,latest:ranking.latest,
    status:source+' · '+Math.round(clock.speed*100)+' % · '+
      (ranking.message || (listener ? tr('Ready') : tr('Start input')))
  });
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
    const playable = session?bars.slice(session.start,session.end).reduce((n,b)=>n+b.indices.length,0):
      played.filter((target) => target.notes.length > 0).length;
    const stats = session?book?.liveStats():tempo?.stats;
    const judged = stats ? stats.onTime + stats.early + stats.late + stats.wrong + stats.missed : 0;
    const details = stats
      ? `${tr("On time ")}${stats.onTime}${tr(" · early ")}${stats.early}${tr(" · late ")}${stats.late}${tr(" · wrong ")}${stats.wrong}${tr(" · skipped ")}${stats.missed}${tr(" · extra ")}${stats.extra}` +
        (stats.onTime + stats.early + stats.late ? ` · Ø ${stats.meanOffset >= 0 ? '+' : '−'}${Math.abs(Math.round(stats.meanOffset * 1000))} ms` : '')
      : tr('Preparing playback…');
    progress.set({done:judged,total:playable,details});
    return;
  }
  const playable = targets.filter((target) => target.notes.length > 0).length;
  const current = practice ? (targets[practice.index] ?? null) : null;
  showNext(current, practice !== null && targets.length > 0 && !current);
  const hits = practice?.hits ?? 0;
  const misses = practice?.misses ?? 0;
  const done = practice ? targets.slice(0, practice.index).filter((target) => target.notes.length > 0).length : 0;
  const details = `${tr("Hits ")}${hits}${tr(" · mistakes ")}${misses}${tr(" · accuracy ")}${hits + misses ? `${Math.round((hits / (hits + misses)) * 100)} %` : '–'}`;
  progress.set({done,total:playable,details});
}

let shownName='–';
let shownTarget: ScoreTarget | undefined;

function showDiagram(){
  const selected = shownTarget;
  if (!selected) return;
  pauseForMenu();
  const sequence = mode === 'wait' ? targets : played;
  const index = sequence.indexOf(selected);
  const nearby = sequence.slice(Math.max(0,index-3),index+4)
    .flatMap(step => step.positions?.map(p => p.fret) ?? []);
  showGrip(selected, fretboard, nearby);
};

function showNext(target: ScoreTarget | null | undefined, finished = false, rest = false): void {
  const next = rest ? ui('Rest','Pause') : target ? short(target) : finished ? tr('Complete') : '–';
  if (!loopChanged&&shownTarget === (target??undefined) && shownName===next) return;
  loopChanged=false;
  const sequence=mode==='wait'?targets:played;
  let after:ScoreTarget|undefined;
  if(target)for(let i=sequence.indexOf(target)+1;i<sequence.length;i++){
    if(loop.b!==undefined&&sequence[i].time!>=loop.b)break;
    if(sequence[i].notes.length){after=sequence[i];break;}
  }
  if(!after&&target&&loop.b!==undefined)after=sequence[upcomingIndex(sequence,loop.b+.1,scoredRange())];
  if(rest)after=target??undefined;
  nextName.set(after?short(after):'');
  shownName=next;
  shownTarget = target ?? undefined;
  const pos=!rest&&target?.positions?.length===1 ? target.positions[0] : undefined;
  const detail=pos ? tr('string ')+(fretboard.strings-pos.string)+' · '+
    (pos.fret?tr('Fret ')+pos.fret:tr('open')) : '';
  upcoming.set({name:next,detail,idle:rest||!target,grip:!rest&&!scalePage && !!target?.positions?.length});
  if(scalePage){
    const displayed=rest?playbackBeat:target?.data;
    const bounds=displayed && api.boundsLookup?.findBeat(displayed);
    if(bounds){
      const bar=bounds.barBounds.masterBarBounds.visualBounds;
      followStaff($('wrap').parentElement!,bar.y,bar.h);
    }
    markPattern($('scalePattern'),rest?undefined:target?.positions,after?.positions);
  }

}

function logPractice(kind:'hit'|'miss'|'finish'|'perfect',hits=0,errors=0,partial=false){
  if(kind==='hit')streak.update(s=>s+1);
  if(kind==='miss')streak.set(0);
  const completed=kind==='finish'||kind==='perfect';
  if(completed){
    const title=partial?ui('Section complete','Abschnitt beendet'):kind==='perfect'?'':ui('Round complete','Runde beendet');
    performanceResult.set({title,hits,errors,detail:mode==='rank'?ranking.message:scalePage?get(roundLabel):get(scoreName)});
    if(partial){stopTracking();return;}
  }
  if(!listener||bus||measuring||demoRound||(!hits&&completed))return;
  const entry=library?.entry;
  const starter=get(activeStarter);
  const key=starter?starterKey(starter.song,starter.part):entry?.key;
  const href=scalePage?scaleLink:songHref();
  const title=starter?starter.song.title+' · '+ui(...partNames[starter.part]):get(scoreName);
  logActivity(scalePage?$('exerciseName').innerText:title,kind,href);
  // Completing a loop is not a full-song progress or accuracy update.
  if(key&&session){updateSong(key,{last:Date.now()});return;}
  if(key){
    const value=songStats(key);
    const status=get(progress);
    const goal=status.total||1;
    const done=completed?goal:mode==='wait'?status.done+Number(kind==='hit'):status.done+1;
    updateSong(key,{last:Date.now(),progress:Math.min(100,Math.round(done*100/goal)),
      accuracy:completed?Math.round(hits*100/Math.max(1,hits+errors)):value.accuracy,
      best:Math.max(value.best,mode==='rank'&&completed?ranking.latest?.points??0:0)});
  }
}
function handleWait(event: PracticeEvent<Beat>): void {
  if(book&&realInput()){
    if(event.type==='finished')finishAnalysis(0);
    else {
      // Wait mode follows written beats once, even in a score with repeats.
      const index=played.findIndex(t=>t.data===event.target.data);
      if(index>=0){
        const correct=event.type==='hit'&&event.attempts===1;
        book.record(index,{result:correct?'onTime':'wrong',chord:played[index].chord});
        if(event.type==='hit')recordBar(index,correct);
      }
    }
  }
  if(event.type==='hit'||event.type==='miss')logPractice(event.type);
  else logPractice(event.misses?'finish':'perfect',event.hits,event.misses,waitSeeked);
  if(scalePage && event.type==='hit')recordScaleStart();
  if (event.type === 'hit') {
    setVerdict(`${tr("Correct: ")}${short(event.target as ScoreTarget)}${event.attempts > 1 ? tr(' (attempt {number})').replace('{number}',String(event.attempts)) : ''}`, 'hit');
    flash('hit');
  } else if (event.type === 'miss') {
    setVerdict(wrongText(event.target as ScoreTarget, event.heard, event.missing), 'miss');
    flash('miss');
  } else {
    setVerdict(`${tr("Well done: ")}${event.hits}${tr(" hits, ")}${event.misses} ${event.misses===1?tr('mistake'):tr('mistakes')}.`, 'hit');
    stopAuto();
    showExerciseEnd();
  }
  renderStatus();
  placeCursor(true);
}

function wrongText(target: ScoreTarget, heard: number[], missing: number[]): string {
  const sounded = heard.length ? names(heard) : tr('no clear notes');
  const lacking = target.notes.length > 1 && missing.length ? `${tr(" Missing: ")}${names(missing)}.` : '';
  return `${tr("Wrong: heard ")}${sounded}${tr(", expected ")}${short(target)}.${lacking}`;
}

function handleTempo(event: TempoEvent<Beat>): void {
  if(session){
    if(event.type==='finished')return;
    if('index' in event){
      const bar=book?.position(event.index);
      if(bar===undefined||bar<session.start||bar>=session.end)return;
    }else if(event.time<bars[session.start].start||event.time>=bars[session.end-1].end)return;
  }
  if(book&&realInput()){
    if('index' in event){
      book.record(event.index,{result:event.type==='hit'?event.timing:event.type,
        offset:event.type==='hit'?event.offset:undefined,chord:played[event.index].chord});
    }else if(event.type==='extra')book.extra();
    else if(loop.b===undefined)finishAnalysis(clock.speed);
  }
  if('index' in event)recordBar(event.index,event.type==='hit'&&event.timing==='onTime');
  if(event.type==='extra'&&activeBar)dirty=true;
  if(event.type==='hit'||event.type==='wrong'||event.type==='extra')logPractice(event.type==='hit'?'hit':'miss');
  if(event.type==='missed'){streak.set(0);if(!scalePage)logPractice('miss');}
  const ms = (seconds: number) => `${seconds >= 0 ? '+' : '−'}${Math.abs(Math.round(seconds * 1000))} ms`;
  if (event.type === 'hit') {
    marks.set(event.index,{result:event.timing,offset:event.offset});
    const target = event.target as ScoreTarget;
    if (event.timing === 'onTime') setVerdict(`${tr("On time: ")}${short(target)} (${ms(event.offset)})`, 'hit');
    else setVerdict(`${event.timing === 'early' ? tr('Early') : tr('Late')}: ${short(target)} (${ms(event.offset)})`, event.timing);
  } else if (event.type === 'wrong') {
    marks.set(event.index,{result:'wrong',offset:event.offset});
    setVerdict(wrongText(event.target as ScoreTarget, event.heard, event.missing), 'miss');
  } else if (event.type === 'missed') {
    marks.set(event.index,{result:'missed'});
    setVerdict(`${tr("Skipped: ")}${short(event.target as ScoreTarget)}`, 'miss');
  } else if (event.type === 'extra') {
    setVerdict(`${tr("Extra note")}${event.heard.length ? `: ${names(event.heard)}` : ''}`, 'warn');
  } else {
    const { onTime, early, late, wrong, missed } = event.stats;
    const total = onTime + early + late + wrong + missed;
    const expected=played.filter(t=>t.notes.length).length;
    if(mode==='rank')ranking.finish(event.stats,expected);
    const errors=wrong+missed+event.stats.extra;
    if(loop.b!==undefined)return;
    if(total)logPractice(errors+early+late?'finish':'perfect',onTime+early+late,errors,total!==expected);
    setVerdict(`${tr("Finished: ")}${onTime + early + late}${tr(" of ")}${total}${tr(" correct, including ")}${onTime}${tr(" on time.")}`, 'hit');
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
  if(playing&&!scalePage&&mode==='tempo'){
    const {a,b}=loop;
    if(a!==undefined&&b!==undefined&&playhead()>=b-.025&&performance.now()-lastLoopJump>320){
      lastLoopJump=performance.now();
      if(wrapLoop())jumpTo(loop.a??a);
    }
  }
  if (flashUntil && performance.now() > flashUntil) {
    $('cursor').classList.remove('hit', 'miss');
    flashUntil = 0;
  }
  const frame = latest;
  const heard = !frame || frame.silent ? '' : frame.pitch && !frame.polyphonic ? frame.pitch.name : (frame.activeChord?.symbol ?? frame.notes.map((note) => note.name).join(' '));
  heardNote.set(heard);
  level.set(frame?Math.max(0,Math.min(100,(frame.levelDb+60)/60*100)):0);
  if(mode!=='wait')showUpcoming(visualTime);
}

function scoredRange(){
  return session?{a:bars[session.start].start,b:loop.b}:loop;
}

function showUpcoming(song:number){
  const range=scoredRange();
  const intro=played[0]?.barTime??0;
  const lead=(!!session?.lead&&song<(range.a??0)-.05) ||
    (!!editor.map && playing && intro>0 && song<intro);
  inLead.set(lead);
  const rest=!lead && (!!playbackBeat?.isRest || recordingGaps.some(g=>song>=g.from && song<g.to));
  const index=rest?upcomingIndex(played,song,range):currentIndex(played,song,range);
  showNext(played[index],played.length>0&&index<0,rest);
}

// ---------------------------------------------------------------- playback and clock

function latency(): number {
  return (Number($<HTMLInputElement>('latency').value) || 0) / 1000;
}

const adaptive = new URLSearchParams(location.search).get('adaptive')!=='off';
let exercise = '';
let attemptBpm = 0;

function showBest(bpm=0) {
  try {
    const best = scaleBest(records, exercise, bpm);
    if(bpm){
      const key='fq.tempo.'+exercise;
      const history=JSON.parse(localStorage.getItem(key)??'[]') as {date:number;bpm:number;label:string}[];
      if(!history.length||bpm>history.at(-1)!.bpm){
        history.push({date:Date.now(),bpm,label:$('exerciseName').innerText});
        localStorage.setItem(key,JSON.stringify(history.slice(-120)));
      }
    }
    bestTempo.set(tr('Best tempo · ') + (best ? best.toLocaleString(document.documentElement.lang) + ' BPM' : '–'));
  } catch {
    bestTempo.set(tr('Best tempo · Storage unavailable'));
  }
}
let round = { bpm: startBpm(), clean: 0, done: false };
let repeatTimer: number | undefined;
const training = () => scalePage && adaptive && mode === 'tempo';

function cancelRound() {
  clearTimeout(repeatTimer);
  repeatTimer = undefined;
  loopPending.set(false);
}

function showRound() {
  roundLabel.set(training()
    ? round.bpm + ' BPM · ' + (round.done ? tr('Goal reached!') : round.clean + tr('/2 perfect rounds · target ') + goalBpm() + ' BPM')
    : '');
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
  const previousBpm=round.bpm;
  round = nextScaleRound(round.bpm, round.clean, expected, tempo.stats, goalBpm(), stepBpm());
  if(round.bpm>previousBpm){
    boosted.set(round.bpm);
    setTimeout(()=>boosted.set(0),1600);
  }
  showRound();
  if (round.done) return;
  loopPending.set(true);
  repeatTimer = window.setTimeout(() => {
    cancelRound();
    if (!training() || playing || measuring || !listener) return;
    play();
  }, 1800);
}

function showExerciseEnd(){
  if(measuring || !score || !targets.length) return;
  exerciseDone.set(true);
  if(!scalePage&&get(songReport))requestAnimationFrame(()=>{if(!editing)window.scrollTo(0,0);});
}

function repeatExercise(){
  restart();
  if(mode!=='wait')play();
}

function advance(){
  restart();
  if(!scalePage)return location.assign(get(activeStarter)?'songs.html#starters':'songs.html');
  get(nextRoot)();
}

api.playerStateChanged.on((event) => {
  if (editor.map) return;
  if(cancelCount)return;
  setPlaying(event.state === alphaTab.synth.PlayerState.Playing);
  clock.reset();
  if (playing && scalePage) recordScaleStart();
  if (!playing) stopAuto();
});

api.playerFinished.on(() => {
  if (editor.map) return;
  finishedAt = performance.now();
  if(resumeFinalLoop())return;
  if (tempo) for (const event of tempo.end(clock.speed)) handleTempo(event);
  finishRound();
  if(mode!=='wait' && repeatTimer===undefined) showExerciseEnd();
});

api.playerPositionChanged.on((event) => {
  if (editor.map) return;
  const song = clock.fromMidi(event.currentTime);
  // Keep alphaTab scrolling the page, but use the same fret-sized marker as
  // recordings and lessons. The playback timeline includes rests and repeats.
  movePlaybackCursor(song,false);
  // Animation frames can be suspended while the audio clock continues.
  if(scalePage && mode!=='wait' && (document.hidden || event.isSeek)) showUpcoming(song);
  if (event.isSeek) {
    cancelCount?.();
    // At the end the player rewinds by itself; that must not wipe the results.
    if (song < 0.05 && get(loopRange).b===undefined && (performance.now() - finishedAt < 1500 || tempo?.results.every((result, index) => result !== null || played[index].notes.length === 0))) {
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
  if(next!==mode){book?.clear();songReport.set(undefined);}
  exerciseDone.set(false);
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
  const previous=mode;
  mode = next;
  capoLocked.set(next==='rank');
  if(mode!=='tempo')loopRange.set({});
  if(previous!==next){streak.set(0);performanceResult.set(null);stopTracking();}
  if(previous!==next&&score&&!scalePage&&prefs.window!==90)buildTempo();
  resetTrainer();
  $<HTMLSelectElement>('mode').value = next;
  listenDisabled.set(next==='wait');
  selectRanking();
  document.body.dataset.mode = next;
  scoreMarkers.refresh();
  stopAuto();
  if (next === 'wait' && playing) pausePlayback();
  setVerdict('', '');
  autoLabel.set(next !== 'wait' ? tr('Auto-play (with mistakes)') : tr('Auto-play'));
  renderStatus();
  placeCursor(false);
  drawMarks();
}

// ---------------------------------------------------------------- audio input

// Opening another audio worklet while the synth starts and the recording is
// being analyzed can hang Firefox. Only gate startup, never interrupt capture.
const outputReady=writable(!api.player||api.player.isReady);
api.player?.ready.on(()=>outputReady.set(true));
const captureReady=derived([outputReady,analyzing],([ready,busy])=>ready&&!busy);

async function start(useSynth: boolean): Promise<void> {
  if (listener || useSynth) stop();
  setMessage('');
  try {
    const options: ListenerOptions = { fretboard,minLevelDb:prefs.threshold,deviceId:prefs.device };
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
    else {
      if(!await openMic(created,$<HTMLButtonElement>('mic'),captureReady))return;
      watchMic(created,stop);
    }
    created.setFretboard(fretboard);
    listener = created;
    resetRanking();
    clock.reset();
    testSignal.set(useSynth);
  } catch (error) {
    if (useSynth) stop();
    const failure = error as Error;
    setMessage(failure.name === 'NotAllowedError' ? tr('No access to the microphone – please allow in the browser.') : `${tr("Start Failed: ")}${failure.message}`);
  }
}

function onFrame(frame: Frame): void {
  if(tuningFrame(frame,listener)){resetStrum();return;}
  if(inOverview)return;
  if(strumNext(frame,$('advance'),finishedExercise && !bus && !playing && !measuring))return;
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
    if(document.querySelector('dialog[open]'))return;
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
  testSignal.set(false);
}

// ---------------------------------------------------------------- latency measurement

/** The click track gets its own alphaTab, created the first time it is needed. */
function clickPlayer(): Promise<alphaTab.AlphaTabApi> {
  if (clicks) return Promise.resolve(clicks);
  return new Promise((resolve) => {
    const created = new alphaTab.AlphaTabApi($('clickScore'), {
      core: { fontDirectory: notationAsset('font/'), enableLazyLoading: false },
      player: {
        playerMode: alphaTab.PlayerMode.EnabledSynthesizer,
        outputMode: synthOutput,
        soundFont: notationAsset('soundfont/default.sf3'),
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
    setMessage(tr('To measure, please start microphone or test signal first.'));
    return;
  }
  setMessage('');
  stopAuto();
  if (playing) pausePlayback();
  calibrationText.set(tr('The click track is being prepared...'));
  calibrationDots.set({current:-1,tapped:new Set()});
  const player = await clickPlayer();
  taps.clear();
  clickClock.reset();
  measuring = true;
  calibrationText.set(`${tr("You’ll hear ")}${CALIBRATION_BEATS}${tr(" clicks. Listen to the first ")}${CALIBRATION_LEAD_IN}${tr(" without playing, then pick a string on each click.")}`);
  player.stop();
  player.play();
}

/** Lights up the clicks that have passed and marks those that got an attack. */
function renderClicks(song: number): void {
  calibrationDots.set({current:Math.floor(song/CALIBRATION_BEAT),tapped:new Set(taps.clicks)});
}

function finishMeasuring(): void {
  if (!measuring) return;
  measuring = false;
  const result = evaluateTaps(taps.offsets);
  const spread = `${tr("Spread ±")}${Math.round(result.spread * 1000)} ms`;
  if (result.ok) {
    const value = String(Math.round(result.latency * 1000));
    $<HTMLInputElement>('latency').value = value;
    localStorage.setItem('guitar-detect.latency', value);
    calibrationText.set(`${tr("Measured and applied: ")}${value} ms (${result.count}${tr(" notes, ")}${spread}).`);
  } else if (result.reason === 'tooFew') {
    calibrationText.set(`${tr("Only ")}${result.count}${tr(" notes detected. Try again and play louder.")}`);
  } else {
    calibrationText.set(`${tr("Your notes were too far apart (")}${spread}${tr("). Try again and play evenly with the click.")}`);
  }
}

function cancelMeasuring(): void {
  measuring = false;
  clicks?.stop();
  calibrationText.set('');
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
  autoLabel.set(mode !== 'wait' ? tr('Auto-play (with mistakes)') : tr('Auto-play'));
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
    setMessage(tr('Adjust the grid in tempo mode.'));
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
  autoLabel.set(tr('Stop'));
}

// ---------------------------------------------------------------- wiring

async function loadFile(file:File){
  try { await openScore(file); }
  catch(error) { setMessage(file.name+tr(' Could not open. ')+(error instanceof Error?error.message:'')); }
}

function changeCapo(fret?:number){
  if(!score || !scoreFile || mode==='rank' || get(analyzing) || fret===capoOverride)return;
  if(fret!==undefined && (!Number.isInteger(fret)||fret<0||fret>24))return;
  directPlay.set(false);
  stopAuto();
  pausePlayback();
  capoOverride=fret;
  buildTempo();
  renderStatus();
  placeCursor(false);
  rememberSong();
  if(editor.map && !editor.video)void editor.analyze();
}

function changeTrack(index:number){
  directPlay.set(false);
  selectedTrack.set(index);
  selectTrack(index,true);
  const saved=deferredVideo();
  if(saved){
    // Changing tracks in the overview must keep the linked video even
    // though its playback source has not been opened yet.
    backing=saved.backing;
    rememberSong();
  }else if(library?.active && !restore && (!backing || editor.map))rememberSong();
}

function restart(){
  directPlay.set(false);
  book?.clear();songReport.set(undefined);
  streak.set(0);performanceResult.set(null);stopTracking();
  exerciseDone.set(false);
  cancelRound();
  stopAuto();
  ranking.abort();
  if (mode !== 'wait') {
    stopPlayback();
    tempo?.reset();
    marks.clear();
    drawMarks();
    if(session&&loop.a!==undefined)jumpTo(loop.a);
  } else {
    waitSeeked=false;
    practice?.reset();
  }
  setVerdict('', '');
  renderStatus();
  placeCursor(true);
}

function play(){
  if(editor.video?.starting){
    pausePlayback();
    stopAuto();
    if(mode==='rank' && atStart()){ranking.abort();renderRanking();}
    return;
  }
  if(get(videoLoading))return;
  directPlay.set(false);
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
      setMessage(tr('Adjust the grid in tempo mode.'));
      return;
    }
    if (!listener || measuring || !played.some(t => t.notes.length)) {
      setMessage(tr('Select a playable track and input, then finish the measurement.'));
      return;
    }
    if (atStart()) {
      resetRanking();
      ranking.begin();
      renderRanking();
    }
  }
  if (!playing && atStart()) {
    book?.clear();songReport.set(undefined);
    streak.set(0);performanceResult.set(null);
    demoRound = false;
    attemptBpm = scalePage && listener && !bus && !measuring
      ? Math.round(startBpm() * clock.speed * 100) / 100 : 0;
    tempo?.reset();
    marks.clear();
    drawMarks();
  }
  togglePlayback();
}

function changeSpeed(speed:number){
  if(speed!==clock.speed)book?.clear();
  take.stop();
  cancelCount?.();
  attemptBpm = 0;
  clock.speed = speed;
  if (mode === 'rank') {
    ranking.abort();
    stopAuto();
    stopPlayback();
    resetRanking();
  }
  editor.audio.playbackRate = clock.speed;
  api.playbackSpeed = clock.speed;
  clock.reset();
}

function chooseSpeed(speed:number){
  if(session){
    const next={...session,rate:speed,clean:0,errors:0};
    if(book&&session.kind==='coach'){
      book.saved.progress.plan=begin(next,rates(),speed);
      book.save();
    }
    installLoop(next);
  }else changeSpeed(speed);
}

let lastLoopJump=0;
function playhead(){return editor.map?editor.audio.currentTime:clock.fromMidi(api.timePosition);}
function jumpTo(time:number){
  if(editor.map)seekRecording(time);
  else api.timePosition=clock.toMidi(time);
}
// An audio end event can arrive before the last animation frame, especially in a background tab.
function resumeFinalLoop(){
  const {a,b}=get(loopRange);
  if(mode!=='tempo'||scalePage||a===undefined||b===undefined||b<=a)return false;
  if(!wrapLoop())return true;
  lastLoopJump=performance.now();
  jumpTo(loop.a??a);
  if(editor.map)playRecording();
  else api.play();
  return true;
}
function markLoop(end:'a'|'b'){
  if(mode!=='tempo')return;
  const time=Math.max(0,playhead()),a=get(loopRange).a??0;
  if(end==='a')loopRange.set({a:time});
  else if(time>=a+.5){
    loopRange.set({a,b:time});jumpTo(a);
  }else return setMessage(ui('Set B at least half a second after A.','Setze B mindestens eine halbe Sekunde nach A.'));
  setMessage('');
}
function reviewMistake(){
  const miss=[...marks].find(([,mark])=>mark.result!=='onTime');
  const at=miss&&played[miss[0]]?.time;
  if(at===undefined)return setMessage(ui('No mistakes recorded yet.','Noch keine Fehler erkannt.'));
  const a=Math.max(0,at-2);
  loopRange.set({a,b:Math.min(at+2,editor.map?.duration??(played.at(-1)?.time??at)+.5)});
  jumpTo(a);setMessage('');
}
export const controls={
  showOverview,changeView,openPlayer,startPart,editParts,openCoach,reviewPassage,
  markLoop,reviewMistake,trainBar,recordTake,clearTake:()=>take.clear(),
  hearTake:()=>{pausePlayback();void take.replay();},
  markers:editor.markers,
  loadFile,selectAudio,loadExample,changeTrack,changeCapo,loadVideo,showDiagram,play,restart,
  repeatExercise,advance,changeSpeed:chooseSpeed,applyMute,startMeasuring,cancelMeasuring,playCurrent,toggleAuto,
  saveLead:(value:number)=>editor.saveLead(value),
  detach:()=>editor.close(),
  changeMode:(value:string)=>{directPlay.set(false);setMode(value as Mode);},
  microphone:()=>listener && !bus?stop():void start(false),
  synth:()=>bus?stop():void start(true),
  stopRound(){cancelRound();showExerciseEnd();},
  muteBacking(index:number,muted:boolean){
    if(get(activeStarter)&&score&&index>0&&score.tracks[index])
      api.changeTrackMute([score.tracks[index]],muted);
  },
  metronome(enabled:boolean){api.metronomeVolume=enabled?clickLevel(prefs.clickVolume)*2.5:0;}
};

try { $<HTMLInputElement>('latency').value = localStorage.getItem('guitar-detect.latency') ?? '0'; }
catch { $<HTMLInputElement>('latency').value='0'; }
// The visible, cancellable count-in drives every playback source.
api.countInVolume = 0;
setMode(scalePage ? 'tempo' : 'wait');
function pauseForMenu() {
  directPlay.set(false);
  cancelCount?.();
  cancelRound();
  stopAuto();
  if (playing||editor.video?.starting) pausePlayback();
}

pauseMenu.set(pauseForMenu);
pauseGame.set(pauseForMenu);
let scaleLink:string|undefined;
if (scalePage) {
  mountScales(selection => {
    scaleLink=selection.link;
    startFromGrid = selection.fromGrid;
    resetTrainer();
    setMessage('');
    stopAuto();
    if (playing||cancelCount) stopPlayback();
    exercise = selection.exercise;
    showBest();
    scoreId = 'scale-' + exercise + '-' + startBpm();
    api.tex(selection.tex);
  });
} else {
  $<HTMLInputElement>('file').accept=scoreExtensions;
  library = new SongLibrary();
  mountDrop(async (file,audio)=>{
    if(file) {
      pauseForMenu();
      await openScore(file,undefined,audio);
    } else if(audio) {
      await selectAudio(audio);
    }
  });
  const {key,starter}=route;
  if(starter&&!key){
    const arrangement=starterScore(starter,api.settings);
    arrangement.tracks[0].name=arrangement.subTitle=ui(...partNames[starter.part]);
    if(arrangement.artist==='Traditional')arrangement.artist=ui('Traditional','Traditionell');
    scoreId=starterKey(starter.song,starter.part);
    setMode('tempo');
    api.renderScore(arrangement);
  } else if(!key)loadExample();
  else {
    try{
      const song=findSong(await listSongs(),key,new URLSearchParams(location.search).get('source'));
      if(!song)throw Error('Missing library entry');
      const [file,audio]=await readSong(song);
      await openScore(file,song,audio);
    }catch{
      songLoadError(tr('Could not open song. Select the original files again.'));
    }
  }
}
renderLive();
autoMic(()=>void start(false),stop);
if(location.search==='?calibrate'){
  const ready=tuningOffer.subscribe(open=>{
    if(!open)queueMicrotask(()=>{ready();($('settings') as HTMLDialogElement).showModal();});
  });
}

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
