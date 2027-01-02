<script lang="ts">
  import {SvelteMap} from 'svelte/reactivity';
  import type {TimingMark} from '../notation/score-overlay.ts';
  import SetlistReturn from '../shared/SetlistReturn.svelte';
  import StrumHint from '../shared/StrumHint.svelte';
  import {setlistAction} from '../shell/setlist-action.ts';
  import {advanceSetlist,setlistHome} from '../progress/setlist.ts';
  import Encore from './Encore.svelte';
  import ExerciseNav from '../shared/ExerciseNav.svelte';
  import MicPrompt from '../shared/MicPrompt.svelte';
  import {prefs,recognition,ui,track,focusPlay,pauseGame,stopTracking} from '../progress/profile.ts';
  import Result from '../shared/Result.svelte';
  import EarHub from './EarHub.svelte';
  import {read as saved,save} from '../progress/profile.ts';
  const hub=location.pathname.endsWith('ear.html');
  let examLevel=$state(0),examStep=$state(0),examItems=$state.raw<Lesson[]>([]);
  let examClean=$state(true);
  let earProgress=$state.raw<Progress>({});
  let streak=$state(0);
  function log(kind:Parameters<typeof track>[1]){
    track(lesson.title,kind,(hub?'ear':'learn')+'.html?lesson='+lesson.id);
  }
  function exam(n:number){
    examLevel=n;examStep=0;examClean=true;
    examItems=n<0?grades.map(g=>g.exam[0]):levelCheck(n);
    start(examItems[0]);
  }
  function advance(){
    if($setlistAction)return advanceSetlist();
    if(examLevel){
      if(examLevel<0&&(!examClean||examStep===examItems.length-1)){
        const level=examStep;examLevel=0;
        start(grades[level].lessons[0]);return;
      }
      if(examStep===examItems.length-1)return map();
      examStep++;start(examItems[examStep]);return;
    }
    if(following)start(following);else map();
  }
  import LessonScore from './LessonScore.svelte';
  import RhythmCoach from './RhythmCoach.svelte';
  import {rhythmJump,type RhythmJump,type RhythmPlayback} from './rhythm-clock.ts';
  import SpotPractice from './SpotPractice.svelte';
  import {repairPlanner,type PracticeSpot} from './spot-practice.ts';
  import {lessonScore} from './lesson-score.ts';
  import {exampleRhythm,heldGrip,lessonMeter,pickingFinger,startingTempo,timedLesson} from './lesson-rhythm.ts';
  import {fingerNames} from '../shared/fingering.ts';
  import {onMount,tick} from 'svelte';
  import TouchBoard from '../shared/TouchBoard.svelte';
  import GripDiagram from '../shared/GripDiagram.svelte';
  import FingerKey from '../shared/FingerKey.svelte';
  import CourseMap from './CourseMap.svelte';
  import {tr} from '../i18n/i18n.ts';
  import {scheduleClick} from '../audio/count-in.ts';
  import {strumNext,resetStrum} from '../audio/strum-next.ts';
  import {stringLabel,stringName as namedString} from '../shared/string-label.ts';
  import {tuningFrame,tuningOffer} from '../audio/tuner.ts';
  import {explainSound,type Question} from './ear-drills.ts';
  import {roundPace,schedule,type Review} from '../progress/training.ts';
  import {lessonPosition,lessonRounds} from './lesson-rounds.ts';
  import {isLegato,playExample,listeningHints,listeningPause} from './listening.ts';
  import {grades,levelCheck,lessonLocation} from './lesson-map.ts';
  import {majorLessons,octave,phraseSteps} from './major-course.ts';
  import {pattern,drawPattern,markPattern} from '../scales/pattern.ts';
  import {noteName,Fretboard,GuitarListener,WaitModePractice} from 'fretted';
  import {course,type Lesson,type Progress} from './course.ts';
  import {lessonRating,maxStars,readStars,starDisplay,starRecord} from './lesson-rating.ts';
  import StarGuide from './StarGuide.svelte';
  import {autoMic,openMic,cancelMicStart,watchMic} from '../audio/microphone.ts';
  import {records,storeRecord} from '../progress/shared.ts';
  import {courseTarget} from './course-target.ts';
  import {strictMatcher} from '../drills/chord-drill.ts';
  const prefix='guitar-detect.learn.v1.';
  const progress:Progress={};
  const board=new Fretboard();

  let continueButton:HTMLButtonElement, badge:HTMLElement;
  let courseMap:ReturnType<typeof CourseMap>;
  let patternHost:HTMLElement;
  let listener=$state.raw<GuitarListener>(),judge:WaitModePractice|undefined;
  let attemptId=$state(0);
  let phase=$state<'map'|'overview'|'play'|'paused'|'result'>('map');
  const active=$derived(phase==='play');
  const preview=$derived(phase==='overview'||phase==='paused');
  $effect(()=>{focusPlay.set(active||preview)});
  let lesson=$state.raw<Lesson>(course[0]);
  let rounds=$state.raw<ReturnType<typeof lessonRounds>>([]);
  let spot=$state.raw<PracticeSpot>();
  let quiz=$state.raw<Question[]>([]);
  let which=$state(0), recognized=$state(false), rejected=$state<string[]>([]);
  let index=$state(0),roundIndex=$state(0),errors=$state(0),hints=0,firstTry=0;
  let jump=$state.raw<RhythmJump>();
  let rhythmPlayback=$state.raw<RhythmPlayback>();
  const marks=new SvelteMap<number,TimingMark>();
  const scoreHits=$derived([...marks.values()].filter(m=>m.result==='onTime').length);
  let reviewScore=$state(false);
  let touch=$state(false), earPaused=$state(false), waitingForPitch=$state(false), playingPitch=$state(false);
  let heard=$state(false), soundTitle=$state(''), quizFeedback=$state(''), feedback=$state('');
  let disposeMic:(()=>void)|undefined;
  let path=$state(''), reward=$state(''), summary=$state('');
  let rating=$state.raw<ReturnType<typeof lessonRating>>();
  let following=$state.raw<Lesson|undefined>();
  let strikeText=$state(''), strikeKind=$state('');
  let choices=$state<string[]>([]), selected=$state<Record<number,number>>({});
  let patternSteps=$state.raw<string[]>([]), scaleFrets=$state.raw<number[]>([]);
  let tipIndex=$state(0), revealed=$state(false);
  let returnY=0;
  let flagged=$state<number[]>([]);
  let planRepair=repairPlanner();
  let roundClean=true,cleanRounds=0;
  let initialBpm=$state(80),bpm=$state(80),pulse=$state(false);
  function setTempo(value:number){
    initialBpm=bpm=startingTempo(lesson,value);
    cleanRounds=0;
    save('rhythm.bpm.'+lesson.id,initialBpm);
  }
  const timed=$derived(timedLesson(lesson));
  let metronome:AudioContext|undefined;
  function togglePulse(){
    if(!pulse){
      metronome??=new AudioContext();
      void metronome.resume();
    }
    pulse=!pulse;
  }
  $effect(()=>{
    if(timed||!active||!pulse||playingPitch||$tuningOffer||ear)return;
    const context=metronome!;
    let beat=0;
    const beats=meter.meter==='6 8'?2:Number(meter.meter.split(' ')[0]);
    const timer=setInterval(()=>{
      if(!document.hidden)scheduleClick(context,context.currentTime,beat++%beats===0,prefs.clickVolume);
    },60000/bpm);
    return ()=>clearInterval(timer);
  });
  const question=$derived(quiz[which]);
  const explanation=$derived(question&&recognized
    ? explainSound(question.steps.map(step=>target(step).notes),midi=>tr(noteName(midi,{octave:false})))
    : '');
  let notationFailed=$state(false),scoreReady=$state(false);
  const ear=$derived(lesson.id.startsWith('ear'));
  const part=$derived(lessonScore(rounds.map(r=>r.lesson),board));
  const hits=$derived(part?scoreHits:rounds.reduce((sum,r)=>sum+r.lesson.steps.length,0));
  const loadingScore=$derived(active&&!!part&&!notationFailed&&!scoreReady);
  const canRepair=$derived(!examLevel&&!ear&&!lesson.recall&&!lesson.id.startsWith('gym'));
  const roundTips=$derived([...new Set(rounds.map(r=>r.lesson.tip))]);
  const barOffset=$derived(rounds.slice(0,roundIndex).reduce((n,r)=>
    n+Math.ceil(r.lesson.steps.length/lessonMeter(r.lesson).perBar),0));
  const roundStart=$derived(rounds.slice(0,roundIndex).reduce((n,r)=>n+r.lesson.steps.length,0));
  const place=$derived(lessonLocation(lesson));
  const moduleComplete=$derived(place.unit.lessons.every(l=>earProgress[l.id]));
  const hiddenNote=$derived(ear&&!quiz.length);
  const target=(step:string)=>courseTarget(step,board);
  const pairs:Record<string,string>={sound4:'A,D',open1:'A,D',chord3:'Em,Am',chord4:'Am,C',beat1:'Em,Am',open2:'E,Em'};

  function setEarPaused(paused:boolean){
    earPaused=paused;
    if(!playingPitch&&!waitingForPitch)setMessage(paused?'':tr('Play it back now'));
    listen();
  }
  function setMessage(text:string){
    if(question)quizFeedback=text;
    else feedback=text;
  }
  // Preview has its own cursor. Scoring resumes at the same target after playback.
  let previewIndex=$state<number>();
  const shown=$derived(previewIndex??index);
  let playback:AbortController|undefined;
  function cancelPlayback(){
    playback?.abort();
    playback=undefined;
    previewIndex=undefined;
    playingPitch=false;
  }
  async function demonstrate(){
    if(playingPitch){cancelPlayback();listen();return;}
    const controller=playback=new AbortController();
    playingPitch=true;judge=undefined;feedback='';
    stopTracking();
    try{
      await playExample(lesson.steps.map(step=>target(step).notes),false,controller.signal,0,exampleRhythm(lesson,bpm),i=>previewIndex=i);
    }catch{
      if(!controller.signal.aborted)feedback=ui('Audio unavailable. Try again.','Audio nicht verfügbar. Versuche es erneut.');
    }finally{
      if(playback===controller){cancelPlayback();listen();}
    }
  }
  function answer(name:string){
    if(!active||playingPitch||recognized||!heard)return;
    if(name!==question.answer){
      rejected.push(name);
      errors++;streak=0;log('miss');
      quizFeedback=tr('Not quite. Listen again.');
      return;
    }
    if(!rejected.length)firstTry++;
    recognized=true;
    feedback=tr('Correct! Now play it back.');
    show();
    listen();
  }
  const playLabel=$derived(heard||recognized?tr('Listen again'):question?tr('Listen'):tr('Play note'));
  async function replay(slower:boolean,automatic=false){
    if(playingPitch||!active)return;
    const q=quiz[which];
    const controller=playback=new AbortController();
    playingPitch=true;judge=undefined;
    try{
      const steps=q?.steps??[lesson.steps[index]];
      const pause=listeningPause(automatic,previous?target(previous).notes.length:0);
      setMessage(pause>1?ui('Mute your strings and listen for the next chord.','Dämpfe die Saiten und höre auf den nächsten Akkord.'):tr('Listening…'));
      const sound=await playExample(steps.map(step=>target(step).notes),slower,controller.signal,pause);
      if(controller.signal.aborted)return;
      soundTitle=sound??'';
      heard=true;
      if(!q)waitingForPitch=false;
      setMessage(q&&!recognized?tr('Choose the matching answer.'):earPaused?'':tr('Play it back now'));
    }catch{
      if(!controller.signal.aborted)setMessage(tr('Playback blocked. Tap “')+playLabel+'“.');
    }finally{
      if(playback===controller){
        playback=undefined;
        playingPitch=false;
        listen();
      }
    }
  }
  function read(){
    for(const l of course) progress[l.id]=readStars(records.getItem(prefix+l.id));
  }

  function selectRound(i:number){
    roundIndex=i;
    ({lesson,quiz}=rounds[i]);
    index=which=0;
    rejected=[];
    recognized=false;
  }
  function seek(step:number){
    const target=lessonPosition(rounds,step);
    if(!target||!part)return;
    if(phase==='result')start(lesson,'restart');
    if(!active)return;
    cancelPlayback();
    selectRound(target.round);
    index=target.index;
    // Keep earlier verdicts and the attempt's error count. Replaying a note
    // replaces its dot and cannot earn another hit for that same position.
    for(const i of marks.keys())if(i>=step)marks.delete(i);
    streak=cleanRounds=0;
    roundClean=target.index===0;
    feedback=strikeText=strikeKind='';
    if(timed)jump=rhythmJump(index,rhythmPlayback);
    show();
    listen();
  }
  function map(){
    cancelPlayback();
    resetStrum();
    phase='map';examLevel=0;stopTracking();
    disposeMic?.();disposeMic=undefined;
    if(location.search.includes('lesson='))history.replaceState(null,'',location.pathname);
    judge=undefined;
    read();
    courseMap.refresh(progress,lesson);earProgress={...progress};
    void tick().then(()=>window.scrollTo(0,returnY));
  }
  function overview(){
    cancelPlayback();stopTracking();
    phase=active?'paused':'overview';
    judge=undefined;
    window.scrollTo(0,0);
  }
  function begin(){
    if(lesson.id==='major4'&&!index&&choices.length===4){
      lesson={...lesson,steps:phraseSteps(choices)};
      rounds=rounds.map(r=>({...r,lesson}));
    }
    phase='play';
    show();
    listen();
  }
  function start(l:Lesson,mode:'new'|'repeat'|'restart'='new'){
    attemptId++;
    marks.clear();
    reviewScore=false;
    notationFailed=false;
    cancelPlayback();
    resetStrum();
    stopTracking();
    if(phase==='map'){
      returnY=window.scrollY;
      disposeMic=autoMic(()=>void connect(),stop);
    }
    // Keep the original questions and variations when repeating a lesson.
    planRepair=repairPlanner();roundClean=true;cleanRounds=0;spot=undefined;
    if(mode!=='restart')pulse=false;
    if(mode==='new'){
      const adaptive=hub?saved('earLevel.'+l.id,0):0;
      rounds=lessonRounds(l,examLevel?'short':hub?['short','standard','intensive'][adaptive]:courseMap.selection());
      if(hub&&adaptive<2)for(const r of rounds)for(const q of r.quiz){
        const keep=[q.answer,...q.choices.filter(c=>c!==q.answer).slice(0,adaptive+1)];
        q.choices=q.choices.filter(c=>keep.includes(c));
      }
      choices=[];
    }

    selectRound(0);
    initialBpm=bpm=startingTempo(lesson,saved<number|undefined>('rhythm.bpm.'+lesson.id,undefined));
    jump=undefined;
    errors=hints=firstTry=streak=0;
    l=lesson;
    if(!examLevel){
      const url=new URL(location.href);
      url.searchParams.set('lesson',l.id);url.hash='';
      history.replaceState(null,'',url);
    }
    rating=undefined;
    feedback=strikeText=strikeKind='';
    patternSteps=['major3','major4','major9'].includes(l.id)?majorLessons[1][2].split(' '):l.steps;
    scaleFrets=(/^(scale|bridge|major|link)/.test(l.id)||l.id==='blues1')?
      patternSteps.filter(step=>/^\d/.test(step)).map(step=>Number(step.slice(1))):[];
    const {level,number,position,unit}=lessonLocation(l);
    path=(hub?l.path:tr('Level ')+level+' · '+ui('Module','Modul')+' '+number+' · '+position+'/'+unit.lessons.length)
      +' · '+courseMap.lengthText(lesson,rounds.length);

    if(!scaleFrets.length&&!['solo3','solo4'].includes(l.id))patternSteps=[];
    else if(mode!=='restart'){overview();return;}
    begin();
    window.scrollTo(0,0);
  }
  function listen(){
    judge=undefined;
    if(timed||!active||!listener||touch||waitingForPitch||playingPitch||earPaused)return;
    const targets=lesson.steps.map((step,i)=>({...target(step),legato:isLegato(lesson,i)}));
    judge=new WaitModePractice(targets.some(t=>t.notes.length>1)?strictMatcher(listener):listener,targets,{
      ...recognition,
      onUnclear:examLevel?undefined:()=>{feedback=ui('Signal unclear · try again without penalty.','Signal unklar · versuche es ohne Abzug erneut.');strikeText='';flagged=[];}
    });
    judge.seek(index);
  }

  function show(keepGrip=false){
    earPaused=false;flagged=[];
    tipIndex=0;
    revealed=false;
    if(!keepGrip)selected={};
    quizFeedback=soundTitle='';
    heard=false;
    waitingForPitch=hiddenNote||!!question&&!recognized;
    if(waitingForPitch&&!$tuningOffer)void replay(false,true);
  }

  const rootSteps=$derived(new Set(patternSteps.length?pattern(patternSteps).cells
    .filter(c=>c.used&&c.root).map(c=>String(6-c.string)+c.fret):[]));
  const step=$derived(lesson.steps[shown]??lesson.steps[0]);
  const t=$derived(target(step)), p=$derived(t.positions[0]), single=$derived(t.notes.length===1);
  const usePattern=$derived(single&&rootSteps.size>0);
  const previous=$derived(index?lesson.steps[index-1]:rounds[roundIndex-1]?.lesson.steps.at(-1));
  const repeated=$derived(!playingPitch&&step===previous&&!lesson.recall&&!quiz.length&&!isLegato(lesson,index));
  const findString=$derived(lesson.id==='neck4');
  const frets=$derived(single&&scaleFrets.length?scaleFrets:t.positions.map(p=>p.fret));
  const meter=$derived(lessonMeter(lesson));
  const bar=$derived(Math.floor(shown/meter.perBar));
  const stroke=$derived(meter.attacks[shown%meter.perBar]);
  const held=$derived(heldGrip(lesson,shown,meter.perBar));
  const grip=$derived(held?target(held):undefined);
  const tips=$derived(listeningHints(lesson.id,p.string,p.fret));
  const stringName=(s:number)=>namedString(board.openNotes()[s],s,board.strings);
  const showString=$derived(single && !lesson.recall && !ear && !usePattern && (!p.fret || !!grip || !!stroke));
  const labelFor=(step:ReturnType<typeof target>)=>{
    const pos=step.positions[0];
    return step.notes.length===1 ? stringLabel(step.notes[0],pos.string,board.strings,pos.fret) : step.data;
  };

  const next=$derived.by(()=>{
    const boundary=quiz[which+1]?.start??lesson.steps.length;
    return shown+1<boundary?target(lesson.steps[shown+1]):
      !quiz.length && !lesson.id.startsWith('ear') && rounds[roundIndex+1]?target(rounds[roundIndex+1].lesson.steps[0]):null;
  });
  $effect(()=>{
    if(patternSteps.length)drawPattern(patternHost,patternSteps);
  });
  $effect(()=>{
    if(patternSteps.length)markPattern(patternHost,active?t.positions:[],active?next?.positions:[]);
  });
  function hint(){
    hints++;
    if(tips.length&&!earPaused)setEarPaused(true);
    if(tipIndex<tips.length)tipIndex++;
    else revealed=true;
  }
  const strokeLabel=(up:boolean)=>up?ui('↑ Upstroke','↑ Aufschlag'):ui('↓ Downstroke','↓ Abschlag');
  const pickCue=(fret:number,up:boolean)=>
    (fret?ui('Fret ','Bund ')+fret:ui('Open','Leer'))+' · '+strokeLabel(up);
  const cue=$derived.by(()=>{
    const location=tr('string ')+(6-p.string)+(p.fret?tr(' · Fret ')+p.fret:tr(' · open'))
      +(showString&&p.fret?' ('+labelFor(t)+')':'');
    let where=single?(lesson.recall?tr('string ')+(6-p.string):location):tr('Strum all strings marked with ○ or a finger');
    let first=shown,last=shown;
    if(!single && !quiz.length && !lesson.recall){
      while(first>0 && lesson.steps[first-1]===lesson.steps[shown])first--;
      while(last+1<lesson.steps.length && lesson.steps[last+1]===lesson.steps[shown])last++;
    }
    if(last>first){
      where=tr('Strum ')+(shown-first+1)+tr(' of ')+(last-first+1)+' · '+(shown===first?tr('Strum all highlighted strings'):tr('Hold the chord, mute briefly and strum again.'));
    }
    if(stroke){
      const count=Math.floor(stroke.slot/2)+1;
      where=single?pickCue(p.fret,stroke.up):strokeLabel(stroke.up)+
        ' · '+ui('Beat ','Zählzeit ')+count+(stroke.up?' &':'')+' · '+ui('Bar ','Takt ')+(bar+1);
    }
    const nextRound=shown+1===lesson.steps.length;
    const nextLabel=next&&nextRound?ui('Next round','Nächste Runde'):tr('Up next');
    let upcoming=roundIndex+1<rounds.length?tr('Next round coming up'):tr('Last note');
    let nextPosition='';
    if(next){
      upcoming=labelFor(next);
      if(shown<last)nextPosition=ui('Strum again','Noch einmal anschlagen');
      if(next.notes.length===1 && !lesson.recall){
        const pos=next.positions[0];
        upcoming=stringName(pos.string);
        if(stroke)nextPosition=pickCue(pos.fret,meter.attacks[(shown+1)%meter.perBar].up);
        else if(pos.fret)nextPosition=ui('Fret ','Bund ')+pos.fret+' ('+labelFor(next)+')';
      }
    }

    if(findString)where=stringName(p.string)+tr(' · No. ')+(6-p.string);
    if(hiddenNote){
      where=lesson.id==='ear1'?tr('Which open string?'):tr('String 1 · Which fret?');
      upcoming='';
    }
    if(lesson.id.startsWith('gym'))where+=' · '+(!isLegato(lesson,shown)?tr('Pick'):lesson.id==='gym1'?'Hammer-on':'Pull-off');
    if(grip)where+=' · '+ui('Hold '+grip.data,grip.data+' halten');
    if(lesson.picking)where+=' · '+fingerNames[pickingFinger(step).index];
    return {where:revealed?location:where,upcoming,nextLabel,nextPosition};
  });
  function strike(correct:boolean){
    if(!timed&&part)marks.set(roundStart+index,{result:correct?'onTime':'wrong'});
    strikeKind=correct?'hit':'miss';
    strikeText=tr('Strum ')+(index+1)+(correct?tr(' ✓ Correct'):tr(' ✕ Wrong'));
    if(prefs.motion&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
      badge.getAnimations().forEach(animation=>animation.cancel());
      badge.animate([{transform:'scale(.92)'},{transform:'scale(1.06)'},{transform:'scale(1)'}],240);
    }
  }
  function miss(msg:string,advance=false){
    roundClean=false;
    if(canRepair)planRepair.record(lesson,index,Math.max(bpm,initialBpm),barOffset);
    strike(false);
    errors++;streak=0;log('miss');
    if(timed)strikeText=msg;
    else feedback=msg;
    if(advance)advanceStep(touch);
  }
  function hit(manual=false){
    if(!active||playingPitch)return;
    strike(true);streak++;log('hit');
    advanceStep(manual);
  }
  function advanceStep(manual:boolean){
    index++;

    if(quiz[which+1]?.start===index){which++;recognized=false;rejected=[];}
    if(index<lesson.steps.length){
      feedback='';
      show(manual && !quiz.length && !lesson.recall && lesson.steps[index-1]===lesson.steps[index]);
      return;
    }
    if(roundIndex+1<rounds.length){
      // Introduce the full pattern at the same speed as the warm-up.
      cleanRounds=roundClean&&roundIndex+1!==lesson.warmup?.rounds?cleanRounds+1:0;
      if(cleanRounds>=2&&!ear&&!examLevel){bpm=roundPace(bpm,cleanRounds);cleanRounds=0;}
      roundClean=true;
      const previous=lesson.steps.at(-1);
      selectRound(roundIndex+1);
      feedback='';
      show(manual && !quiz.length && !lesson.recall && previous===lesson.steps[0]);
      listen();
      return;
    }
    phase='result';judge=undefined;
    spot=planRepair.suggestion();
    const full=!part||(timed?marks.size:scoreHits)===part.labels.length;
    if(examLevel<0){
      examClean=full&&errors===0&&hints===0;
      following=examClean?examItems[examStep+1]:undefined;
      summary=following?ui('Continue to the next level.','Weiter zur nächsten Stufe.'):ui('Recommended start · ','Empfohlener Einstieg · ')+grades[examStep].title;
      reward=ui('Placement','Einstufung')+' · '+(examStep+1);
      void tick().then(()=>continueButton.focus());
      return;
    }
    const matched=!timed||scoreHits>0||[...marks.values()].some(m=>m.result==='early'||m.result==='late');
    if(full&&matched)recordCompletion();
    else{
      // The clock can finish without the player. Keep the score review, but
      // leave course progress and today's setlist untouched.
      stopTracking();
      examClean=false;
      reward=full?ui('No matching attacks','Keine passenden Anschläge'):ui('Section practiced','Abschnitt geübt');
      summary=full?ui('Try again at a slower tempo.','Versuche es noch einmal mit einem langsameren Tempo.'):
        ui('Play the whole exercise to earn stars.','Spiele für Sterne die ganze Übung.');
    }
    following=examLevel?examItems[examStep+1]:hub||$setlistAction?undefined:courseMap.following(lesson,progress);
    void tick().then(()=>continueButton.focus({preventScroll:true}));
    window.scrollTo(0,0);
  }
  function recordCompletion(){
    const reviews=saved<Record<string,Review>>('reviews',{});
    reviews[lesson.id]=schedule(reviews[lesson.id],errors+hints);
    save('reviews',reviews);
    read();
    rating=lessonRating(hits,errors,hints,progress[lesson.id]);
    progress[lesson.id]=rating.best;earProgress={...progress};
    storeRecord(prefix+lesson.id,starRecord(rating.best));
    const cleanRun=errors===0&&hints===0;
    log(cleanRun?'perfect':'finish');
    if(hub)save('earLevel.'+lesson.id,Math.max(0,Math.min(2,saved('earLevel.'+lesson.id,0)+(cleanRun?1:-1))));
    if(examLevel){
      examClean=examClean&&cleanRun;
      if(examStep===examItems.length-1&&examClean)save('badge.'+examLevel,true);
    }
    summary=(quiz.length?firstTry+tr(' of ')+(quiz.length*rounds.length)+tr(' correct on the first try. '):'')+
      (rounds.length>1?rounds.length+tr(' rounds · '):'')+hints+tr(' hints.')+
      (course.every(l=>progress[l.id])?tr(' All lessons completed!'):'');
  }
  function stop(){
    resetStrum();
    cancelMicStart();listener?.stop();listener=undefined;judge=undefined;
  }
  async function connect(){
    const input=new GuitarListener({minLevelDb:prefs.threshold,deviceId:prefs.device,fretboard:board});
    try{
      if(!await openMic(input))return;
      listener=input;
      watchMic(input,stop);
      input.on('frame',frame=>{
        if(tuningFrame(frame,input)){resetStrum();return;}
        if(strumNext(frame,continueButton,listener===input && phase==='result'))return;
        if(!judge||listener!==input||touch||loadingScore)return;
        for(const event of judge.process(frame)){
          if(event.type==='hit')hit();
          if(event.type==='miss'){
            const octave=single&&event.heard.some(n=>n!==t.notes[0]&&n%12===t.notes[0]%12);
            const names=(ns:readonly number[])=>ns.map(n=>tr(noteName(n,{octave}))).join(' · ');
            const missing=event.missing;
            flagged=single?[p.string]:t.positions.filter(pos=>missing.includes(board.midiAt(pos.string,pos.fret))).map(pos=>pos.string);
            if(lesson.recall&&!revealed)miss(ui('Try again. Listen to the pitch.','Noch einmal. Achte auf die Tonhöhe.'));
            else if(single&&event.heard.length)miss(ui('Heard ','Gehört ')+names(event.heard)+ui(' · expected ',' · erwartet ')+names(t.notes));
            else if(missing.length)miss(ui('Check the highlighted notes · ','Prüfe die markierten Töne · ')+names(missing));
            else miss(tr('Mute the other strings.'));
          }
        }
      });
      listen();
    }catch{
      input.stop();touch=true;
    }
  }

  onMount(()=>{
    pauseGame.set(()=>{if(active)overview();});
    const afterTuning=tuningOffer.subscribe(open=>{
      if(!open&&active&&waitingForPitch&&!heard)void replay(false,true);
    });
    const requested=new URLSearchParams(location.search).get('lesson');
    const initial=course.find(l=>l.id===requested);
    read();courseMap.refresh(progress);earProgress={...progress};
    if(initial)start(initial);
    else if(location.hash==='#rhythm')void tick().then(()=>document.getElementById('rhythm')?.scrollIntoView());
    return ()=>{void metronome?.close();afterTuning();cancelPlayback();disposeMic?.();};
  });
