<script lang="ts">
 import {ui} from '../../src/progress/profile.ts';
 import {onMount} from 'svelte';
 let message=$state(''),enabled=$state(false),busy=$state(false);
 let prompt=$state<Event&{prompt:()=>Promise<void>}>();
 function install(e:Event){e.preventDefault();prompt=e as typeof prompt;}
 const supported='serviceWorker' in navigator;
 onMount(()=>{
   if(supported)void navigator.serviceWorker.getRegistration('./').then(r=>enabled=!!r?.active).catch(()=>{});
   window.addEventListener('beforeinstallprompt',install);
   return ()=>window.removeEventListener('beforeinstallprompt',install);
 });
 async function toggle(){
  busy=true;
  try{
   if(enabled){
    const r=await navigator.serviceWorker.getRegistration('./');
    if(r?.scope===new URL('./',location.href).href)await r.unregister();
    const scope=new URL('./',location.href).href;
    for(const k of await caches.keys()){
      if(k.startsWith('Fretted:'+scope+':')||k.startsWith('FretQuest:'+scope+':'))await caches.delete(k);
    }
    enabled=false;message=ui('Reopen the app to finish.','Öffne die App erneut.');
   }else{
    message=ui('Saving exercises and sounds…','Übungen und Klänge werden gespeichert…');
    const r=await navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'});
    const worker=r.installing;
    if(worker)await new Promise<void>((ok,fail)=>{
      const check=()=>{if(worker.state==='redundant')fail();if(worker.state==='activated')ok();};
      worker.addEventListener('statechange',check);check();
    });
    enabled=true;message=ui('Available offline','Offline verfügbar');
   }
  }catch{message=ui('Offline setup failed. Check storage and connection.','Prüfe Speicher und Verbindung.');}
  finally{busy=false;}
 }
</script>
{#if supported}
 <p>{ui('Store the app and practice sounds on this device. YouTube requires an internet connection.','App und Übungsklänge lokal speichern. YouTube benötigt Internet.')}</p>
 <button type="button" disabled={busy} onclick={toggle}>{enabled?ui('Remove offline copy','Offlinekopie entfernen'):ui('Enable offline practice','Offline üben aktivieren')}</button>
 {#if prompt}<button type="button" onclick={()=>prompt?.prompt()}>{ui('Install app','App installieren')}</button>{/if}
 <p role="status">{message}</p>
{/if}
<style>button{padding:10px;border-radius:5px;color:var(--good);background:var(--bg);border:1px solid var(--line);cursor:pointer}</style>
