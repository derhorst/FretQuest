<script lang="ts">
  import {onDestroy} from 'svelte';
  import type {GuitarListener} from 'fretted';
  import {CALIBRATION_LEAD_IN,CALIBRATION_BEATS,SPEAKER_BEATS} from '../audio/calibration.ts';
  import {calibrate,saveLatency} from '../audio/latency.ts';
  import {liveInput,micFailure,micHelp} from '../audio/microphone.ts';
  import {ui,prefs} from '../progress/profile.ts';
  import {tr} from '../i18n/i18n.ts';

  let {dialog,config=prefs,measured,debug=false,testInput,busy=$bindable(false),disabled=false}:{
    dialog:HTMLDialogElement;config?:typeof prefs;measured?:(ms:number)=>void;
    debug?:boolean;testInput?:()=>GuitarListener|undefined;busy?:boolean;disabled?:boolean;
  }=$props();
  let headphones=$state(false),preview=$state(false),beat=$state(-1);
  let hits=$state<number[]>([]),message=$state(''),error=$state(false);
  const guitar=$derived(headphones||debug);
  const total=$derived(guitar?CALIBRATION_BEATS:SPEAKER_BEATS);
  const lead=$derived(guitar?CALIBRATION_LEAD_IN:0);
  let stop:(()=>void)|undefined;
  function reset(){
    stop?.();
    stop=undefined;
    busy=false;
    message='';
    error=false;
    beat=-1;
    hits=[];
  }
  onDestroy(reset);
  $effect(()=>{
    const parent=dialog;
    if(!parent)return;
    parent.addEventListener('close',reset);
    return ()=>parent.removeEventListener('close',reset);
  });
  $effect(()=>{
    // A changed device or volume needs a new, internally consistent run.
    config.device;config.clickVolume;debug;
    reset();
  });
  function begin(test=false){
    reset();
    busy=true;
    preview=test;
    stop=calibrate({
      mode:test?'preview':guitar?'guitar':'speakers',volume:config.clickVolume,
      device:config.device,threshold:config.threshold,
      input:debug?testInput?.():config.device===prefs.device?liveInput():undefined,
      progress(index,detected){beat=index;hits=detected;},
      stopped(){
        busy=false;
        stop=undefined;
      },
      finish(result){
        if(!result){
          message=ui('No sound? Check the tab, output device and metronome volume.',
            'Kein Ton? Prüfe Tab, Ausgabegerät und Metronomlautstärke.');
          return;
        }
        if(!result.ok){
          error=true;
          message=result.reason==='tooFew'?(guitar?
            ui('Pick a string on at least 6 clicks. Check the mic level.','Spiele bei mindestens 6 Klicks mit. Prüfe den Mikrofonpegel.'):
            ui('Mic missed the clicks. Turn up the speakers or choose headphones.',
              'Das Mikrofon hört die Klicks nicht. Stelle die Lautsprecher lauter oder wähle Kopfhörer.')):
            result.reason==='range'?ui('Delay exceeds 500 ms. Try a wired device.','Über 500 ms Verzögerung. Versuche ein Gerät mit Kabel.'):
            guitar?ui('Pick more evenly and try again.','Schlage gleichmäßiger an und versuche es erneut.'):
              ui('Inconsistent echo. Try again in a quieter room.','Unregelmäßiges Signal. Versuche es in ruhiger Umgebung erneut.');
          return;
        }
        const ms=Math.round(result.latency*1000);
        if(debug){message=ui('Test signal','Testsignal')+' · '+ms+' ms';return;}
        try{
          saveLatency(ms);
          measured?.(ms);
          message=ms+' ms · '+ui('Saved','Gespeichert');
        }catch{
          error=true;
          message=ms+' ms · '+ui('Allow browser storage to save.','Erlaube das Speichern im Browser.');
        }
      },
      failed(cause,output){
        error=true;
        message=output?ui('Audio could not start. Try Test click.','Die Audioausgabe startet nicht. Probiere den Testklick.'):
          micHelp[micFailure(cause)]??tr('Check the microphone and browser permissions.');
      }
    });
  }
