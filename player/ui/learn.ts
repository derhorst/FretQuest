import {mount,flushSync} from 'svelte';
import CourseMap from './CourseMap.svelte';
import {tr} from '../src/i18n.ts';
import {strumNext,resetStrum} from '../src/strum-next.ts';
import {stringLabel} from '../src/string-label.ts';
import {tuningFrame} from '../src/tuner.ts';
import type {Question} from '../src/ear-drills.ts';
import {lessonRounds} from '../src/lesson-rounds.ts';
import {isLegato,playExample,listeningHints} from '../src/listening.ts';
import {grades} from '../src/lesson-map.ts';
import {majorLessons,octave,phraseSteps} from '../src/major-course.ts';
import {drawPattern,markPattern} from '../src/pattern.ts';
import {Fretboard,GuitarListener,WaitModePractice} from 'fretquest';
import {course,award,stars,played,clean,type Lesson,type Progress} from '../src/course.ts';
import {autoMic,openMic,cancelMicStart} from '../src/microphone.ts';
import {initRecords,records,storeRecord} from '../src/shared.ts';
import {courseTarget,firstFret} from '../src/course-target.ts';
import {strictMatcher} from '../src/chord-drill.ts';
import {drawGrip} from '../src/grip.ts';
import {$} from '../src/dom.ts';

