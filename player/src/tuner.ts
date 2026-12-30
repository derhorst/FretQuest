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
  halfStepDown:tr('Halbton tiefer'),fullStepDown:tr('Ganzton tiefer'),dadgad:'DADGAD',
  openD:'Open D',openE:'Open E',openG:'Open G',openA:'Open A',openC:'Open C',
  sevenString:tr('7 Saiten'),baritone:tr('Bariton')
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
    <small>Vor dem Üben</small>
    <h2 id="tuneTitle">Gitarre stimmen?</h2>
    <p id="tuneIntro">Prüfe deine Saiten mit dem Mikrofon. Du kannst auch direkt loslegen.</p>
    <div id="tuneBody" hidden>
      <label>Stimmung <select id="tunePreset"></select></label>
      <p>Kapo abnehmen und jeweils eine leere Saite zupfen. Wähle bei Bedarf die Saite von Hand.</p>
      <div id="tuneStrings"></div>
      <div class="tuneMeter">
        <strong id="tuneName">–</strong>
        <div class="tuneRail"><i></i></div>
        <div class="tuneSides"><span>Zu tief</span><span>Zu hoch</span></div>
        <div id="tunePitch">Warte auf einen Ton …</div>
      </div>
      <p id="tuneStatus" role="status"></p>
      <button id="tuneRetry" hidden>Mikrofon erneut starten</button>
    </div>
    <div class="tuneActions"><button id="tuneGo" autofocus>Jetzt stimmen</button>
    <button id="tuneSkip">Überspringen</button></div>`;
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
    el('tunePitch').textContent=tr('Warte auf einen Ton …');
    dialog.classList.remove('inTune');
  }
  function status(){
    const ready=mic.getAttribute('aria-pressed')==='true'||received;
    const pending=mic.textContent===tr('Mikrofon wird gestartet …')||mic.textContent===tr('Mikrofon aktivieren');
    el('tuneRetry').hidden=!!(ready||pending);
    el('tuneStatus').textContent=!ready?(pending?tr('Mikrofon wird vorbereitet …'):tr('Bitte erlaube den Mikrofonzugriff im Browser.')):
      checked.size===notes.length?tr('Alle Saiten gestimmt!'):checked.size+tr(' von ')+notes.length+tr(' Saiten gestimmt · A = 440 Hz');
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
    el('tuneName').textContent=tr('Saite ')+(notes.length-string)+' · '+labels[string];
    dial.style.left=(50+Math.max(-49,Math.min(49,cents)))+'%';
    dialog.classList.toggle('inTune',good);
    const hint=good?tr('Stimmt'):Math.abs(cents)>150?tr('Saite prüfen'):cents<0?tr('Höher stimmen'):tr('Tiefer stimmen');
    el('tunePitch').textContent=hint+' · '+hz.toFixed(1)+' Hz · '+(cents>0?'+':'')+cents+' ct';
  };
  go.onclick=()=>{
    if(tuning){dialog.close();return;}
    tuning=true;
    el('tuneIntro').hidden=true;el('tuneBody').hidden=false;
    go.textContent=tr('Fertig · weiter zur Übung');skip.hidden=true;
    configure();
  };
  skip.onclick=()=>dialog.close();
  dialog.onclose=()=>{
    try{sessionStorage.setItem(key,'done');}catch{}
    consume=undefined;observer.disconnect();dialog.remove();
  };
  dialog.showModal();
}
