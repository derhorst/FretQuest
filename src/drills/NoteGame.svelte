<script lang="ts">
  import StrumHint from '../shared/StrumHint.svelte';
  import ExerciseNav from '../shared/ExerciseNav.svelte';
  import MicPrompt from '../shared/MicPrompt.svelte';
  import {prefs,recognition,ui,track,focusPlay,pauseGame,stopTracking} from '../progress/profile.ts';
  import Result from '../shared/Result.svelte';
  import {onMount} from 'svelte';
  import NoteBoard from './NoteBoard.svelte';
  import {tr} from '../i18n/i18n.ts';
  import {strumNext,resetStrum} from '../audio/strum-next.ts';
  import {stringLabel} from '../shared/string-label.ts';
  import {tuningFrame} from '../audio/tuner.ts';
  import {autoMic,openMic,cancelMicStart,watchMic} from '../audio/microphone.ts';
  import {records,storeRecord} from '../progress/shared.ts';
  import {Fretboard,GuitarListener,WaitModePractice,noteName,pitchClassName,type TuningName} from 'fretted';
  import {makeDeck,reward,secondsLeft,ROUND_SIZE,type Spot} from './fret-quiz.ts';

  const ranges=['1-5','6-10','1-12','13-17'];
  const label=(midi:number)=>pitchClassName(midi%12).replace('#','♯');
  let advance:HTMLButtonElement, scroll:HTMLDivElement;
  let listener:GuitarListener|undefined, judge:WaitModePractice|undefined;
  let tuning=$state<TuningName>(prefs.tuning), pool=$state('natural'), selectedRange=$state(ranges[0]);
  let duration=$state('minute');
  let timed=$derived(duration==='minute');
  let single=$derived(!['natural','all'].includes(pool));
  let range=$derived(single?'1-12':selectedRange);
  let [low,high]=$derived(range.split('-').map(Number));
  let board=$derived(new Fretboard({tuning,capo:prefs.capo}));
  let open=$derived(board.openNotes());
  let key=$derived(['guitar-detect.frets.v1',tuning,pool,range].join('.')+(timed?'.minute':'')+(prefs.capo?'.capo'+prefs.capo:''));
  let deck=$state.raw<Spot[]>([]);
  let index=$state(0), points=$state(0), best=$state(0), left=$state(60);
  let locked=$state(false), finished=$state(false), newBest=$state(false), saveFailed=$state(false);
  let current=$derived(deck[index]), next=$derived(deck[index+1]);
  let solved=$derived(index+Number(locked&&!finished));
  let marks=$state<Record<string,'wrong'|'correct'|'hint'>>({});
  let message=$state(''), kind=$state(''), audio=$state('');
  let errors=0,hinted=false,started:number|undefined,countdown:number|undefined,timer:number|undefined;
  const stringName=(s:number)=>tr('string ')+(board.strings-s)+' ('+stringLabel(open[s],s,board.strings)+')';

  function feedback(value:string,style=''){message=value;kind=style}
  function prepareJudge(){
    judge=listener&&!locked ? new WaitModePractice(listener,[{notes:[current.midi]}],{
      ...recognition,
      onUnclear:timed?undefined:()=>feedback(tr('No clear note. Play one string at a time.'))
    }) : undefined;
  }
  function ask(){
    marks={};
    locked=hinted=false;
    errors=0;
    feedback(timed && started===undefined?tr('The first attempt starts the minute. Play the note or tap the fret.'):tr('Play the note or tap the fret.'));
    prepareJudge();
  }
  function clearTimers(){
    clearTimeout(timer);
    clearInterval(countdown);
  }
  let pausedAt=$state<number>(),reviewing=false;
  const inRound=$derived($focusPlay||pausedAt!==undefined);
  function pause(){
    if(finished||pausedAt!==undefined||!$focusPlay)return;
    pausedAt=performance.now();clearInterval(countdown);stopTracking();focusPlay.set(false);
  }
  function resume(){
    if(pausedAt===undefined)return;
    if(started!==undefined){started+=performance.now()-pausedAt;countdown=window.setInterval(tick,100);}
    pausedAt=undefined;focusPlay.set(true);
  }
  let mistakes=$state(0),streak=$state(0),missed=$state.raw<Spot[]>([]);
  function log(kind:Parameters<typeof track>[1]){
    track(tr('Find notes')+' · '+range,kind,'frets.html?'+new URLSearchParams({range:selectedRange,pool,tuning,duration}));
  }
  function reset(){
    reviewing=false;
    deck=makeDeck(open,low,high,pool);
    restart();
  }
  function restart(){
    pausedAt=undefined;focusPlay.set(false);stopTracking();mistakes=streak=0;missed=[];
    clearTimers();
    resetStrum();
    started=undefined;
    finished=newBest=saveFailed=false;
    left=60;
    listener?.setFretboard(board);
    try { best=Number(records.getItem(key))||0; } catch { best=0; }
    index=points=0;
    if(scroll) scroll.scrollLeft=0;
    ask();
  }
  function finish(){
    if(finished) return;
    if(locked) index++;
    finished=locked=true;
    focusPlay.set(false);
    if(index)log(mistakes?'finish':'perfect');
    clearTimers();
    judge=undefined;
    if(timed) feedback(tr('Time up · ')+index+tr(' challenges solved'),'success');
    newBest=!reviewing&&points>best;
    if(newBest){
      best=points;
      try { storeRecord(key,String(best)); } catch { saveFailed=true; }
    }
  }
  function tick(){
    left=secondsLeft(started,performance.now());
    if(!left) finish();
  }
  function acceptAttempt(){
    if(locked||pausedAt!==undefined) return false;
    focusPlay.set(true);
    if(timed){
      if(started===undefined){
        started=performance.now();
        countdown=window.setInterval(tick,100);
      }
      tick();
    }
    return !finished;
  }
  function mark(spot:Spot,state:'wrong'|'correct'|'hint'){
    marks[spot.string+'-'+spot.fret]=state;
  }
  function hit(){
    if(!acceptAttempt()) return;
    locked=true;
    judge=undefined;
    const gain=reward(errors,hinted);
    points+=gain;
    streak=errors||hinted?0:streak+1;
    if(!hinted)log('hit');
    mark(current,'correct');
    feedback(tr('Correct! ')+noteName(current.midi,{octave:false})+tr(' · Fret ')+current.fret+' · +'+gain,'success');
    if(!timed && index+1===ROUND_SIZE) return finish();
    timer=window.setTimeout(()=>{
      if(index+1===deck.length) deck=[...deck,...makeDeck(open,low,high,pool,current)];
      index++;
      ask();
    },timed?350:1050);
  }
  function miss(text:string){
    if(!acceptAttempt()) return;
    errors++;
    fault();
    feedback(text,'error');
  }
  function choose(spot:Spot){
    if(locked||pausedAt!==undefined) return;
    if(spot.string===current.string && spot.fret===current.fret) return hit();
    mark(spot,'wrong');
    miss(noteName(spot.midi,{octave:false})+(spot.string!==current.string?tr(' · Check the highlighted string.'):tr(' · Try a different fret.')));
  }
  function fault(){
    log('miss');mistakes++;streak=0;
    if(!missed.includes(current))missed=[...missed,current];
  }
  function review(){
    const items=missed;
    duration='ten';reviewing=true;
    deck=Array.from({length:ROUND_SIZE},(_,i)=>items[i%items.length]);
    restart();
  }
  function hint(){
    if(!acceptAttempt()) return;
    if(!hinted)fault();
    hinted=true;
    mark(current,'hint');
    feedback(noteName(current.midi,{octave:false})+tr(' is at fret ')+current.fret+tr('. Play or tap the answer.'));
  }
  function nextRound(){
    if(single) pool=String((Number(pool)+1)%12);
    else selectedRange=ranges[(ranges.indexOf(selectedRange)+1)%ranges.length];
    reset();
  }
  function stopMic(){
    resetStrum();
    cancelMicStart();
    listener?.stop();
    listener=judge=undefined;
    audio='';
    if(!locked && !hinted) feedback(tr('Play the note or tap the fret.'));
  }
  async function toggleMic(){
    if(listener) return stopMic();
    audio='';
    const input=new GuitarListener({minLevelDb:prefs.threshold,deviceId:prefs.device,fretboard:board});
    input.on('frame',frame=>{
      if(tuningFrame(frame,input)){resetStrum();return;}
      if(strumNext(frame,advance,listener===input && finished))return;
      if(listener!==input || !judge || locked || pausedAt!==undefined) return;
      for(const event of judge.process(frame)){
        if(event.type==='hit') hit();
        if(event.type==='miss') miss(event.heard.length?tr('Heard: ')+event.heard.map(n=>noteName(n)).join(' ')+tr('. Try again.'):tr('No clear note. Play one string at a time.'));
      }
    });
    input.on('error',error=>{ audio=error.message; });
    try {
      if(!await openMic(input)) return;
      listener=input;
      input.setFretboard(board);
      prepareJudge();
      watchMic(input,()=>{pause();stopMic();});
      if(!locked && !hinted) feedback(tr('Play the note or tap the fret.'));
    } catch {
      input.stop();
      audio=tr('Microphone unavailable. Check your browser permissions or tap to play.');
    }
  }
  const params=new URLSearchParams(location.search);
  if(ranges.includes(params.get('range')??''))selectedRange=params.get('range')!;
  if(/^(natural|all|[0-9]|1[01])$/.test(params.get('pool')??''))pool=params.get('pool')!;
  if(params.get('duration')==='ten')duration='ten';
  if(['standard','dropD','halfStepDown','dadgad','openG'].includes(params.get('tuning')??''))tuning=params.get('tuning') as TuningName;
  reset();
  onMount(()=>{
    pauseGame.set(pause);
    const dispose=autoMic(()=>void toggleMic(),stopMic);
    return ()=>{clearTimers();dispose()};
  });
  let configuring=$state(false);