await initRecords();
const prefix='guitar-detect.learn.v1.';
const progress:Progress={};
const board=new Fretboard();
const mic=$<HTMLButtonElement>('mic'), touch=$<HTMLDetailsElement>('touch');
let listener:GuitarListener|undefined,judge:WaitModePractice|undefined;
let lesson:Lesson,index=0,errors=0,hints=0,byHand=false,active=false;
const hear=$<HTMLButtonElement>('hear');
let waitingForPitch=false,playingPitch=false;
let earPaused=false;
function setEarPaused(paused:boolean){
  earPaused=paused;
  $('pauseNote').hidden=!paused;
  $('pauseEar').textContent=paused?tr('Wertung fortsetzen'):tr('Wertung pausieren');
  $('pauseEar').classList.toggle('primary',paused);
  $('board').inert=$('check').inert=paused;
  if(!playingPitch && !waitingForPitch && lesson.id.startsWith('ear')){
    const feedback=$(quiz.length?'quizFeedback':'feedback');
    feedback.textContent=paused?'':tr('Jetzt nachspielen');
  }
  listen();
}
$('pauseEar').onclick=()=>setEarPaused(!earPaused);
let playback:AbortController|undefined;
function cancelPlayback(){
  playback?.abort();
  playback=undefined;
  playingPitch=false;
  hear.disabled=quizPlay.disabled=slow.disabled=false;
}
hear.onclick=()=>void replay(false);
let quiz:Question[]=[],which=0,recognized=false,wrongAnswers=0,firstTry=0;
const quizPlay=$<HTMLButtonElement>('quizPlay'),slow=$<HTMLButtonElement>('slow');
function quizView(){
  const q=quiz[which];
  $('quiz').hidden=!q;
  $('performance').hidden=!!q&&!recognized;
  if(!q)return;
  $('question').textContent=tr('Aufgabe ')+(which+1)+' / '+quiz.length+' · '+(recognized?tr('Nachspielen'):tr('Erkennen'));
  $('ask').textContent=recognized?q.answer:q.prompt;
  $('answers').replaceChildren();
  $('quizFeedback').textContent='';
  slow.hidden=q.steps.length===1;
  quizPlay.textContent=recognized?tr('Noch einmal hören'):tr('Anhören');
  if(recognized)return;
  waitingForPitch=true;judge=undefined;
  for(const name of q.choices){
    const option=button($('answers'),name,()=>{
      if(playingPitch||recognized||!active||q!==quiz[which])return;
      if(name!==q.answer){
        wrongAnswers++;errors++;option.disabled=true;
        $('quizFeedback').textContent=tr('Noch nicht richtig. Hör noch einmal hin.');
        updateCounter();
        return;
      }
      if(!wrongAnswers)firstTry++;
      recognized=true;waitingForPitch=false;
      $('feedback').textContent=tr('Richtig erkannt! Jetzt nachspielen.');
      show();listen();
    });
    option.disabled=true;
  }
}
async function replay(slower:boolean,automatic=false){
  if(playingPitch||!active)return;
  const q=quiz[which];
  const feedback=$(q?'quizFeedback':'feedback');
  const controller=playback=new AbortController();
  playingPitch=true;judge=undefined;
  hear.disabled=quizPlay.disabled=slow.disabled=true;
  feedback.textContent=tr('Zuhören …');
  try{
    const steps=q?.steps??[lesson.steps[index]];
    const pause=automatic && (roundIndex>0 || index>0) ? .45 : 0;
    const sound=await playExample(steps.map(step=>target(step).notes),slower,controller.signal,pause);
    if(controller.signal.aborted)return;
    (q?quizPlay:hear).title=sound??'';
    if(q){
      if(!recognized&&quizPlay.textContent===tr('Anhören')){
        for(const b of $('answers').querySelectorAll('button'))b.disabled=false;
      }
      quizPlay.textContent=tr('Noch einmal hören');
    }else{
      waitingForPitch=false;
      hear.textContent=tr('Noch einmal hören');
    }
    feedback.textContent=q&&!recognized?tr('Wähle die passende Antwort.'):earPaused?'':tr('Jetzt nachspielen');
  }catch{
    if(!controller.signal.aborted)feedback.textContent=tr('Wiedergabe blockiert. Tippe auf „')+(q?quizPlay:hear).textContent+'“.';
  }finally{
    if(playback===controller){
      playback=undefined;
      playingPitch=false;
      hear.disabled=quizPlay.disabled=slow.disabled=false;
      listen();
    }
  }
}
quizPlay.onclick=()=>void replay(false);
slow.onclick=()=>void replay(true);
let selected=new Map<number,number>();
const target=(step:string)=>courseTarget(step,board);
let scaleFrets:number[]=[];
function button(parent:HTMLElement,label:string,click:()=>void){
  const b=document.createElement('button');
  b.textContent=label;b.onclick=click;parent.append(b);return b;
}
function read(){
  for(const l of course) progress[l.id]=Number(records.getItem(prefix+l.id))&7;
}
let rounds:ReturnType<typeof lessonRounds>=[],roundIndex=0;
function selectRound(i:number){
  roundIndex=i;
  ({lesson,quiz}=rounds[i]);
  index=which=wrongAnswers=0;
  recognized=false;
}
function updateCounter(){
  const prefix=rounds.length>1?tr('Runde ')+(roundIndex+1)+' / '+rounds.length+' · ':'';
  $('counter').textContent=prefix+(index+1)+' / '+lesson.steps.length+' · '+errors+tr(' Fehler');
}
let returnY=0;
const courseMap=mount(CourseMap,{target:$('map'),props:{start}});
function map(){
  cancelPlayback();
  if(earPaused)setEarPaused(false);
  read();
  active=false;judge=undefined;
  $('map').hidden=false;$('game').hidden=true;
  flushSync(()=>courseMap.refresh(progress));
  window.scrollTo(0,returnY);
}
let rootSteps=new Set<string>();
const begin=$<HTMLButtonElement>('begin');
function setupPhrase(){
  const choices:string[]=[];
  const tones=$('tones');
  tones.replaceChildren();
  function update(){
    $('motif').textContent=Array.from({length:4},(_,i)=>choices[i]?target(choices[i]).data:'＿').join('   ·   ');
    begin.disabled=choices.length!==4;
    for(const b of tones.querySelectorAll('button'))b.disabled=choices.length===4;
    $<HTMLButtonElement>('undo').disabled=!choices.length;
    if(choices.length===4){
      lesson={...lesson,steps:phraseSteps(choices)};
      for(const round of rounds)round.lesson=lesson;
    }
  }
  for(const step of octave)button(tones,target(step).data,()=>{choices.push(step);update();});
  $('undo').onclick=()=>{choices.pop();update();};
  update();
}
function overview(){
  $('phrase').hidden=lesson.id!=='major4'||index>0;
  $('scalePattern').hidden=false;
  markPattern($('scalePattern'));
  active=false;judge=undefined;
  $('play').hidden=true;$('overview').hidden=false;
  $('begin').textContent=index?tr('Weiter üben →'):tr('Übung starten →');
  window.scrollTo(0,0);
}
$('reviewPattern').onclick=overview;
$('begin').onclick=()=>{
  $('overview').hidden=true;$('play').hidden=false;
  active=true;show();listen();
};
function start(l:Lesson,repeat=false){
  cancelPlayback();
  if(!$('map').hidden)returnY=window.scrollY;
  const patternSteps=['major3','major4','major9'].includes(l.id)?majorLessons[1][2].split(' '):l.steps;
  scaleFrets=(/^(scale|bridge|major)/.test(l.id)||l.id==='blues1')?
    patternSteps.filter(step=>/^\d/.test(step)).map(step=>Number(step.slice(1))):[];
  if(!repeat)rounds=lessonRounds(l,courseMap.selection());
  selectRound(0);
  firstTry=0;
  const pairs:Record<string,string>={sound4:'A,D',open1:'A,D',chord3:'Em,Am',chord4:'Am,C',beat1:'Em,Am',open2:'E,Em'};
  const minute=$<HTMLAnchorElement>('minute');
  minute.hidden=!pairs[l.id];
  if(!minute.hidden)minute.href='chords.html?pair='+pairs[l.id]+(l.id==='sound4'?'&anchor=1':'');
  index=errors=hints=0;byHand=false;active=true;
  $('map').hidden=$('result').hidden=true;
  $('game').hidden=$('play').hidden=false;
  $('path').textContent=tr('Stufe ')+(grades.findIndex(g=>g.lessons.some(x=>x.id===l.id))+1)+' · '+l.path+' · '+courseMap.lengthText(l);
  $('title').textContent=l.title;$('tip').textContent=l.tip;
  $('feedback').textContent='';
  $('strike').textContent=$('strike').className='';
  begin.disabled=false;
  if(l.id==='major4'&&!repeat)setupPhrase();
  const hasPattern=!!scaleFrets.length||['solo3','solo4'].includes(l.id);
  $('scalePattern').hidden=$('reviewPattern').hidden=!hasPattern;
  $('overview').hidden=true;
  rootSteps.clear();
  if(hasPattern){
    const scalePositions=drawPattern($('scalePattern'),patternSteps);
    for(const c of scalePositions)if(c.root)rootSteps.add(String(6-c.string)+c.fret);
    overview();return;
  }
  show();listen();window.scrollTo(0,0);
}
function updatePrompt(){
  if(!lesson || index>=lesson.steps.length)return;
  const step=lesson.steps[index];
  const previous=index?lesson.steps[index-1]:rounds[roundIndex-1]?.lesson.steps.at(-1);
  const repeated=step===previous && !lesson.recall && !quiz.length && !isLegato(lesson,index);
  const prompt=$('prompt');
  prompt.classList.toggle('repeatCue',repeated);
  prompt.textContent=earPaused?tr('Frei ausprobieren'):repeated
    ? (touch.open?($('check').hidden?tr('Noch einmal auswählen'):tr('Noch einmal bestätigen')):tr('Jetzt erneut anschlagen'))
    : (touch.open?tr('Jetzt auswählen'):tr('Jetzt spielen'));
  if(repeated && touch.open && !$('check').hidden) $('check').textContent=step+tr(' erneut bestätigen');
  else $('check').textContent=tr('Griff prüfen');
}
function listen(){
  judge=undefined;
  updatePrompt();
  if(!active||!listener||touch.open||waitingForPitch||playingPitch||earPaused)return;
  const targets=lesson.steps.map((step,i)=>({...target(step),legato:isLegato(lesson,i)}));
  judge=new WaitModePractice(targets.some(t=>t.notes.length>1)?strictMatcher(listener):listener,targets);
  judge.seek(index);
}
function show(keepGrip=false){
  if(earPaused)setEarPaused(false);
  $('earPractice').hidden=!lesson.id.startsWith('ear');
  const t=target(lesson.steps[index]),p=t.positions[0],single=t.notes.length===1;
  const usePattern=single && rootSteps.size>0;
  $('scalePattern').hidden=!usePattern;

  updateCounter();
  const bar=$<HTMLProgressElement>('bar');bar.max=rounds.length*lesson.steps.length;bar.value=roundIndex*lesson.steps.length+index;
  quizView();
  if(quiz.length&&!recognized){
    void replay(false,true);
    return;
  }
  const labelFor=(step:ReturnType<typeof target>)=>{
    const pos=step.positions[0];
    return step.notes.length===1 ? stringLabel(step.notes[0],pos.string,board.strings,pos.fret) : step.data;
  };
  const label=labelFor(t);
  $('target').textContent=label;
  $('where').textContent=single?tr('Saite ')+(6-p.string)+(lesson.recall?'':p.fret?tr(' · Bund ')+p.fret:tr(' · leer')):tr('Alle mit ○ oder Finger markierten Saiten anschlagen');
  const boundary=quiz[which+1]?.start??lesson.steps.length;
  const next=index+1<boundary?target(lesson.steps[index+1]):
    !quiz.length && !lesson.id.startsWith('ear') && rounds[roundIndex+1]?target(rounds[roundIndex+1].lesson.steps[0]):null;
  if(usePattern)markPattern($('scalePattern'),t.positions,next?.positions);
  let first=index,last=index;
  if(!single && !quiz.length && !lesson.recall){
    while(first>0 && lesson.steps[first-1]===lesson.steps[index])first--;
    while(last+1<lesson.steps.length && lesson.steps[last+1]===lesson.steps[index])last++;
  }
  if(last>first){
    $('where').textContent=tr('Anschlag ')+(index-first+1)+tr(' von ')+(last-first+1)+' · '+(index===first?tr('Alle markierten Saiten anschlagen'):tr('Griff halten, kurz abdämpfen und erneut anschlagen.'));
  }
  const stringName=(s:number)=>stringLabel(board.openNotes()[s],s,board.strings)+tr(' Saite');
  let upcoming=roundIndex+1<rounds.length?tr('Danach nächste Runde'):tr('Letzter Anschlag');
  if(next){
    upcoming=tr('Danach ')+(index<last?tr('noch einmal '):'')+labelFor(next);
    if(next.notes.length===1 && !lesson.recall){
      const pos=next.positions[0];
      upcoming=tr('Danach ')+stringName(pos.string)+(pos.fret?tr(' · Bund ')+pos.fret+' ('+labelFor(next)+')':'');
    }
  }
  if(next && index+1===lesson.steps.length)upcoming=upcoming.replace(tr('Danach '),tr('Nächste Runde · '));
  $('next').textContent=upcoming;
  const findString=lesson.id==='neck4';
  $('diagram').hidden=!!lesson.recall || usePattern;
  $('stringGuide').hidden=!findString;
  $('where').classList.toggle('stringTarget',findString);
  if(findString){
    $('where').textContent=stringName(p.string)+tr(' · Nr. ')+(6-p.string);
    const guide=$('stringGuide');
    guide.replaceChildren();
    for(let s=5;s>=0;s--){
      const row=document.createElement('div');
      row.classList.toggle('selectedString',s===p.string);
      row.style.setProperty('--weight',(1+(5-s)*.45)+'px');
      row.textContent=(6-s)+' · '+stringLabel(board.openNotes()[s],s,board.strings);
      guide.append(row);
    }
  }
  $('hint').hidden=!lesson.recall;
  waitingForPitch=!quiz.length&&lesson.id.startsWith('ear');
  hear.hidden=!waitingForPitch;
  if(waitingForPitch){
    judge=undefined;
    hear.textContent=tr('Ton anhören');
    $('target').textContent='?';
    $('where').textContent=lesson.id==='ear1'?tr('Welche leere Saite?'):tr('Saite 1 · Welcher Bund?');
    $('next').textContent='';
    void replay(false,true);
  }
  if(lesson.id.startsWith('gym'))$('where').textContent+=' · '+(!isLegato(lesson,index)?tr('Anschlagen'):lesson.id==='gym1'?'Hammer-on':'Pull-off');
  const tips=listeningHints(lesson.id,p.string,p.fret);
  const hint=$('hint');
  let tipIndex=0;
  hint.textContent=tr('Tipp anzeigen');
  $('listeningTip').hidden=true;
  hint.onclick=()=>{
    hints++;
    if(tips.length && !earPaused)setEarPaused(true);
    if(tipIndex<tips.length){
      $('listeningTip').textContent=tips[tipIndex++];
      $('listeningTip').hidden=false;
      hint.textContent=tipIndex===tips.length?tr('Lösung anzeigen'):tr('Nächster Tipp');
      return;
    }
    $('listeningTip').hidden=$('stringGuide').hidden=hint.hidden=true;
    $('target').textContent=label;
    $('diagram').hidden=false;
    $('where').textContent=tr('Saite ')+(6-p.string)+(p.fret?tr(' · Bund ')+p.fret:tr(' · leer'));
  };
  const frets=single&&scaleFrets.length?scaleFrets:t.positions.map(p=>p.fret);
  const low=firstFret(frets);
  if(!usePattern){
    const hold=lesson.id.startsWith('sound')&&single?target(lesson.steps[0]).positions:t.positions;
    drawGrip($('grip'),hold,board,frets);
    if(hold!==t.positions)$('where').textContent+=' · '+lesson.steps[0]+tr(' halten');
  }
  $('target').classList.toggle('form',!single);
  const preview=$('sequence');
  preview.replaceChildren();
  preview.hidden=!rootSteps.size && !lesson.id.startsWith('caged') && (lesson.recall || !!quiz.length || lesson.id.startsWith('ear'));
  if(!preview.hidden)lesson.steps.forEach((step,i)=>{
    if(lesson.steps.length>20 && (i<index-3||i>index+7))return;
    const chip=document.createElement('span');
    const item=target(step);
    const isString=item.notes.length===1;
    const label=labelFor(item).replace(tr('C-Dur · '),'');
    chip.className=i===index?'current':i<index?'done':'';
    if(i===index)chip.setAttribute('aria-current','step');
    if(i<index)chip.append('✓ ');
    if(rootSteps.has(step))chip.append('▣ ');
    if(isString){
      const pos=item.positions[0];
      const string=document.createElement('b');
      string.textContent=stringName(pos.string);
      chip.append(string);
      if(pos.fret)chip.append(tr(' · Bund ')+pos.fret+' ('+label+')');
    }else chip.append(label);
    preview.append(chip);
  });
  $('guide').textContent=single?tr('Tippe auf den passenden Bund oder für eine leere Saite auf ○.'):tr('Wähle pro klingender Saite einen Bund. ○ bedeutet leer. Lasse × frei. Erneutes Tippen entfernt eine Auswahl.');
  $('check').hidden=single;
  updatePrompt();
  const grid=$('board');grid.replaceChildren();if(!keepGrip)selected.clear();
  const high=Math.max(low+4,...frets);
  grid.style.gridTemplateColumns='auto repeat('+(high-Math.max(1,low)+1)+',minmax(0,1fr))';
  for(let s=5;s>=0;s--){
    const caption=document.createElement('span');caption.textContent=(6-s)+' · '+stringLabel(board.openNotes()[s],s,board.strings);caption.classList.toggle('wantedString',findString && s===p.string);grid.append(caption);
    const cells:HTMLButtonElement[]=[];
    for(let f=low;f<=high;f++){
      const b=button(f===0?caption:grid,f?String(f):'○',()=>{
        if(waitingForPitch||playingPitch||earPaused)return;
        if(single){if(p.string===s&&p.fret===f)hit(true);else miss(tr('Das war ')+stringLabel(board.midiAt(s,f),s,board.strings,f)+tr('. Versuche es erneut.'));return;}
        if(selected.get(s)===f)selected.delete(s);else selected.set(s,f);
        cells.forEach((cell,j)=>{cell.classList.toggle('selected',selected.get(s)===j+low);cell.setAttribute('aria-pressed',String(selected.get(s)===j+low));});
      });
      b.classList.toggle('wantedString',findString && s===p.string);
      if(selected.get(s)===f){b.classList.add('selected');b.setAttribute('aria-pressed','true');}
      b.setAttribute('aria-label',tr('Saite ')+(6-s)+(f?tr(', Bund ')+f:tr(', leer')));cells.push(b);
    }
  }
  $('check').onclick=()=>{
    if(playingPitch||waitingForPitch||earPaused)return;
    for(let s=0;s<6;s++)if(selected.get(s)!==t.positions.find(p=>p.string===s)?.fret){miss(tr('Prüfe Saite ')+(6-s)+tr(' im Diagramm.'));return;}
    hit(true);
  };
}
function strike(correct:boolean){
  const badge=$('strike');
  badge.className=correct?'hit':'miss';
  badge.textContent=tr('Anschlag ')+(index+1)+(correct?tr(' ✓ Richtig'):tr(' ✕ Falsch'));
  if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
    badge.getAnimations().forEach(animation=>animation.cancel());
    badge.animate([{transform:'scale(.92)'},{transform:'scale(1.06)'},{transform:'scale(1)'}],240);
  }
}
function miss(msg:string){
  strike(false);
  errors++;$('feedback').textContent=msg;
  updateCounter();
}
function hit(manual=false){
  if(!active)return;
  strike(true);
  byHand ||= manual;
  index++;
  if(quiz[which+1]?.start===index){which++;recognized=false;wrongAnswers=0;}
  if(index<lesson.steps.length){
    $('feedback').textContent='';
    show(manual && !quiz.length && !lesson.recall && lesson.steps[index-1]===lesson.steps[index]);
    return;
  }
  if(roundIndex+1<rounds.length){
    const previous=lesson.steps.at(-1);
    selectRound(roundIndex+1);
    $('feedback').textContent='';
    show(manual && !quiz.length && !lesson.recall && previous===lesson.steps[0]);
    listen();
    return;
  }
  active=false;judge=undefined;
  read();
  const before=progress[lesson.id];
  const mask=award(lesson,progress,errors,hints,!byHand);
  progress[lesson.id]=mask;
  storeRecord(prefix+lesson.id,String(mask));
  $('scalePattern').hidden=$('play').hidden=true;$('result').hidden=false;
  $('reward').textContent='★'.repeat(stars(mask))+'☆'.repeat(3-stars(mask))+'  +'+(stars(mask)-stars(before))*50+' XP';
  const following=courseMap.following(lesson,progress);
  $('summary').textContent=(quiz.length?firstTry+tr(' von ')+(quiz.length*rounds.length)+tr(' direkt erkannt. '):tr('Geschafft! '))+(rounds.length>1?rounds.length+tr(' Runden · '):'')+errors+tr(' Fehler · ')+hints+tr(' Tipps.')+
    (!(mask&clean)?tr(' Noch ein Stern für eine fehlerfreie Runde ohne Tipp.'):'')+
    (!(mask&played)?tr(' Ein weiterer Stern wartet am Mikrofon.'):'')+
    (course.every(l=>progress[l.id])?tr(' Alle Lektionen abgeschlossen!'):'');
  $('destination').textContent=following?tr('Als Nächstes · ')+following.title:tr('Zurück zum Übungsplan');
  $('continueLesson').onclick=()=>following?start(following):map();
  $('continueLesson').focus({preventScroll:true});
  window.scrollTo(0,0);
}
function stop(){
  resetStrum();
  cancelMicStart();listener?.stop();listener=undefined;judge=undefined;
  mic.textContent=tr('Mikrofon starten');mic.setAttribute('aria-pressed','false');
}
async function connect(){
  const input=new GuitarListener({fretboard:board});
  try{
    if(!await openMic(input,mic))return;
    listener=input;mic.textContent=tr('Mikrofon stoppen');mic.setAttribute('aria-pressed','true');$('notice').textContent='';
    input.on('frame',frame=>{
      if(tuningFrame(frame)){resetStrum();return;}
      if(strumNext(frame,$('continueLesson'),listener===input && !$('game').hidden && !$('result').hidden))return;
      if(!judge||listener!==input||touch.open)return;
      for(const event of judge.process(frame)){
        if(event.type==='hit')hit();
        if(event.type==='miss')miss(tr('Noch einmal. Prüfe die Saite und lass den Ton klar ausklingen.'));
      }
    });
    listen();
  }catch{
    input.stop();mic.textContent=tr('Mikrofon starten');
    $('notice').textContent=tr('Kein Mikrofonzugriff. Du kannst jede Lektion auch am Bildschirm üben.');
    touch.open=true;
  }
}
touch.ontoggle=()=>{
  $('inputMode').textContent=touch.open?tr('Am Bildschirm lösen · zum Spielen einklappen'):tr('Ohne Gitarre üben');
  listen();
};
mic.onclick=()=>{if(listener)stop();else{touch.open=false;void connect();}};
$('again').onclick=()=>start(lesson,true);
$('back').onclick=map;
map();
autoMic(()=>void connect(),stop);
