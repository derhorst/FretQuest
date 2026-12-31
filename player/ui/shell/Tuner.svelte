<script lang="ts">
  import {micState,micHelp,openMic,cancelMicStart} from '../../src/audio/microphone.ts';
  import {prefs,ui} from '../../src/progress/profile.ts';
  import {GuitarListener,TUNINGS,parseNote,type Frame,type TuningName} from 'fretted';
  import {tr} from '../../src/i18n/i18n.ts';
  import {stringLabel} from '../../src/shared/string-label.ts';
  import {tuningOffer,finishTuning,listenForTuning,presets,reading} from '../../src/audio/tuner.ts';

  let dialog=$state<HTMLDialogElement>();
  let tuning=$state(false);
  const pending=$derived($micState==='starting');
  let preset=$state<TuningName>(location.pathname.endsWith('frets.html')?prefs.tuning:'standard');
  const notes=$derived(TUNINGS[preset].map(n=>parseNote(n)));
  const labels=$derived(notes.map((n,i)=>stringLabel(n,i,notes.length)));
  let manual=$state(-1),last=-1,stable=0,update=-Infinity;
  let checked=$state<number[]>([]);
  let pitch=$state(''),name=$state(''),good=$state(false),position=$state(50);
  const ready=$derived($micState==='on');

  let manualOpen=$state(false);
  let ownMic:GuitarListener|undefined;
  let trigger:HTMLButtonElement;
  function release(){
    if(!ownMic)return;
    cancelMicStart();
    ownMic.stop();ownMic=undefined;
  }
  async function connect(){
    if(pending||ready||$micState==='gesture')return;
    // The existing listener feeds the tuner and the game. Keep them on one
    // audio context when the player opens the tuner from a stopped game.
    const mic=document.getElementById('mic');
    if(mic instanceof HTMLButtonElement && !mic.disabled && !ownMic){
      mic.click();
      return;
    }
    release();
    const input=ownMic=new GuitarListener({deviceId:prefs.device,minLevelDb:prefs.threshold});
    input.on('frame',hear);
    input.on('inputEnded',()=>{if(input===ownMic){release();micState.set('missing');}});
    await openMic(input,trigger);
  }
  export function open(button:HTMLButtonElement){
    trigger=button;
    configure();
    manualOpen=tuning=true;
    $tuningOffer=true;
    void connect();
  }
  function finish(){
    release();
    manualOpen=tuning=false;
    finishTuning();
  }
  function reset(){
    stable=0;
    last=-1;
    pitch='';
    name='';
    position=50;
    good=false;
  }
  function configure(){
    manual=-1;
    checked=[];
    reset();
  }
  function hear(frame:Frame){
    if(!tuning)return;
    if(frame.time<update)update=-Infinity;
    if(frame.time-update<.05)return;
    update=frame.time;
    if(!frame.pitch||frame.silent||frame.polyphonic){reset();return;}
    const hz=frame.pitch.frequency;
    const result=reading(hz,notes,manual);
    const {string,cents}=result;
    good=result.good;
    if(string!==last||!good)stable=0;
    last=string;
    if(good&&++stable>=6&&!checked.includes(string))checked.push(string);
    name=tr('string ')+(notes.length-string)+' · '+labels[string];
    position=50+Math.max(-49,Math.min(49,cents));
    const hint=good?tr('In tune'):Math.abs(cents)>150?tr('Check string'):cents<0?tr('Tune up'):tr('Tune down');
    pitch=hint+' · '+hz.toFixed(1)+' Hz · '+(cents>0?'+':'')+cents+' ct';
  }

  $effect(()=>{
    if(!$tuningOffer||!dialog)return;
    const stop=listenForTuning(hear);
    dialog.showModal();
    return stop;
  });
</script>

<svelte:window onpagehide={()=>{if(manualOpen)dialog?.close();}}/>
{#if $tuningOffer}
  <dialog bind:this={dialog} class={['tuneOffer',{inTune:good}]} aria-labelledby="tuneTitle" onclose={finish}>
    {#if !manualOpen}<small>{tr('Before you practice')}</small>{/if}
    <h2 id="tuneTitle">{manualOpen?ui('Tune your guitar','Gitarre stimmen'):tr('Tune your guitar?')}</h2>
    <p id="tuneIntro" hidden={tuning}>{tr('Check your strings with the microphone or jump straight in.')}</p>
    <div id="tuneBody" hidden={!tuning}>
      <label>{tr('Tuning')}
        <select id="tunePreset" bind:value={preset} onchange={configure}>
          {#each Object.entries(presets) as [id,label]}<option value={id}>{label}</option>{/each}
        </select>
      </label>
      <p>{tr('Remove your capo and pluck one open string at a time. Select a string manually if needed.')}</p>
      <div id="tuneStrings">
        {#each ['Auto',...labels] as label,i}
          <button aria-pressed={manual===i-1} onclick={()=>{manual=i-1;reset();}}>
            {i===0?label:(notes.length-i+1)+' · '+label+(checked.includes(i-1)?' ✓':'')}
          </button>
        {/each}
      </div>
      <div class="tuneMeter">
        <strong id="tuneName">{name || labels[manual] || '–'}</strong>
        <div class="tuneRail"><i style:left={position+'%'}></i></div>
        <div class="tuneSides"><span>{tr('Flat')}</span><span>{tr('Sharp')}</span></div>
        <div id="tunePitch">{pitch||tr('Waiting for a note…')}</div>
      </div>
      <p id="tuneStatus" role="status">
        {#if !ready}{pending?tr('Preparing microphone…'):micHelp[$micState]??tr('Enable microphone')}
        {:else if checked.length===notes.length}{tr('All strings in tune!')}
        {:else}{checked.length}{tr(' of ')}{notes.length}{tr(' strings tuned · A = 440 Hz')}{/if}
      </p>
      <button id="tuneRetry" hidden={ready||pending||$micState==='insecure'} onclick={()=>manualOpen?void connect():document.getElementById('mic')?.click()}>{tr('Restart microphone')}</button>
    </div>
    <div class="tuneActions">
      <button id="tuneGo" onclick={()=>{if(tuning)dialog?.close();else tuning=true;}}>
        {manualOpen?tr('Done'):tuning?tr('Done · Continue to exercise'):tr('Tune now')}
      </button>
      <button id="tuneSkip" hidden={tuning} onclick={()=>dialog?.close()}>{tr('Skip')}</button>
    </div>
  </dialog>
{/if}
