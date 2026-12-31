<script lang="ts">
 import {completeBlock} from '../progress/setlist.ts';
 import {onMount} from 'svelte';
 import {currentSession,sessionKey,runSession,nextBlock,saveSession} from '../progress/training.ts';
 import {ui,save,read,pauseGame} from '../progress/profile.ts';
 let session=$state(currentSession());
 let current=$derived(session?.blocks[session.pos]);
 let active=$state(false);
 let summary=$state<{completed:number;total:number}>();
 function close(){
   sessionStorage.removeItem(sessionKey);
   active=false;
   session=undefined;
 }
 function advance(completed=false){
   if(!session)return;
   if(completed)completeBlock(session.blocks[session.pos],session.pos);
   const next=nextBlock(session,completed);
   if(!next){
     summary={completed:session.finished+Number(completed),total:session.blocks.length};
     if(summary.completed===summary.total)save('sessions',read('sessions',0)+1);
     close();
     $pauseGame();
     return;
   }
   active=false;
   runSession(next);
 }
 function persist(){if(active&&session)saveSession(session);}
 onMount(()=>{
   // The chord game runs its own one-minute clock from the first correct attack.
   active=!!current&&!current.href.startsWith('chords.html?rounds=');
   if(!active)return;
   const timer=setInterval(()=>{
     if(!active||!session||session.paused||document.hidden||document.querySelector('dialog[open]'))return;
     if(--session.left<=0){clearInterval(timer);advance(true);}
     else persist();
   },1000);
   return ()=>clearInterval(timer);
 });
</script>
{#if active&&session&&current}
 <aside class="session">
   <strong>{session.pos+1}/{session.blocks.length} · {current.name} · {Math.floor(session.left/60)}:{String(session.left%60).padStart(2,'0')}</strong>
   <button onclick={()=>{if(session){session.paused=!session.paused;persist()}}}>{session.paused?ui('Resume timer','Timer starten'):ui('Pause timer','Timer pausieren')}</button>
   <button onclick={()=>advance()}>{ui('Skip','Weiter')} ›</button><button onclick={close}>{ui('End plan','Plan beenden')}</button>
 </aside>
{:else if summary!==undefined}
 <aside class="session">{ui('Session complete','Training beendet')} · {summary.completed}/{summary.total} <a href="progress.html">{ui('View progress','Fortschritt anzeigen')} →</a><button onclick={()=>summary=undefined}>×</button></aside>
{/if}
<style>
 .session{display:flex;justify-content:center;align-items:center;gap:6px;flex-wrap:wrap;padding:6px;background:var(--panel);color:var(--accent);font-size:14px}
 button,.session a{font:inherit;border:1px solid var(--line);background:var(--bg);border-radius:5px;color:var(--good);padding:7px;cursor:pointer}
</style>
