<script lang="ts">
  import {onMount} from 'svelte';
  import NoteBoard from './NoteBoard.svelte';
  import {tr} from '../src/i18n.ts';
  import {strumNext,resetStrum} from '../src/strum-next.ts';
  import {stringLabel} from '../src/string-label.ts';
  import {tuningFrame} from '../src/tuner.ts';
  import {autoMic,openMic,cancelMicStart} from '../src/microphone.ts';
  import {records,storeRecord} from '../src/shared.ts';
  import {Fretboard,GuitarListener,WaitModePractice,noteName,pitchClassName,type TuningName} from 'fretquest';
  import {makeDeck,reward,secondsLeft,ROUND_SIZE,type Spot} from '../src/fret-quiz.ts';

  const ranges=['1-5','6-10','1-12','13-17'];
  const label=(midi:number)=>pitchClassName(midi%12).replace('#','♯');
  let mic:HTMLButtonElement, advance:HTMLButtonElement, scroll:HTMLDivElement;
  let listener:GuitarListener|undefined, judge:WaitModePractice|undefined;
  let tuning=$state<TuningName>('standard'), pool=$state('natural'), selectedRange=$state(ranges[0]);
  let duration=$state('minute');
  let timed=$derived(duration==='minute');
  let single=$derived(!['natural','all'].includes(pool));
  let range=$derived(single?'1-12':selectedRange);
  let [low,high]=$derived(range.split('-').map(Number));
  let board=$derived(new Fretboard({tuning}));
  let open=$derived(board.openNotes());
  let key=$derived(['guitar-detect.frets.v1',tuning,pool,range].join('.')+(timed?'.minute':''));
  let deck=$state.raw<Spot[]>([]);
  let index=$state(0), points=$state(0), best=$state(0), left=$state(60);
  let locked=$state(false), finished=$state(false), newBest=$state(false), saveFailed=$state(false);
  let current=$derived(deck[index]), next=$derived(deck[index+1]);
  let solved=$derived(index+Number(locked&&!finished));
  let marks=$state<Record<string,'wrong'|'correct'|'hint'>>({});
  let message=$state(''), kind=$state(''), audio=$state('');
  let errors=0,hinted=false,started:number|undefined,countdown:number|undefined,timer:number|undefined;
  const stringName=(s:number)=>tr('Saite ')+(board.strings-s)+' ('+stringLabel(open[s],s,board.strings)+')';

  function feedback(value:string,style=''){message=value;kind=style}
  function prepareJudge(){
    judge=listener&&!locked ? new WaitModePractice(listener,[{notes:[current.midi]}]) : undefined;
  }
  function ask(){
    marks={};
    locked=hinted=false;
    errors=0;
    feedback(timed && started===undefined?tr('Der erste Versuch startet die Minute. Spiele den Ton oder tippe den Bund an.'):listener?tr('Spiele den Ton oder tippe den Bund an.'):tr('Tippe den Bund an oder starte das Mikrofon.'));
    prepareJudge();
  }
  function clearTimers(){
    clearTimeout(timer);
    clearInterval(countdown);
  }
  function reset(){
    clearTimers();
    resetStrum();
    started=undefined;
    finished=newBest=saveFailed=false;
    left=60;
    listener?.setFretboard(board);
    deck=makeDeck(open,low,high,pool);
    try { best=Number(records.getItem(key))||0; } catch { best=0; }
    index=points=0;
    if(scroll) scroll.scrollLeft=0;
    ask();
  }
  function finish(){
    if(finished) return;
    if(locked) index++;
    finished=locked=true;
    clearTimers();
    judge=undefined;
    if(timed) feedback(tr('Zeit abgelaufen · ')+index+tr(' Aufgaben gelöst'),'success');
    newBest=points>best;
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
    if(locked) return false;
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
    mark(current,'correct');
    feedback(tr('Richtig! ')+noteName(current.midi,{octave:false})+tr(' · Bund ')+current.fret+' · +'+gain,'success');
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
    feedback(text,'error');
  }
  function choose(spot:Spot){
    if(locked) return;
    if(spot.string===current.string && spot.fret===current.fret) return hit();
    mark(spot,'wrong');
    miss(noteName(spot.midi,{octave:false})+(spot.string!==current.string?tr(' · Achte auf die markierte Saite.'):tr(' · Versuche einen anderen Bund.')));
  }
  function hint(){
    if(!acceptAttempt()) return;
    hinted=true;
    mark(current,'hint');
    feedback(noteName(current.midi,{octave:false})+tr(' liegt auf Bund ')+current.fret+tr('. Spiele oder tippe die Lösung.'));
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
    mic.textContent=tr('Mikrofon starten');
    mic.setAttribute('aria-pressed','false');
    audio='';
    if(!locked && !hinted) feedback(tr('Tippe den Bund an oder starte das Mikrofon.'));
  }
  async function toggleMic(){
    if(listener) return stopMic();
    mic.disabled=true;
    const input=new GuitarListener({fretboard:board});
    input.on('frame',frame=>{
      if(tuningFrame(frame)){resetStrum();return;}
      if(strumNext(frame,advance,listener===input && finished))return;
      if(listener!==input || !judge || locked) return;
      for(const event of judge.process(frame)){
        if(event.type==='hit') hit();
        if(event.type==='miss') miss(event.heard.length?tr('Gehört: ')+event.heard.map(n=>noteName(n)).join(' ')+tr('. Versuche es nochmal.'):tr('Kein klarer Ton. Schlage eine Saite einzeln an.'));
      }
    });
    input.on('error',error=>{ audio=error.message; });
    try {
      if(!await openMic(input,mic)) return;
      listener=input;
      input.setFretboard(board);
      prepareJudge();
      mic.textContent=tr('Mikrofon stoppen');
      mic.setAttribute('aria-pressed','true');
      audio=tr('Mikrofon aktiv · Geprüft werden Ton und Oktave. Die Saite ist akustisch nicht eindeutig.');
      if(!locked && !hinted) feedback(tr('Spiele den Ton oder tippe den Bund an.'));
    } catch {
      input.stop();
      audio=tr('Mikrofon nicht verfügbar. Prüfe die Browserfreigabe oder spiele per Klick weiter.');
    } finally { mic.disabled=false; }
  }
  reset();
  onMount(()=>{
    autoMic(()=>void toggleMic(),stopMic);
    return ()=>{clearTimers();stopMic()};
  });
