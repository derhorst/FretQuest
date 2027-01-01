<script lang="ts">
 import {activeSetlist,advanceSetlist,checklistKey,endSetlist,enterSetlist,refreshSelection,setlistHome,tickSession,updateSession} from '../progress/setlist.ts';
 import {setlistAction} from './setlist-action.ts';
 import {ui} from '../progress/profile.ts';

 function restore(){
   enterSetlist(location.pathname.split('/').pop()+location.search);
 }
 restore();
 const session=$derived($activeSetlist?.session);
 const current=$derived($activeSetlist?.block);
 // Chord changes use their own one-minute clock from the first correct attack.
 const timed=$derived(session&&!current?.href.startsWith('chords.html?rounds='));
 const last=$derived(session&&session.pos===session.blocks.length-1);
 const running=$derived(timed&&session&&!session.paused&&session.left>0);
 $effect(()=>{
   if(!running)return;
   const timer=setInterval(()=>{
     if(!document.hidden&&!document.querySelector('dialog[open]'))tickSession();
   },1000);
   return ()=>clearInterval(timer);
 });
</script>
<svelte:window onpageshow={e=>{if(e.persisted)$activeSetlist?.selection?refreshSelection():restore()}}
 onstorage={e=>{if(!e.key||e.key===checklistKey)refreshSelection()}}/>
{#if timed&&session&&current}
 <aside class="session">
   <a href={setlistHome}>{ui('Today’s setlist','Heutige Setlist')}</a>
   <strong>{session.pos+1}/{session.blocks.length} · {current.name} {session.completed?'✓':''}</strong>
   {#if session.left}
     <span>{Math.floor(session.left/60)}:{String(session.left%60).padStart(2,'0')}</span>
     <button onclick={()=>{if(session)updateSession({...session,paused:!session.paused})}}>{session.paused?ui('Resume timer','Timer starten'):ui('Pause timer','Timer pausieren')}</button>
   {:else}
     <span role="status">{ui('Time’s up','Zeit abgelaufen')}</span>
   {/if}
   {#if session.completed}
     {#if last}
       <span>{ui('Session complete','Training beendet')} · {session.finished+1}/{session.blocks.length}</span>
       <a href="progress.html">{ui('View progress','Fortschritt anzeigen')}</a>
     {/if}
     <button class="continue" onclick={advanceSetlist}>{$setlistAction?.label}</button>
   {:else}
     <button onclick={advanceSetlist}>{ui('Skip','Überspringen')} ›</button>
   {/if}
   {#if !last||!session.completed}<button onclick={endSetlist}>{ui('End plan','Plan beenden')}</button>{/if}
 </aside>
{/if}
<style>
 .session{display:flex;justify-content:center;align-items:center;gap:8px;flex-wrap:wrap;padding:6px;background:var(--panel);color:var(--accent);font-size:14px}
 .session a{color:inherit;text-underline-offset:3px}
 .session span{font-variant-numeric:tabular-nums}
 button{font:inherit;border:1px solid var(--line);background:var(--bg);border-radius:5px;color:var(--good);padding:7px;cursor:pointer}
 .continue{background:var(--brass);color:var(--black);font-weight:650}
</style>