</script>

<ExerciseNav title={tr('Find notes')} microphone={toggleMic}
  restart={inRound?restart:undefined} newRound={finished?undefined:reset}
  paused={pausedAt!==undefined} pause={inRound?(pausedAt===undefined?pause:resume):undefined}/>
<main>
  {#if !$focusPlay&&!finished}<MicPrompt/>{/if}
  {#if pausedAt!==undefined}<button class="resumeGame" onclick={resume}>▶ {ui('Resume','Fortsetzen')}</button>{/if}
  <button class="roundSetup" aria-expanded={configuring} onclick={()=>configuring=!configuring}>
      {ui('Round settings','Rundeneinstellungen')} · {timed?'1:00':tr('10 challenges · no time limit')} {configuring?'▴':'▾'}
    </button>
    <div class={["options",{expanded:configuring}]}>
    <label>{tr('Round')}
      <select id="duration" value={duration} onchange={e=>{duration=e.currentTarget.value;reset()}}>
        <option value="minute">{tr('1 minute')}</option>
        <option value="ten">{tr('10 challenges · no time limit')}</option>
      </select>
    </label>
    <label>{tr('Notes')}
      <select id="pool" value={pool} onchange={e=>{pool=e.currentTarget.value;reset()}}>
        <option value="natural">{tr('Natural notes')}</option>
        <option value="all">{tr('All notes')}</option>
        {#each Array(12) as _,i}<option value={String(i)}>{tr('Only ')}{label(i)}</option>{/each}
      </select>
    </label>
    <label>{tr('Fret range')}
      <select id="range" disabled={single} value={range} onchange={e=>{selectedRange=e.currentTarget.value;reset()}}>
        {#each ranges as r}<option value={r}>{r.replace('-','–')}</option>{/each}
      </select>
    </label>
    <label>{tr('Tuning')}
      <select id="tuning" value={tuning} onchange={e=>{tuning=e.currentTarget.value as TuningName;reset()}}>
        <option value="standard">Standard</option><option value="dropD">Drop D</option>
        <option value="halfStepDown">{tr('Half step down')}</option>
        <option value="dadgad">DADGAD</option><option value="openG">Open G</option>
      </select>
    </label>
  </div>
  {#if finished}
    <Result title={newBest?tr('New record!'):''} hits={index} errors={mistakes} detail={points+tr(' Points')}/>
  {/if}
  <section class="quest" hidden={finished}>
    <div aria-live="polite">
      <div id="number">{#if streak>1}{streak}× · {/if}{#if prefs.capo}Capo {prefs.capo} · {/if}{timed?solved+tr(' solved'):finished?tr('10 / 10 solved'):tr('Challenge ')+(index+1)+' / '+ROUND_SIZE}{saveFailed?tr(' · Could not save'):''}</div>
      <h1 id="question">{finished?(newBest?tr('New record!'):tr('Round complete!')):label(current.midi)}</h1>
      <div id="position">{finished?points+(timed?tr(' points in 60 seconds'):tr(' of 1,000 points')):stringName(current.string)+tr(' · Fret ')+range.replace('-','–')}</div>
      <div id="upcoming">{finished?'':next?tr('Up next ')+label(next.midi)+' · '+stringName(next.string):timed?'':tr('Last challenge')}</div>
    </div>
    <strong id="clock" hidden={!timed} class={{urgent:left<=10}} role="timer" aria-label={tr('Time left')}>{left===60?'1:00':'0:'+String(left).padStart(2,'0')}</strong>
    <div class="points"><strong id="points">{points}{tr(' Points')}</strong><div id="best">{tr('Record · ')}{best||'–'}</div></div>
  </section>
  <progress max={timed?60:ROUND_SIZE} value={timed?left:solved} aria-label={timed?tr('Seconds remaining'):tr('Solved')}></progress>
  <div hidden={finished} id="scroll" bind:this={scroll}>
    <NoteBoard {open} {low} {high} active={finished?-1:current.string} {marks} {choose}/>
  </div>
  <div class="actions">
    <span id="feedback" role="status" class={kind}>{message}</span>
    <button id="hint" hidden={locked} onclick={hint}>{tr('Show answer')}</button>
    <div class="finishButtons" id="roundActions" hidden={!finished}>
       {#if missed.length}<button onclick={review}>{ui('Review mistakes','Fehler üben')}</button>{/if}
      <button id="again"  onclick={reset}>{tr('Repeat')}</button>
      <button id="advance" bind:this={advance} onclick={nextRound}>{tr('Next')}</button>
      <StrumHint/>
    </div>
  </div>
  {#if audio}<p id="audio" role="status">{audio}</p>{/if}
    <details><summary>{tr('How to play')}</summary>
      <p>{tr('The thinnest string is at the top. Find the requested note on the highlighted string. Single-note exercises use all twelve frets.')}</p>
      <p>{tr('Play a single note with the microphone on, or tap a fret. The microphone checks pitch and octave. It cannot tell which string produced the same pitch.')}</p>
      <p>{tr('The timer starts when you try a note or reveal the answer. Solve as many challenges as you can in 60 seconds. The ten-note round has no time limit and a separate high score.')}</p>
      <p>{tr('Each correct note earns 100 points. Each mistake costs 25 points for that note. Revealing the answer earns zero. Changing the settings starts a new round.')}</p>
    </details>
</main>