</script>

<nav>
  <a href="./">{tr('← Hauptmenü')}</a>
  <strong>{tr('Noten finden')}</strong>
  <button id="mic" bind:this={mic} onclick={toggleMic}>{tr('Mikrofon starten')}</button>
</nav>
<main>
  <div class="options">
    <label>{tr('Runde')}
      <select id="duration" value={duration} onchange={e=>{duration=e.currentTarget.value;reset()}}>
        <option value="minute">{tr('1 Minute')}</option>
        <option value="ten">{tr('10 Aufgaben · ohne Zeitlimit')}</option>
      </select>
    </label>
    <label>{tr('Töne')}
      <select id="pool" value={pool} onchange={e=>{pool=e.currentTarget.value;reset()}}>
        <option value="natural">{tr('Stammtöne')}</option>
        <option value="all">{tr('Alle Töne')}</option>
        {#each Array(12) as _,i}<option value={String(i)}>{tr('Nur ')}{label(i)}</option>{/each}
      </select>
    </label>
    <label>{tr('Bundbereich')}
      <select id="range" disabled={single} value={range} onchange={e=>{selectedRange=e.currentTarget.value;reset()}}>
        {#each ranges as r}<option value={r}>{r.replace('-','–')}</option>{/each}
      </select>
    </label>
    <label>{tr('Stimmung')}
      <select id="tuning" value={tuning} onchange={e=>{tuning=e.currentTarget.value as TuningName;reset()}}>
        <option value="standard">Standard</option><option value="dropD">Drop D</option>
        <option value="halfStepDown">{tr('Halbton tiefer')}</option>
        <option value="dadgad">DADGAD</option><option value="openG">Open G</option>
      </select>
    </label>
    <button id="reset" onclick={reset}>{tr('Neue Runde')}</button>
  </div>
  <section class="quest">
    <div aria-live="polite">
      <div id="number">{timed?solved+tr(' gelöst'):finished?tr('10 / 10 gelöst'):tr('Aufgabe ')+(index+1)+' / '+ROUND_SIZE}{saveFailed?tr(' · Speichern nicht möglich'):''}</div>
      <h1 id="question">{finished?(newBest?tr('Neuer Rekord!'):tr('Runde geschafft!')):label(current.midi)}</h1>
      <div id="position">{finished?points+(timed?tr(' Punkte in 60 Sekunden'):tr(' von 1.000 Punkten')):stringName(current.string)+tr(' · Bund ')+range.replace('-','–')}</div>
      <div id="upcoming">{finished?'':next?tr('Danach ')+label(next.midi)+' · '+stringName(next.string):timed?'':tr('Letzte Aufgabe')}</div>
    </div>
    <strong id="clock" hidden={!timed} class={{urgent:left<=10}} role="timer" aria-label={tr('Restzeit')}>{left===60?'1:00':'0:'+String(left).padStart(2,'0')}</strong>
    <div class="points"><strong id="points">{points}{tr(' Punkte')}</strong><div id="best">{tr('Rekord · ')}{best||'–'}</div></div>
  </section>
  <progress max={timed?60:ROUND_SIZE} value={timed?left:solved} aria-label={timed?tr('Verbleibende Sekunden'):tr('Gelöste Aufgaben')}></progress>
  <div id="scroll" bind:this={scroll}>
    <NoteBoard {open} {low} {high} active={finished?-1:current.string} {marks} {choose}/>
  </div>
  <div class="actions">
    <span id="feedback" role="status" class={kind}>{message}</span>
    <button id="hint" hidden={locked} onclick={hint}>{tr('Lösung zeigen')}</button>
    <div class="finishButtons" id="roundActions" hidden={!finished}>
      <button id="again" onclick={reset}>{tr('Wiederholen')}</button>
      <button id="advance" bind:this={advance} onclick={nextRound}>{tr('Weiter')}</button>
    </div>
  </div>
  <p id="audio" role="status">{audio}</p>
    <details><summary>{tr('So geht’s')}</summary>
      <p>{tr('Die dünnste Saite liegt oben. Finde den gesuchten Ton auf der markierten Saite. B entspricht dem deutschen H. Für Übungen mit einem einzelnen Ton stehen alle zwölf Bünde zur Verfügung.')}</p>
      <p>{tr('Spiele nach dem Einschalten des Mikrofons einen einzelnen Ton oder tippe die Position an. Das Mikrofon prüft die Tonhöhe inklusive Oktave. Gleich klingende Griffe auf anderen Saiten kann es nicht unterscheiden.')}</p>
      <p>{tr('In der Minutenrunde startet die Uhr beim ersten Versuch oder beim Anzeigen der Lösung. Löse möglichst viele Aufgaben in 60 Sekunden. Die Runde mit zehn Aufgaben hat kein Zeitlimit und einen eigenen Rekord.')}</p>
      <p>{tr('Ein Treffer bringt 100 Punkte. Jeder Fehlversuch kostet 25 Punkte dieser Aufgabe. Mit eingeblendeter Lösung gibt es dafür keine Punkte. Änderungen der Auswahl starten eine neue Runde.')}</p>
    </details>
</main>
