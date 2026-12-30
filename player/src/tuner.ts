import {tr,translateMarkup} from './i18n.ts';
import {stringLabel} from './string-label.ts';
import {TUNINGS,frequencyToMidi,parseNote,type Frame,type TuningName} from 'fretquest';

const key='guitar-detect.tuning-offer.v1';
export function reading(frequency:number,notes:number[],manual=-1){
  const pitch=frequencyToMidi(frequency);
  const string=manual>=0?manual:notes.reduce((best,n,i)=>
    Math.abs(n-pitch)<Math.abs(notes[best]-pitch)?i:best,0);
  const cents=Math.round(100*(pitch-notes[string]));
  return {string,cents,good:Math.abs(cents)<=5};
}

const presets:Partial<Record<TuningName,string>>={
  standard:'Standard',dropD:'Drop D',doubleDropD:'Double Drop D',dropC:'Drop C',
  halfStepDown:tr('Half step down'),fullStepDown:tr('Whole step down'),dadgad:'DADGAD',
  openD:'Open D',openE:'Open E',openG:'Open G',openA:'Open A',openC:'Open C',
  sevenString:tr('7 strings'),baritone:tr('baritone')
};
let consume:((frame:Frame)=>void)|undefined;
export function tuningFrame(frame:Frame){
  if(!consume)return false;
  consume(frame);
  return true;
}

export function offerTuning(){
  try{if(sessionStorage.getItem(key))return;}catch{/* Storage may be disabled. */}
  const dialog=document.createElement('dialog');
  dialog.className='tuneOffer';
  dialog.setAttribute('aria-labelledby','tuneTitle');
  dialog.innerHTML=`
    <small>Before you practice</small>
    <h2 id="tuneTitle">Tune your guitar?</h2>
    <p id="tuneIntro">Check your strings with the microphone or jump straight in.</p>
    <div id="tuneBody" hidden>
      <label>Tuning <select id="tunePreset"></select></label>
      <p>Remove your capo and pluck one open string at a time. Select a string manually if needed.</p>
      <div id="tuneStrings"></div>
      <div class="tuneMeter">
        <strong id="tuneName">–</strong>
        <div class="tuneRail"><i></i></div>
        <div class="tuneSides"><span>Flat</span><span>Sharp</span></div>
        <div id="tunePitch">Waiting for a note…</div>
      </div>
      <p id="tuneStatus" role="status"></p>
      <button id="tuneRetry" hidden>Restart microphone</button>
    </div>
    <div class="tuneActions"><button id="tuneGo" autofocus>Tune now</button>
    <button id="tuneSkip">Skip</button></div>`;
  translateMarkup(dialog);
  document.body.append(dialog);
  const el=(id:string)=>dialog.querySelector<HTMLElement>('#'+id)!;
  const preset=el('tunePreset') as HTMLSelectElement;
  const go=el('tuneGo'),skip=el('tuneSkip'),mic=document.getElementById('mic')!;
  const dial=dialog.querySelector<HTMLElement>('.tuneRail i')!;
  for(const [id,label] of Object.entries(presets))preset.add(new Option(label,id));
  const checked=new Set<number>();
  let notes:number[]=[],labels:string[]=[],manual=-1,last=-1,stable=0,update=-Infinity;
  let tuning=false,received=false;
  function reset(){
    stable=0;last=-1;
    dial.style.left='50%';
    el('tuneName').textContent=manual<0?'–':labels[manual];
    el('tunePitch').textContent=tr('Waiting for a note…');
    dialog.classList.remove('inTune');
  }
  function status(){
    const ready=mic.getAttribute('aria-pressed')==='true'||received;
    const pending=mic.textContent===tr('Starting microphone…')||mic.textContent===tr('Enable microphone');
    el('tuneRetry').hidden=!!(ready||pending);
    el('tuneStatus').textContent=!ready?(pending?tr('Preparing microphone…'):tr('Allow microphone access in your browser.')):
      checked.size===notes.length?tr('All strings in tune!'):checked.size+tr(' of ')+notes.length+tr(' strings tuned · A = 440 Hz');
  }
  function strings(){
    const group=el('tuneStrings');group.replaceChildren();
    for(let i=-1;i<notes.length;i++){
      const b=document.createElement('button');
      b.textContent=i<0?'Auto':(notes.length-i)+' · '+labels[i]+(checked.has(i)?' ✓':'');
      b.setAttribute('aria-pressed',String(manual===i));
      b.onclick=()=>{manual=i;reset();strings();group.children[i+1].scrollIntoView({block:'nearest'});(group.children[i+1] as HTMLElement).focus();};
      group.append(b);
    }
    status();
  }
  function configure(){
    const tuning=TUNINGS[preset.value as TuningName];
    notes=tuning.map(n=>parseNote(n));labels=notes.map((n,i)=>stringLabel(n,i,notes.length));
    manual=-1;checked.clear();reset();strings();
  }
  preset.onchange=configure;
  const observer=new MutationObserver(()=>{if(tuning)status();});
  observer.observe(mic,{childList:true,attributes:true,subtree:true});
  el('tuneRetry').onclick=()=>mic.click();
  consume=frame=>{
    if(!tuning)return;
    if(!received){received=true;status();}
    if(frame.time-update<.05)return;
    update=frame.time;
    if(!frame.pitch||frame.silent||frame.polyphonic){reset();return;}
    const hz=frame.pitch.frequency;
    const {string,cents,good}=reading(hz,notes,manual);
    if(string!==last||!good)stable=0;
    last=string;
    if(good&&++stable>=6&&!checked.has(string)){checked.add(string);strings();}
    el('tuneName').textContent=tr('string ')+(notes.length-string)+' · '+labels[string];
    dial.style.left=(50+Math.max(-49,Math.min(49,cents)))+'%';
    dialog.classList.toggle('inTune',good);
    const hint=good?tr('In tune'):Math.abs(cents)>150?tr('Check string'):cents<0?tr('Tune up'):tr('Tune down');
    el('tunePitch').textContent=hint+' · '+hz.toFixed(1)+' Hz · '+(cents>0?'+':'')+cents+' ct';
  };
  go.onclick=()=>{
    if(tuning){dialog.close();return;}
    tuning=true;
    el('tuneIntro').hidden=true;el('tuneBody').hidden=false;
    go.textContent=tr('Done · Continue to exercise');skip.hidden=true;
    configure();
  };
  skip.onclick=()=>dialog.close();
  dialog.onclose=()=>{
    try{sessionStorage.setItem(key,'done');}catch{}
    consume=undefined;observer.disconnect();dialog.remove();
  };
  dialog.showModal();
}
