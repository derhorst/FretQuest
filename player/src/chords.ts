import {tr} from './i18n.ts';
import {strumNext,resetStrum} from './strum-next.ts';
import {stringLabel} from './string-label.ts';
import {tuningFrame} from './tuner.ts';
import {autoMic,openMic,cancelMicStart} from './microphone.ts';
import {initRecords,records,storeRecord} from './shared.ts';
import { Fretboard, GuitarListener, WaitModePractice, type Frame } from 'fretquest';
import { $ } from './dom.ts';
import { chordTarget, shapes, strictMatcher } from './chord-drill.ts';
import { drawGrip } from './grip.ts';
import { clearVoices, spoiled, strumSignal } from './test-signal.ts';

import {Round,hardest,type Change} from './chord-round.ts';

await initRecords();

const board = new Fretboard();
const select = (id:string) => $<HTMLSelectElement>(id);
const mode=select('mode'), first=select('first'), second=select('second');
const mic=$<HTMLButtonElement>('mic'), demo=$<HTMLButtonElement>('demo');
for(const name of shapes.keys()){
  first.add(new Option(name,name));
  second.add(new Option(name,name));
}
second.value='C';
const query=new URLSearchParams(location.search);
const pair=query.get('pair')?.split(',');
const anchor=query.get('anchor')==='1';
if(pair?.length===2 && pair[0]!==pair[1] && pair.every(name=>shapes.has(name))){
  [first.value,second.value]=pair;
}

let listener:GuitarListener|undefined;
let bus:GainNode|undefined;
let context:AudioContext|undefined;
let judge:WaitModePractice<string>|undefined;
const duration=select('duration'), review=select('review');
const historyKey='guitar-detect.chords.v1.changes';
let history:Change[]=[];
try{
  const saved=JSON.parse(records.getItem(historyKey)??'[]');
  history=saved.filter((c:Change)=>shapes.has(c.from)&&shapes.has(c.to)&&c.from!==c.to);
}catch{ /* Start with an empty practice history. */ }

function updateHistory(){
  const previous=review.value;
  review.replaceChildren(...hardest(history).map(c=>new Option(
    c.from+' → '+c.to+' · '+c.errors+tr(' Fehler · ')+c.hits+tr(' richtig'),c.from+'/'+c.to)));
  if([...review.options].some(o=>o.value===previous)) review.value=previous;
}
function remember(errors:number,hit:boolean){
  if(bus || !previousName || previousName===targets[0].data) return;
  const from=previousName,to=targets[0].data;
  let entry=history.find(c=>c.from===from&&c.to===to);
  if(!entry){entry={from,to,errors:0,hits:0};history.push(entry);}
  entry.errors+=errors;
  if(hit) entry.hits++;
  try{storeRecord(historyKey,JSON.stringify(history));}catch{$('boost').textContent=tr('Statistik nicht gespeichert');}
}

let targets:ReturnType<typeof chordTarget>[]=[];
let round:Round;
let key='',best=0,previousName='',a='',b='';
let ended=false, audible=true;
let lastChange=0;
let timer:number|undefined,nextBeat=0,beat=0;
let clickNode:OscillatorNode|undefined;

function feedback(text:string,kind=''){
  $('feedback').textContent=text;
  $('feedback').className=kind;
}
function silence(){
  window.clearInterval(timer);
  timer=undefined;
  clickNode?.stop();
  clickNode=undefined;
  for(const dot of $('beats').children) dot.classList.remove('lit');
}