</script>

<svelte:document onvisibilitychange={()=>{if(document.hidden&&busy)reset();}}/>
<div class="calibration">
  {#if !debug}
    <div class="methods">
      <button type="button" disabled={busy} aria-pressed={!headphones} onclick={()=>{reset();headphones=false;}}>{ui('Speakers','Lautsprecher')}</button>
      <button type="button" disabled={busy} aria-pressed={headphones} onclick={()=>{reset();headphones=true;}}>{ui('Headphones','Kopfhörer')}</button>
    </div>
  {/if}
  {#if busy&&!preview&&beat>=0}
    <div class="beats" aria-hidden="true">
      {#each Array(total) as _,i}
        <i class={{lead:i<lead,current:i===beat,heard:hits.includes(i),past:i<beat}}></i>
      {/each}
    </div>
  {/if}
  <p role="status" class={{error,success:!error&&!busy&&!!message&&!preview}}>
    {#if busy&&!preview}
      {#if beat<0}{tr('Preparing microphone…')}
      {:else if beat<lead}{ui('Listen','Zuhören')} · {beat+1} / {lead}
      {:else}{guitar?ui('Pick now','Jetzt anschlagen'):ui('Measuring','Messung')} · {beat+1-lead} / {total-lead}{/if}
    {:else if busy}{ui('Playing two clicks…','Zwei Testklicks …')}
    {:else if message}{message}
    {:else if guitar}{ui('Listen for 2 clicks, then pick one string on each of the next 8.','Höre 2 Klicks zu. Zupfe dann bei jedem der nächsten 8 Klicks eine Saite.')}
    {:else}{ui('Keep quiet. The mic listens for 6 clicks automatically.','Bleib kurz leise. Das Mikrofon misst automatisch 6 Klicks.')}{/if}
  </p>
  <div class="buttons">
    <button type="button" class="measure" id={measured?'measureLatency':'measure'} disabled={disabled}
      onclick={()=>busy?reset():begin()}>{busy?tr('Cancel'):tr('Measure latency')}</button>
    {#if !busy}
      <button type="button" disabled={disabled} onclick={()=>begin(true)}>{ui('Test click','Testklick')}</button>
    {/if}
  </div>
</div>

<style>
 .calibration{display:grid;gap:10px;padding:12px;background:var(--bg);border:1px solid var(--line);border-radius:6px;color:var(--text);margin:4px 0;min-width:0}
 .calibration button{background:var(--panel);color:var(--text);font:600 14px/1.2 var(--sans);min-height:38px;cursor:pointer;border:1px solid var(--line);border-radius:5px;padding:7px;min-width:0;white-space:normal}
 .buttons,.methods{display:flex;gap:6px;flex-wrap:wrap}
 .methods button,.buttons button{flex:1 1 auto}
 .methods button{flex-basis:0;font-size:13px;background:transparent;color:var(--muted);min-height:34px}
 button[aria-pressed=true]{color:var(--accent);border-color:var(--accent);background:var(--panel)}
 .buttons .measure{background:var(--brass);color:var(--black);border-color:transparent;flex-grow:2}
 button:enabled:hover{border-color:var(--accent)}
 .measure:enabled:hover{background:var(--brass-hover)}
 button:disabled{opacity:.65;cursor:default}
 .calibration p{font-size:14px;line-height:1.4;margin:0;color:var(--text)}
 .calibration .success{color:var(--good);font-weight:bold}
 .calibration .error{color:var(--bad)}
 .beats{display:flex;gap:7px;margin:6px 0;align-items:center;justify-content:center}
 i{width:12px;height:12px;border:2px solid var(--line);border-radius:50%;box-sizing:border-box}
 .past{background:var(--line)}
 .lead{border-style:dashed;border-color:var(--muted)}
 .current{outline:2px solid var(--accent);outline-offset:2px;background:var(--brass)}
 .heard{border-color:var(--good);background:var(--good)}
</style>
