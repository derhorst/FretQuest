<script lang="ts">
 import {ui,read,save,type defaults} from '../progress/profile.ts';
 import {signalReport} from '../course/technique.ts';
 import {onDestroy} from 'svelte';
 let {config=$bindable(),latency=$bindable(),dialog,running=$bindable(false),disabled=false}:{config:typeof defaults;latency:number;dialog:HTMLDialogElement;running?:boolean;disabled?:boolean}=$props();
 type Setup={guitar:string;device:string;latency:number;threshold:number;tuning:typeof defaults.tuning;capo:number};
 let profiles=$state(read<Setup[]>('inputs',[]));
 let message=$state('');
 let stop=()=>{};
 onDestroy(()=>stop());
 $effect(()=>{
   if(!dialog)return;
   const cancel=()=>stop();
   dialog.addEventListener('close',cancel);
   return ()=>dialog.removeEventListener('close',cancel);
 });
 function remember(){
   if(!config.guitar.trim())return;
   const {guitar,device,threshold,tuning,capo}=config;
   profiles=[{guitar,device,threshold,latency,tuning,capo},...profiles.filter(x=>x.guitar!==guitar||x.device!==device)];
   save('inputs',profiles);message=ui('Profile saved','Profil gespeichert');
 }
 async function check(){
   let live=true,stream:MediaStream|undefined,ctx:AudioContext|undefined,timer=0;
   stop=()=>{if(!live)return;live=false;running=false;clearInterval(timer);stream?.getTracks().forEach(t=>t.stop());void ctx?.close();};
   running=true;message=ui('Allow the microphone','Mikrofon zulassen');
   try{
     ctx=new AudioContext();
     await ctx.resume();
     if(!live)return;
     stream=await navigator.mediaDevices.getUserMedia({audio:{deviceId:config.device?{exact:config.device}:undefined,autoGainControl:false,noiseSuppression:false,echoCancellation:false}});
     if(!live){stream.getTracks().forEach(t=>t.stop());return;}
     const a=ctx.createAnalyser();
     ctx.createMediaStreamSource(stream).connect(a);
     const data=new Float32Array(a.fftSize),quiet:number[]=[],playing:number[]=[];
     timer=window.setInterval(()=>{
       a.getFloatTimeDomainData(data);
       const db=10*Math.log10(Math.max(1e-10,data.reduce((sum,n)=>sum+n*n,0)/data.length));
       if(quiet.length<30){quiet.push(db);message=ui('Mute all strings…','Saiten abdämpfen…');return;}
       playing.push(db);message=ui('Strum now','Jetzt anschlagen')+' · '+db.toFixed()+' dB';
       if(playing.length<65)return;
       const result=signalReport(quiet,playing);
       if(result.quality==='good')config.threshold=result.threshold;
       message={good:ui('Good signal · threshold adjusted','Gutes Signal · Schwelle angepasst'),low:ui('Raise input gain','Eingangspegel erhöhen'),hot:ui('Reduce gain','Pegel senken'),noise:ui('Reduce background noise','Störgeräusche reduzieren')}[result.quality]+' · '+result.peak.toFixed()+' dB';
       stop();
     },60);
   }catch{message=ui('Input unavailable','Eingang nicht verfügbar');stop();}
 }
</script>
<label>{ui('Guitar name','Gitarrenname')}<input maxlength="50" bind:value={config.guitar}></label>
<label>{ui('Noise gate (dB)','Rauschschwelle (dB)')}<input type="number" min="-80" max="-25" required bind:value={config.threshold}></label>
<button type="button" disabled={running||disabled} onclick={check}>{ui('Test signal level','Pegel prüfen')}</button>
<button type="button" disabled={running||disabled||!config.guitar.trim()} onclick={remember}>{ui('Save profile','Profil sichern')}</button>
<p role="status">{message}</p>
{#each profiles as item}
 <button type="button" onclick={()=>{const {latency:delay,...settings}=item;Object.assign(config,settings);latency=delay;message=ui('Apply with Save & reload','Mit Speichern & neu laden anwenden');}}>{item.guitar} · {item.device?item.device.slice(0,5):ui('Default','Standard')} · {item.latency} ms</button>
{/each}
<style>
 button,input{color:inherit;background:var(--bg);border:1px solid var(--line);border-radius:8px;padding:9px;max-width:48%}
 button{margin:3px;cursor:pointer}
 label{display:flex;justify-content:space-between;margin:9px 0;align-items:center}
</style>