function tick(){
  const now=performance.now();
  const secs=round.seconds(now);
  $('clock').textContent=Math.floor(secs/60)+':'+String(secs%60).padStart(2,'0');
  $('clock').classList.toggle('warn',round.timed && secs<=10);
  $<HTMLProgressElement>('bar').value=60-secs;
  if(round.expired(now)){finish();return;}
  const ctx=listener?.audioContext;
  if(!ctx || round.start===undefined || ended) return;
  const time=ctx.currentTime;
  if(time<nextBeat-.025) return;
  nextBeat=Math.max(time,nextBeat);
  for(const [i,dot] of Array.from($('beats').children).entries()) dot.classList.toggle('lit',i===beat%4);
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

function render(){
  const count=Math.max(0,round.hits-1);
  const repeat=mode.value==='single' && round.hits>0;
  $('chordCue').textContent=repeat?tr('Im Takt erneut anschlagen · ')+(round.hits+1):tr('Jetzt greifen');
  $('chordCue').classList.toggle('repeatCue',repeat);
  $('progress').textContent=(bus?'Test · ':'')+count+(mode.value==='single'?tr(' Treffer'):tr(' Wechsel'));
  $('points').textContent=(round.timed?round.score+tr(' Punkte'):tr('Endlos'))+tr(' · Serie ')+round.streak;
  $('best').textContent=round.timed?tr('Rekord · ')+(best || '–'):'';
  $('bpm').textContent=round.bpm+' BPM';
  $('boost').textContent=round.bpm===150?tr('Höchsttempo'):(4-round.streak%4)+tr(' fehlerfrei bis +5 BPM');
  $('bar').hidden=!round.timed;
  $('roundActions').hidden=!ended;
  $('stage').hidden=ended||!targets.length;
  if($('stage').hidden){$('gripText').textContent='';return;}
  for(const [target,heading,id] of [[targets[0],'now','diagram'],[targets[1],'next','following']] as const){
    const svg=$(id);
    $(heading).textContent=target.data;
    svg.replaceChildren();
    const {legend,barre}=drawGrip(svg,target.positions,board);
    svg.setAttribute('aria-label',target.data+' · '+legend.join(', '));
    if(id==='diagram') $('gripText').textContent=(barre?tr('Barré · '):'')+target.data+'\n'+legend.join('\n');
  }
}
function next(previous:string){
  let name=a;
  if(mode.value==='mix'){
    const choices=[...shapes.keys()].filter(n=>n!==previous);
    name=choices[Math.floor(Math.random()*choices.length)];
  }else if(mode.value!=='single' && previous===a) name=b;
  return chordTarget(name,board,anchor);
}
function reset(){
  silence();
  round=new Round(duration.value==='minute');
  ended=false;
  previousName='';
  lastChange=0;
  beat=0;
  const reviewMode=mode.value==='review';
  $('pair').hidden=mode.value!=='pair';
  $('startLabel').hidden=reviewMode;
  $('reviewLabel').hidden=!reviewMode;
  for(const option of second.options) option.disabled=option.value===first.value;
  if(second.value===first.value) second.value=first.value==='C'?'Em':'C';
  [a,b]=reviewMode?review.value.split('/'):[first.value,second.value];
  $('empty').hidden=!!a;
  targets=a?[chordTarget(a,board,anchor),next(a)]:[];
  key=['guitar-detect.chords.v1.minute',mode.value,a,['pair','review'].includes(mode.value)?b:''].join('.');
  try{best=Number(records.getItem(key))||0;}catch{best=0;}
  judge=listener && a?new WaitModePractice(strictMatcher(listener),targets):undefined;
  feedback(!a?'':listener?tr('Spiele ')+a+tr(' zum Start.'):tr('Starte das Mikrofon. Der erste richtige Griff startet die Runde.'));
  render();
  tick();
}
function finish(){
  if(ended) return;
  silence();
  ended=true;
  judge=undefined;
  let result=tr('Zeit abgelaufen · ')+round.score+tr(' Punkte · ')+round.errors+tr(' Fehler');
  if(round.hits>1 && mode.value!=="single") result+=" · Ø "+((lastChange-round.start!)/1000/(round.hits-1)).toFixed(2).replace(".",",")+tr(" s pro Wechsel");
  if(!bus && round.timed && round.score>best){
    try{
      storeRecord(key,String(round.score));
      best=round.score;
      result+=tr(' · Neuer Rekord!');
    }catch{result+=tr(' · Speichern nicht möglich');}
  }
  feedback(result,'hit');
  render();
}
function processFrame(frame:Frame){
  if(tuningFrame(frame)){resetStrum();return;}
  if(strumNext(frame,$('advance'),ended && !bus))return;
  if(!judge || ended) return;
  if(round.expired(performance.now())){tick();return;}
  for(const event of judge.process(frame)){
    if(event.type==='miss'){
      round.miss();
      remember(1,false);
      const task=targets[0];
      const missing=task.positions.filter((_,i)=>event.missing.includes(task.notes[i]));
      const help=missing.map(p=>tr('Saite ')+(board.strings-p.string)+' ('+stringLabel(board.midiAt(p.string,p.fret),p.string,board.strings,p.fret)+')');
      feedback(task.data+tr(' nochmal · ')+(help.length?tr('Prüfe ')+help.join(', '):tr('Dämpfe die übrigen Saiten ab.')),'miss');
    }else if(event.type==='hit'){
      const hit=round.hit(performance.now(),event.attempts);
      if(!hit){tick();return;}
      remember(hit.extra,true);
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
      feedback(previousName+tr(' richtig! ')+(round.hits===1?tr('Los geht’s!'):round.timed?'+'+hit.gain:''),'hit');
    }
    render();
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
  mic.textContent=tr('Mikrofon starten');
  mic.setAttribute('aria-pressed','false');
  demo.textContent=tr('Testsignal starten');
  $('right').hidden=$('wrong').hidden=true;
}

async function start(test:boolean){
  if(listener && !!bus===test){
    stop();
    reset();
    return;
  }
  stop();
  mic.disabled=demo.disabled=test;
  feedback(tr('Eingang wird vorbereitet …'));
  try {
    if(test){
      context=new AudioContext();
      bus=context.createGain();
      bus.connect(context.destination);
    }
    const input=new GuitarListener({fretboard:board,source:bus});
    input.on('frame',processFrame);
    input.on('error',error=>feedback(error.message,'miss'));
    if(test) await input.start();
    else if(!await openMic(input,mic)) return;
    listener=input;
    mic.textContent=test?tr('Mikrofon starten'):tr('Mikrofon stoppen');
    mic.setAttribute('aria-pressed',String(!test));
    demo.textContent=test?tr('Testsignal beenden'):tr('Testsignal starten');
    $('right').hidden=$('wrong').hidden=!test;
    reset();
  } catch {
    stop();
    reset();
    feedback(test?tr('Testsignal konnte nicht starten.'):tr('Kein Mikrofonzugriff. Bitte prüfe die Browserfreigabe.'),'miss');
  } finally { mic.disabled=demo.disabled=false; }
}

function simulate(wrong:boolean){
  const notes=judge?.current?.notes;
  if(context && bus && notes) strumSignal(context,bus,wrong?spoiled(notes):notes);
}

updateHistory();
mode.onchange=()=>{
  if(mode.value==='review'){updateHistory();review.selectedIndex=0;}
  reset();
};
review.onfocus=updateHistory;
for(const input of [duration,review,first,second]) input.onchange=reset;
$('click').onclick=()=>{
  audible=!audible;
  $('click').setAttribute('aria-pressed',String(audible));
  $('click').textContent=audible?tr('Metronom an'):tr('Metronom aus');
};
$('again').onclick=$('reset').onclick=reset;
mic.onclick=()=>void start(false);
demo.onclick=()=>void start(true);
$('right').onclick=()=>simulate(false);
$('wrong').onclick=()=>simulate(true);

window.addEventListener('pageshow',event=>{ if(event.persisted) reset(); });
reset();
autoMic(()=>void start(false),stop);

$('advance').onclick=()=>{
  const choice=mode.value==='review'?review:mode.value==='pair'?second:first;
  for(let i=0;i<choice.options.length;i++){
    choice.selectedIndex=(choice.selectedIndex+1)%choice.options.length;
    if(!choice.selectedOptions[0].disabled)break;
  }
  reset();
};
