<script lang="ts">
  import MicButton from '../shared/MicButton.svelte';
  import MicPrompt from '../shared/MicPrompt.svelte';
  import {prefs,ui,track,focusPlay,pauseGame,stopTracking} from '../../src/progress/profile.ts';
  import Result from '../shared/Result.svelte';
  import {tr} from '../../src/i18n/i18n.ts';
  import {strumNext,resetStrum} from '../../src/audio/strum-next.ts';
  import {stringLabel} from '../../src/shared/string-label.ts';
  import {tuningFrame} from '../../src/audio/tuner.ts';
  import {autoMic,openMic,cancelMicStart,watchMic} from '../../src/audio/microphone.ts';
  import {records,storeRecord} from '../../src/progress/shared.ts';
  import { Fretboard, GuitarListener, WaitModePractice, type Frame } from 'fretted';
  import { chordTarget, shapes, strictMatcher } from '../../src/drills/chord-drill.ts';
  import { clearVoices, spoiled, strumSignal } from '../../src/audio/test-signal.ts';

  import {Round,hardest,historyKey,readChanges,parsePairs,type Change} from '../../src/drills/chord-round.ts';
  import {completeBlock,finishSelection} from '../../src/progress/setlist.ts';
  import {currentSession,saveSession,sessionKey,nextBlock,runSession} from '../../src/progress/training.ts';


  import {onMount} from 'svelte';
  import GripDiagram from '../shared/GripDiagram.svelte';
  import FingerKey from '../shared/FingerKey.svelte';

  const board=new Fretboard();
  const names=[...shapes.keys()];
  let mode=$state('pair'), duration=$state('minute'), review=$state('');
  let first=$state('Em'), second=$state('C');
  let demo:HTMLButtonElement, advance:HTMLButtonElement;
  let changes=$state.raw<Change[]>([]);
  let seconds=$state(60), lit=$state(-1), gripText=$state('');
  let message=$state(''), kind=$state(''), warning=$state('');
  const query=new URLSearchParams(location.search);
  const series=parsePairs(query.get('rounds'));
  let inSeries=$state(series.length>0);
  let plan=$state(series.length?currentSession():undefined);
  let minute=$state(0);
  let previousResult=$state('');
  const pair=query.get('pair')?.split(',');
  const anchor=query.get('anchor')==='1';
  if(pair?.length===2 && pair[0]!==pair[1] && pair.every(name=>shapes.has(name))){
    first=pair[0];
    second=pair[1];
  }

  let listener:GuitarListener|undefined;
  let bus=$state.raw<GainNode>();
  let context:AudioContext|undefined;
  let judge:WaitModePractice<string>|undefined;
  let history:Change[]=[];
  try{
    history=readChanges(records.getItem(historyKey));
  }catch{ /* Start with an empty practice history. */ }


  function updateHistory(selectFirst=false){
    changes=hardest(history);
    if(selectFirst || !changes.some(c=>c.from+'/'+c.to===review)){
      review=changes.length?changes[0].from+'/'+changes[0].to:'';
    }
  }
  function remember(errors:number,hit:boolean){
    if(bus || !previousName || previousName===targets[0].data) return;
    const from=previousName,to=targets[0].data;
    let entry=history.find(c=>c.from===from&&c.to===to);
    if(!entry){entry={from,to,errors:0,hits:0};history.push(entry);}
    entry.errors+=errors;
    if(hit) entry.hits++;
    try{storeRecord(historyKey,JSON.stringify(history));}catch{warning=tr('Statistics not saved');}
  }


  // The matcher retains the live queue. Publish snapshots only on game events.
  let targets:ReturnType<typeof chordTarget>[]=[];
  let queue=$state.raw<typeof targets>([]);
  let round=new Round(true);
  let stats=$state.raw({...round});
  function publish(){
    stats={...round};
    queue=[...targets];
  }
  const repeat=$derived(mode==='single' && stats.hits>0);
  let key='',best=$state(0),previousName='',a='',b='';
  let pausedAt=$state<number>();
  function pause(){
    if(!listener||round.start===undefined||ended||pausedAt!==undefined)return;
    pausedAt=performance.now();
    silence();stopTracking();focusPlay.set(false);
  }
  function resume(){
    if(pausedAt===undefined||round.start===undefined||!listener)return;
    const delay=performance.now()-pausedAt;
    round.start+=delay;lastChange+=delay;
    pausedAt=undefined;focusPlay.set(true);
    nextBeat=listener.audioContext!.currentTime;
    timer=window.setInterval(tick,20);tick();
  }
  let ended=$state(false), audible=$state(true);
  let lastChange=0;
  let timer:number|undefined,nextBeat=0,beat=0;
  let clickNode:OscillatorNode|undefined;


  let flagged=$state<number[]>([]);
  function feedback(text:string,status=''){
    if(status!=='miss')flagged=[];
    message=text;
    kind=status;
  }
  function silence(){
    window.clearInterval(timer);
    timer=undefined;
    clickNode?.stop();
    clickNode=undefined;
    lit=-1;
  }

  function tick(){
    const now=performance.now();
    seconds=round.seconds(now);
    if(round.expired(now)){finish();return;}
    const ctx=listener?.audioContext;
    if(!ctx || round.start===undefined || ended) return;
    const time=ctx.currentTime;
    if(time<nextBeat-.025) return;
    nextBeat=Math.max(time,nextBeat);
    lit=beat%4;
    if(audible){
      const oscillator=clickNode=ctx.createOscillator(),gain=ctx.createGain();
      oscillator.frequency.value=beat%4===0?1350:950;
      gain.gain.setValueAtTime(.085,nextBeat);
      gain.gain.exponentialRampToValueAtTime(.0001,nextBeat+.045);
      oscillator.connect(gain).connect(ctx.destination);
      oscillator.start(nextBeat);
      oscillator.stop(nextBeat+.05);
    }
    beat++;
    nextBeat+=60/round.bpm;
  }

  function next(previous:string){
    let name=a;
    if(mode==='mix'){
      const choices=[...shapes.keys()].filter(n=>n!==previous);
      name=choices[Math.floor(Math.random()*choices.length)];
    }else if(mode!=='single' && previous===a) name=b;
    return chordTarget(name,board,anchor);
  }
  function leaveBlock(completed:boolean){
    if(!plan)return;
    if(completed&&!bus)completeBlock(plan.blocks[plan.pos],plan.pos);
    const next=nextBlock(plan,completed);
    if(next){
      silence();
      judge=undefined;
      runSession(next);
    }
  }
  function exitSeries(){
    if(plan)sessionStorage.removeItem(sessionKey);
    plan=undefined;
    inSeries=false;
    window.history.replaceState(null,'','chords.html?pair='+first+','+second);
    reset();
  }
  function reset(){
    if(inSeries){
      mode='pair';
      duration='minute';
      [first,second]=series[minute];
    }
    pausedAt=undefined;focusPlay.set(false);stopTracking();
    silence();
    warning='';
    round=new Round(duration==='minute');
    ended=false;
    previousName='';
    lastChange=0;
    beat=0;
    const reviewMode=mode==='review';
    if(second===first) second=first==='C'?'Em':'C';
    [a,b]=reviewMode?review.split('/'):[first,second];

    targets=a?[chordTarget(a,board,anchor),next(a)]:[];
    key=['guitar-detect.chords.v1.minute',mode,a,['pair','review'].includes(mode)?b:''].join('.');
    try{best=Number(records.getItem(key))||0;}catch{best=0;}
    judge=listener && a?new WaitModePractice(strictMatcher(listener),targets,round.timed?{}:{onUnclear:()=>feedback(ui('Unclear chord · try again','Akkord unklar · erneut spielen'))}):undefined;
    feedback(a&&listener?tr('Play the chord ')+a+tr(' to start.'):'');
    publish();
    tick();
  }
  function log(kind:Parameters<typeof track>[1]){
    if(!bus)track(tr('Practice chords')+' · '+a+(mode==='single'?'':' → '+(mode==='mix'?'?':b)),kind,
      'chords.html?'+new URLSearchParams({pair:a+','+b,mode,duration}));
  }
  function finish(){
    if(ended) return;
    silence();
    ended=true;
    focusPlay.set(false);
    if(round.hits)log(round.errors?'finish':'perfect');
    updateHistory();
    judge=undefined;
    let result=tr('Time up · ')+round.score+tr(' Points · ')+round.errors+tr(' Mistakes');
    if(round.hits>1 && mode!=="single") result+=" · Ø "+((lastChange-round.start!)/1000/(round.hits-1)).toFixed(2).replace(".",",")+tr(" s per change");
    if(!bus && round.timed && round.score>best){
      try{
        storeRecord(key,String(round.score));
        best=round.score;
        result+=tr(' · New record!');
      }catch{result+=tr(' · Could not save');}
    }
    if(inSeries){
      previousResult=a+' ↔ '+b+' · '+result;
      if(minute+1<series.length){
        minute++;
        if(plan){
          plan.left=(series.length-minute)*60;
          saveSession(plan);
        }
        reset();
        return;
      }
      if(plan){
        leaveBlock(true);
        return;
      }
      if(!bus&&round.hits)finishSelection('chords.html'+location.search);
      inSeries=false;
    }
    feedback(result,'hit');
    publish();
  }
  function processFrame(frame:Frame){
    if(tuningFrame(frame)){resetStrum();return;}
    if(strumNext(frame,advance,ended && !bus))return;
    if(!judge || ended || pausedAt!==undefined) return;
    if(inSeries&&(document.hidden||document.querySelector('dialog[open]')))return;
    if(round.expired(performance.now())){tick();return;}
    for(const event of judge.process(frame)){
      if(event.type==='miss'){
        round.miss();log('miss');
        remember(1,false);
        const task=targets[0];
        const missing=task.positions.filter((_,i)=>event.missing.includes(task.notes[i]));
        flagged=missing.map(p=>p.string);
        const help=missing.map(p=>tr('string ')+(board.strings-p.string)+' ('+stringLabel(board.midiAt(p.string,p.fret),p.string,board.strings,p.fret)+')');
        feedback(task.data+tr(' again · ')+(help.length?tr('Check ')+help.join(', '):tr('Mute the other strings.')),'miss');
      }else if(event.type==='hit'){
        const hit=round.hit(performance.now(),event.attempts);
        if(!hit){tick();return;}
        remember(hit.extra,true);log('hit');focusPlay.set(true);
        lastChange=performance.now();
        previousName=targets[0].data;
        targets.shift();
        targets.push(next(targets[0].data));
        judge.seek(0);
        if(round.hits===1){
          nextBeat=listener!.audioContext!.currentTime;
          timer=window.setInterval(tick,20);
          tick();
        }
        feedback(previousName+tr(' correct! ')+(round.hits===1?tr('Let’s go!'):round.timed?'+'+hit.gain:''),'hit');
      }
      publish();
    }
  }

  function stop(){
    resetStrum();
    cancelMicStart();
    silence();
    listener?.stop();
    listener=undefined;
    judge=undefined;
    clearVoices();
    void context?.close();
    context=undefined;
    bus=undefined;
    demo.textContent=tr('Start test signal');

  }

  async function start(test:boolean){
    if(listener && !!bus===test){
      stop();
      reset();
      return;
    }
    stop();
    demo.disabled=test;
    feedback(test?tr('Preparing input…'):'');
    try {
      if(test){
        context=new AudioContext();
        bus=context.createGain();
        bus.connect(context.destination);
      }
      const input=new GuitarListener({minLevelDb:prefs.threshold,deviceId:prefs.device,fretboard:board,source:bus});
      input.on('frame',processFrame);
      input.on('error',error=>feedback(error.message,'miss'));
      if(test) await input.start();
      else {
        if(!await openMic(input))return;
        watchMic(input,()=>{stop();reset();});
      }
      listener=input;
      demo.textContent=test?tr('Stop test signal'):tr('Start test signal');

      reset();
    } catch {
      stop();
      reset();
      feedback(test?tr('Could not start the test signal.'):tr('Microphone unavailable. Check your browser permissions.'),'miss');
    } finally { demo.disabled=false; }
  }

  function simulate(wrong:boolean){
    const notes=judge?.current?.notes;
    if(context && bus && notes) strumSignal(context,bus,wrong?spoiled(notes):notes);
  }

  function advanceRound(){
    const choices=mode==='review'?changes.map(c=>c.from+'/'+c.to):
      mode==='pair'?names.filter(n=>n!==first):names;
    const current=mode==='review'?review:mode==='pair'?second:first;
    const choice=choices[(choices.indexOf(current)+1)%choices.length];
    if(mode==='review')review=choice;
    else if(mode==='pair')second=choice;
    else first=choice;
    reset();
  }
  onMount(()=>{
    pauseGame.set(pause);
    if(plan)minute=Math.max(0,Math.min(series.length-1,series.length-Math.ceil(plan.left/60)));
    if(query.get('duration')==='free')duration='free';
    if(['mix','review','single'].includes(query.get('mode')??''))mode=query.get('mode')!;
    updateHistory();
    if(mode==='review'&&pair&&changes.some(c=>c.from===first&&c.to===second))review=first+'/'+second;
    reset();
    return autoMic(()=>void start(false),stop);
  });
  let configuring=$state(false);