</script>

<ExerciseNav title={$setlistAction?ui('Today’s setlist','Heutige Setlist'):hub?tr('Ear training'):ui('Learning path','Lernpfad')}
  back={()=> $setlistAction?location.assign(setlistHome):map()} hidden={phase==='map'}
  restart={active||phase==='paused'?()=>start(lesson,'restart'):undefined}
  paused={phase==='paused'} pause={phase==='paused'?begin:active&&!timed?$pauseGame:undefined}
  microphone={()=>{if(listener)stop();else{touch=false;void connect();}}}/>
<main class={{pageFrame:phase==='map'}}>
  <section id="map" hidden={phase!=='map'||hub}><CourseMap bind:this={courseMap} visible={phase==='map'&&!hub} {start} {exam}/></section>
  {#if hub&&phase==='map'}<EarHub {start} progress={earProgress}/>{/if}
  <section id="game" hidden={phase==='map'}>
    {#if active&&!touch&&!waitingForPitch&&!playingPitch}<MicPrompt/>{/if}
    <article class={{patternExercise:usePattern&&(active||phase==='paused')}}>
      {#if examLevel<0}<p>{ui('Placement · play each sample without mistakes or hints. Stop at the first challenge.','Einstufung · Spiele jede Probe ohne Fehler oder Tipps bis zur ersten Schwierigkeit.')} {examStep+1}/{examItems.length}</p>
      {:else if examLevel}<p>⚑ {ui('Level check','Levelprüfung')} {examLevel} · {examStep+1} / {examItems.length} {examStep===examItems.length-1?ui('· Boss performance with a two-bar intro','· Boss-Auftritt mit zwei Takten Intro'):''} · {ui('Finish without mistakes or hints for a badge.','Ohne Fehler und Tipps zum Abzeichen.')}</p>{/if}
      <small id="path">{path}</small><h1 id="title">{lesson.title}</h1>
      {#if phase!=='result'}
        <p id="tip" class={{earTip:ear,roundTips:roundTips.length>1}}>
          {#if ear}<strong>{tr('What to listen for')}</strong>{/if}
          {#if roundTips.length>1}
            {#each roundTips as tip}
              <span aria-hidden={tip!==lesson.tip}>{tip}</span>
            {/each}
          {:else}
            {lesson.tip}
          {/if}
        </p>
        {#if !hub}
          <div class="lessonTools">
            {#key lesson.id}
              <details class="coach">
                <summary>{place.unit.title} · {ui('Practice tips','Übetipps')}</summary>
                {#if usePattern&&(active||phase==='paused')}<p class="patternTip">{lesson.tip}</p>{/if}
                <p><strong>{ui('Goal','Ziel')}</strong> · {place.unit.objectives[lesson.id]}</p>
                <p>{place.unit.why}</p>
                <p>{place.unit.check}</p>
                {#if timed}
                  <p>{ui('Listen for one bar, then start on 1. Play the underlined counts. An & falls halfway between clicks. If you lose your place, keep counting and join back in on any beat.','Höre einen Takt zu, dann starte auf 1. Spiele die unterstrichenen Zählzeiten. Das & liegt genau zwischen zwei Klicks. Wenn du rauskommst, zähle weiter und steige jederzeit wieder ein.')}</p>
                {:else if part}<p>{ui('Follow the pulse in the tab. Scoring checks the notes at your own pace.','Folge dem Puls der Tabulatur. Die Bewertung prüft die Töne in deinem Tempo.')}</p>{/if}
                {#if lesson.strum||lesson.picking}<p>{ui('Check the picking hand yourself. The microphone cannot tell which finger or stroke direction you used.','Prüfe deine Anschlaghand selbst. Das Mikrofon erkennt weder den Finger noch die Schlagrichtung.')}</p>{/if}
              </details>
            {/key}
            {#if active&&!ear&&!lesson.recall&&!examLevel}
              {#if !timed}<button class="pulse" aria-pressed={pulse} onclick={togglePulse}>{pulse?'■':meter.meter==='6 8'?'♩.':'♩'} {bpm} BPM</button>{/if}
              <button id="demoLesson" disabled={loadingScore} aria-pressed={playingPitch} onclick={demonstrate}>
                {playingPitch?ui('■ Stop example','■ Beispiel stoppen'):ui('▶ Hear this round','▶ Runde anhören')}
              </button>
            {/if}
          </div>
        {/if}
      {/if}
      <div id="scalePattern" bind:this={patternHost} hidden={!preview&&!(active&&usePattern)}></div>
      <div id="overview" hidden={phase!=='overview'}>
        {#if lesson.id==='major4'&&phase==='overview'}
          <div id="phrase">
            <p>{tr('Four notes for your phrase')}</p>
            <div id="tones">
              {#each octave as tone}
                <button disabled={choices.length===4} onclick={()=>choices.push(tone)}>{target(tone).data}</button>
              {/each}
            </div>
            <p id="motif" role="status">{Array.from({length:4},(_,i)=>choices[i]?target(choices[i]).data:'＿').join('   ·   ')}</p>
            <button id="undo" disabled={!choices.length} onclick={()=>choices.pop()}>{tr('Remove last note')}</button>
          </div>
        {/if}
        <button class="primary" id="begin" disabled={lesson.id==='major4'&&choices.length!==4} onclick={begin}>
          {tr('Start exercise →')}
        </button>
      </div>
      <div id="play" hidden={!active&&phase!=='paused'} inert={phase==='paused'}>
        <progress id="bar" max={Math.max(1,rounds.reduce((n,r)=>n+r.lesson.steps.length,0))} value={roundStart+index}></progress>
        {#if timed&&(active||phase==='paused')}
          {#key attemptId}
            <RhythmCoach {lesson} {bpm} {initialBpm} {setTempo} {board} {index} {shown} {roundIndex} {jump} {listener} {touch} enableTap={()=>touch=true} active={active&&!loadingScore} {playingPitch}
              firstStep={roundStart} hasNext={roundIndex+1<rounds.length} bind:playback={rhythmPlayback}
              rewind={i=>{index=i;flagged=[];}} {hit} {miss} mark={(i,value)=>marks.set(roundStart+i,value)}/>
          {/key}
        {/if}
        <div class="strikeLine">
          <p id="counter">
            {#if previewIndex!==undefined}
              {ui('Example','Beispiel')} · {shown+1} / {lesson.steps.length}
            {:else}
              {#if streak>1}{streak}×{' · '}{/if}{rounds.length>1?tr('Round ')+(roundIndex+1)+' / '+rounds.length+' · ':''}{Math.min(index+1,lesson.steps.length)} / {lesson.steps.length} · {errors}{tr(' Mistakes')}
            {/if}
          </p>
          <strong id="strike" bind:this={badge} role="status" class={[strikeKind,{timed}]}>{previewIndex===undefined?strikeText:''}</strong>
        </div>
        {#if question}
          <section id="quiz">
            <small id="question">{tr('Challenge ')}{which+1} / {quiz.length} · {recognized?tr('Play back'):tr('Identify')}</small>
            <h2 id="ask">{recognized?question.answer:question.prompt}</h2>
            <button class="primary" id="quizPlay" title={soundTitle} disabled={playingPitch} onclick={()=>replay(false)}>{playLabel}</button>
            <button id="slow" hidden={question.steps.length===1} disabled={playingPitch} onclick={()=>replay(true)}>{tr('Listen slowly')}</button>
            {#if explanation}<p class="earExplanation">{explanation}</p>{/if}
            <p id="quizFeedback" role="status">{quizFeedback}</p>
            <div id="answers">
              {#if !recognized}
                {#each question.choices as name}
                  <button disabled={!heard||playingPitch||rejected.includes(name)} onclick={()=>answer(name)}>{name}</button>
                {/each}
              {/if}
            </div>
          </section>
        {/if}
        <div id="performance" aria-busy={loadingScore} hidden={!!question&&!recognized}>
          {#if (active||phase==='paused')&&(!question||recognized)}
            <div class={["cueGrid","lessonCues",{solo:!cue.upcoming}]}>
              <div class="cueCard current">
                <small id="prompt" aria-live="polite" class={{cueLabel:true,repeatCue:repeated&&!timed}}>
                  {playingPitch?tr('Listening…'):earPaused?tr('Try it out'):timed?ui('Follow the beat','Folge dem Takt'):repeated
                    ? (touch?(single?tr('Select again'):tr('Confirm again')):tr('Strum again now'))
                    : (touch?tr('Choose now'):tr('Play now'))}
                </small>
                <h2 id="target">{hiddenNote&&!revealed?'?':showString?stringName(p.string):labelFor(t)}</h2>
                <p id="where" class={{stringTarget:findString}} aria-live="polite">{cue.where}</p>
              </div>
              {#if cue.upcoming}
                <div class="cueCard">
                  <small class="cueLabel">{cue.nextLabel}</small>
                  <h2 id="next">{cue.upcoming}</h2>
                  {#if cue.nextPosition}<p>{cue.nextPosition}</p>{/if}
                </div>
              {/if}
            </div>
            {#if !ear&&feedback}<div role="status" id="feedback">{feedback}</div>{/if}
            {#if part&&!notationFailed}
              <div class="lessonSheet" role="group" aria-label={tr('Exercise sequence')}>
                {#if loadingScore}
                  <div class="loadingScore" role="status">{ui('Loading score…','Partitur wird geladen …')}</div>
                {/if}
                <LessonScore {part} {marks} {seek} playback={rhythmPlayback} bind:ready={scoreReady} index={roundStart+shown} follow={active&&!touch} failed={()=>notationFailed=true}/>
              </div>
            {:else if rootSteps.size||lesson.id.startsWith('caged')||(!lesson.recall&&!quiz.length&&!ear)}
              <div id="sequence" aria-label={tr('Exercise sequence')}>
                {#each lesson.steps as item,i}
                  {#if lesson.steps.length<=20||(i>=shown-3&&i<=shown+7)}
                    {let note=$derived(target(item))}
                    {let pos=$derived(note.positions[0])}
                    {let label=$derived(labelFor(note).replace(tr('C major · '),''))}
                    <span class={{current:i===shown,done:i<shown}} aria-current={i===shown?'step':undefined}>
                      <i class="stepCheck">{i<shown?'✓':''}</i>{rootSteps.has(item)?'▣ ':''}
                      {#if note.notes.length===1}
                        <b>{stringName(pos.string)}</b>{pos.fret?tr(' · Fret ')+pos.fret+' ('+label+')':''}
                      {:else}{label}{/if}
                    </span>
                  {/if}
                {/each}
              </div>
            {/if}
            <div class="panel">
              {#if lesson.recall||ear}
                <div class="listeningTools">
                  <button class="primary" id="hear" hidden={!hiddenNote} title={soundTitle} disabled={playingPitch} onclick={()=>replay(false)}>{playLabel}</button>
                  <button id="hint" hidden={!lesson.recall||revealed} onclick={hint}>
                    {!tipIndex?tr('Show hint'):tipIndex===tips.length?tr('Reveal answer'):tr('Next hint')}
                  </button>
                  <p id="listeningTip" role="status" hidden={!tipIndex||revealed}>{tips[tipIndex-1]}</p>
                  <div id="earPractice" hidden={!ear}>
                    <button id="pauseEar" class={{primary:earPaused}} onclick={()=>setEarPaused(!earPaused)}>{earPaused?tr('Resume scoring'):tr('Pause scoring')}</button>
                    <p id="pauseNote" role="status" hidden={!earPaused}>{tr('Scoring paused. Try notes on your guitar. Scoring resumes when you continue.')}</p>
                  </div>
                  {#if ear}<div role="status" id="feedback">{feedback}</div>{/if}
                </div>
              {/if}
              {#if findString&&!revealed}
                <div id="stringGuide" aria-hidden="true">
                  {#each [5,4,3,2,1,0] as s}
                    <div class={{selectedString:s===p.string}} style:--weight={(1+(5-s)*.45)+'px'}>{6-s} · {stringLabel(board.openNotes()[s],s,board.strings)}</div>
                  {/each}
                </div>
              {/if}
              {#if revealed||(!lesson.recall&&!usePattern)}
                <div id="diagram">
                  <GripDiagram {board} id="grip" name={grip?.data??labelFor(t)} positions={grip?.positions??t.positions} nearby={frets} {flagged} activeString={grip?p.string:undefined}/>
                  <p>{tr('○ open · × mute')}<br><FingerKey/></p>
                </div>
              {/if}
            </div>
            <details id="touch" bind:open={touch} ontoggle={listen}>
              <summary id="inputMode">{touch?tr('Play on screen · Collapse to use the guitar'):tr('Practice without a guitar')}</summary>
              {#if timed}
                <p>{ui('Use “Tap rhythm” above the score to practice timing without pitch recognition.','Mit „Rhythmus tippen“ über der Partitur übst du das Timing ohne Tonerkennung.')}</p>
              {:else}
                <p>{tr('Microphone scoring pauses while the fretboard is open.')}</p>
                <TouchBoard {board} task={t} {frets} wanted={findString?p.string:undefined} repeat={!!repeated}
                  blocked={playingPitch||waitingForPitch||earPaused} hit={()=>hit(true)} {miss} bind:selected/>
              {/if}
            </details>
          {/if}
        </div>
      </div>
      {#if pairs[lesson.id]}
        <a id="minute" href={'chords.html?pair='+pairs[lesson.id]+(lesson.id==='sound4'?'&anchor=1':'')}>{tr('Practice chord changes for 60 seconds →')}</a>
      {/if}
      <div id="result" hidden={phase!=='result'} role="status">
        {#if phase==='result'}
          {#if !hub&&!examLevel}
            <p class="milestone">{place.unit.title} · {moduleComplete?ui('Module complete','Modul geschafft'):
              place.unit.lessons.filter(l=>earProgress[l.id]).length+' / '+place.unit.lessons.length}</p>
            <p>{place.unit.check}</p>
          {/if}
          {#if rating}
            <Result title={starDisplay(rating.earned)+' · '+rating.percent+' %'} {hits} {errors}
              detail={ui('Personal best','Bestleistung')+' · '+rating.best+'/'+maxStars+' ★ · +'+rating.xp+' XP'}>
              <StarGuide earned={rating.earned}/>
            </Result>
          {:else}
            <Result title={reward} {hits} {errors}/>
          {/if}
          {#if spot}
            <SpotPractice {spot} {board} {listener} manual={touch} repeat={()=>start(lesson,'repeat')}/>
          {/if}
          {#if examLevel>0&&examStep===examItems.length-1}<p>{examClean?ui('🏅 Level badge earned!','🏅 Levelabzeichen verdient!'):ui('Repeat the level check for the badge.','Wiederhole die Levelprüfung für das Abzeichen.')}</p>
            <Encore level={examLevel}/>
          {/if}
        {/if}<p id="summary">{summary}</p>
        <p id="destination">{$setlistAction?.detail??(following?tr('Up next · ')+following.title:examLevel<0?grades[examStep].lessons[0].title:hub?tr('Ear training'):tr('Back to practice plan'))}</p>
        <div class="finishButtons">
          <button id="again" onclick={()=>start(lesson,'repeat')}>{tr('Repeat')}</button>
          <button id="continueLesson" bind:this={continueButton} class="primary" onclick={advance}>{$setlistAction?.label??tr('Next')}</button>
          <StrumHint/>
          <SetlistReturn/>
        </div>
        {#if phase==='result'&&part&&!notationFailed&&marks.size}
          <details bind:open={reviewScore}>
            <summary>{ui('Review notes','Noten ansehen')}</summary>
            {#if reviewScore}
              <LessonScore {part} {marks} {seek} index={-1} follow={false} failed={()=>notationFailed=true}/>
            {/if}
          </details>
        {/if}
      </div>
    </article>
  </section>
</main>