</script>

<svelte:window onpageshow={e=>{if(e.persisted){if(inSeries)plan=currentSession();reset();}}}/>
<svelte:document onvisibilitychange={()=>{if(inSeries&&document.hidden)pause()}}/>
<nav><strong>{tr("Practice chords")}</strong>
{#if stats.hits&&!ended}<button onclick={()=>pausedAt===undefined?pause():resume()} aria-label={pausedAt===undefined?tr('Pause'):tr('Play')}>{pausedAt===undefined?'Ⅱ':'▶'}</button>{/if}<MicButton toggle={()=>start(false)}/></nav>
  <main>
    {#if !bus&&!ended}<MicPrompt required/>{/if}
    {#if pausedAt!==undefined}<button class="resumeGame" onclick={resume}>▶ {ui('Resume','Fortsetzen')}</button>{/if}
    {#if inSeries}
      <section class="series" aria-live="polite">
        <div class="seriesTop">
          <strong>{plan?(plan.pos+1)+'/'+plan.blocks.length+' · ':''}{tr('Chord changes')} · {tr('Round')} {minute+1}/{series.length}</strong>
          <div>
            {#if plan}<button onclick={()=>leaveBlock(false)}>{ui('Skip block','Block überspringen')} ›</button>{/if}
            <button onclick={exitSeries}>{plan?ui('End plan','Plan beenden'):ui('End series','Serie beenden')}</button>
          </div>
        </div>
        <ol>
          {#each series as change,i}
            <li aria-current={i===minute?'step':undefined}>{i<minute?'✓ ':''}{change.join(' ↔ ')}</li>
          {/each}
        </ol>
        {#if previousResult&&!stats.hits}<small>{previousResult}</small>{/if}
      </section>
    {:else}
    <button class="roundSetup" aria-expanded={configuring} onclick={()=>configuring=!configuring}>
      {ui('Round settings','Rundeneinstellungen')} · {duration==='minute'?'1:00':tr('Endless')} {configuring?'▴':'▾'}
    </button>
    <div class={["options",{expanded:configuring}]}>
      <label>{tr("Round")}<select id="duration" value={duration} onchange={e=>{duration=e.currentTarget.value; reset();}}><option value="minute">{tr("1 minute · high score")}</option><option value="free">{tr("Endless · unscored")}</option></select></label>
      <label>{tr("Exercise")}<select id="mode" value={mode} onchange={e=>{mode=e.currentTarget.value; if(mode==='review')updateHistory(true); reset();}}>
        <option value="pair">{tr("Chord changes")}</option>
        <option value="review">{tr("Review changes")}</option>
        <option value="single">{tr("Single chord")}</option>
        <option value="mix">{tr("Random changes")}</option>
      </select></label>
      <label id="startLabel" hidden={mode==='review'}>{tr("Starting chord")}<select id="first" value={first} onchange={e=>{first=e.currentTarget.value; reset();}}>{#each names as name}<option value={name}>{name}</option>{/each}</select></label>
      <label id="pair" hidden={mode!=='pair'}>{tr("Change to")}<select id="second" value={second} onchange={e=>{second=e.currentTarget.value; reset();}}>{#each names as name}<option value={name} disabled={name===first}>{name}</option>{/each}</select></label>
      <label id="reviewLabel" hidden={mode!=='review'}>{tr("Tricky changes")}<select id="review" value={review} onchange={e=>{review=e.currentTarget.value; reset();}} onfocus={()=>updateHistory()}>{#each changes as c}<option value={c.from+'/'+c.to}>{c.from} → {c.to} · {c.errors}{tr(' Mistakes · ')}{c.hits}{tr(' correct')}</option>{/each}</select></label>
      <button id="reset" onclick={reset}>{tr("New round")}</button>
    </div>

    {/if}
    <p id="empty" hidden={!!queue.length}>{tr('Play a chord change with the microphone first. Changes with the most mistakes will appear first.')}</p>
    <div class={["tempo",{pulse:lit>=0&&lit%2===0}]}>
      <strong id="clock" class={{warn:stats.timed && seconds<=10}}>{Math.floor(seconds/60)}:{String(seconds%60).padStart(2,'0')}</strong>
      <button id="click" aria-pressed={audible} onclick={()=>audible=!audible}>{audible?tr('Metronome on'):tr('Metronome off')}</button>
      <strong id="bpm">{stats.bpm} BPM</strong>
      <div id="beats" aria-hidden="true">{#each [0,1,2,3] as i}<i class={{lit:lit===i}}></i>{/each}</div>
      <span id="boost">{warning || (stats.bpm===150?tr('Top tempo'):(4-stats.streak%4)+tr(' perfect changes until +5 BPM'))}</span>
    </div>
    <div class="score">
      <strong id="progress">{bus?'Test · ':''}{Math.max(0,stats.hits-1)}{mode==='single'?tr(' Hits'):tr(' Changes')}</strong>
      <span id="points">{stats.timed?stats.score+tr(' Points'):tr('Endless')}{tr(' · Streak ')}{stats.streak}</span>
      <span id="best">{stats.timed?tr('Record · ')+(best || '–'):''}</span>
    </div>
    <progress id="bar" hidden={!stats.timed} max="60" value={60-seconds} aria-label={tr('Round progress')}></progress>
    <section id="stage" hidden={ended||!queue.length}>
      {#each queue as task,i}
        <article id={i?'preview':'current'}>
          <h2 id={i?undefined:'chordCue'} class={{repeatCue:!i&&repeat}}>{i?tr('Up next'):repeat?tr('Strum again on the beat · ')+(stats.hits+1):tr('Form this chord')}</h2>
          <h1 id={i?'next':'now'}>{task.data}</h1>
          {#if i}
            <GripDiagram {board} id="following" name={task.data} positions={task.positions}/>
          {:else}
            <GripDiagram {board} id="diagram" {flagged} name={task.data} positions={task.positions} bind:description={gripText}/>
          {/if}
        </article>
      {/each}
    </section>
    <div id="feedback" role="status" class={kind}>{message}</div>
    {#if ended}<Result hits={stats.hits} errors={stats.errors} detail={stats.score+tr(' Points')+' · '+stats.bpm+' BPM'}/>{/if}
    <div class="finishButtons"  id="roundActions" hidden={!ended}>
      {#if changes.some(c=>c.errors)}<button onclick={()=>{mode='review';updateHistory(true);reset()}}>{ui('Review mistakes','Fehler üben')}</button>{/if}
      <button id="again"  onclick={reset}>{tr('Repeat')}</button>
      <button id="advance" bind:this={advance} onclick={advanceRound}>{tr('Next')}</button>
    </div>
    <p class="key"><FingerKey/><br>{tr('○ open · × mute · The same number on several strings indicates a barre.')}</p>
    <details><summary>{tr("Rules and fingering")}</summary>
      <p>{tr("Use standard tuning without a capo. The low E string is at the bottom. Strum the chord once and let it ring briefly. Mute the strings between chords. The app checks pitches. Fingerings are suggestions.")}</p>
      <p id="gripText">{ended||!queue.length?"":gripText}</p>
      <p>{tr("Your first correct chord starts the clock and metronome. Play one chord per click. Only chords are scored. After four correct chords in a row the tempo increases by 5 BPM, up to 150 BPM. Use headphones to keep the click out of the microphone.")}</p>
      <p>{tr("Each further correct chord earns up to 100 points. Each mistake costs 25 points. High scores require a full minute with the microphone. Endless rounds count towards your chord change statistics.")}</p>
      <p>{tr("Review starts with the direction you missed most often. Alternate between that change and the reverse.")}</p>
    </details>
    <details><summary>{tr("Debug and test signal")}</summary>
      <p>{tr("Simulated strums test note detection without affecting records. Changing the input starts a new round.")}</p>
      <button id="demo" bind:this={demo} onclick={()=>start(true)}>{tr("Start test signal")}</button>
      <button id="right" onclick={()=>simulate(false)} hidden={!bus}>{tr("Play correctly")}</button>
      <button id="wrong" onclick={()=>simulate(true)} hidden={!bus}>{tr("Play incorrectly")}</button>
    </details>
  </main>
