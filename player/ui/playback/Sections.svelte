<script lang="ts">
 import {actions,barHistory,coachedBar} from '../../src/playback/practice-state.ts';
 import {takeState} from '../../src/playback/take.ts';
 import {toughest,type Section} from '../../src/playback/sections.ts';
 import {ui} from '../../src/progress/profile.ts';
 const hardest=$derived(toughest($barHistory));
 const label=(b:Section)=>ui('Bar ','Takt ')+b.number+' · '+b.errors+'/'+(b.hits+b.errors)+ui(' timing or playing errors',' Timing- oder Spielfehler')+' · '+ui('Best','Bestes Tempo')+' '+(b.best?b.best+'%':'—');
</script>
<div class="trainer">
 {#if $barHistory.length}
  <div class="heat" aria-label={ui('Errors by bar','Fehler pro Takt')}>
   {#each $barHistory as bar}
    <button aria-label={label(bar)} title={label(bar)} style:background={bar.errors?'color-mix(in srgb, #f65271 '+(25+75*bar.errors/(bar.errors+bar.hits))+'%, var(--panel))':bar.hits?'#248577':'var(--line)'} onclick={()=> $actions.trainBar(bar)}></button>
   {/each}
  </div>
  <div class="tools">
   <small>{ui('Select a bar · red = errors','Takt wählen · Rot = Fehler')}</small>
   {#each hardest as b}<button title={label(b)} onclick={()=> $actions.trainBar(b)}>{ui('Bar ','Takt ')}{b.number} · {b.errors} ✕</button>{/each}
   {#if $coachedBar}<b>{ui('Bar ','Takt ')}{$coachedBar.number} · {$coachedBar.passes}/2 · {Math.round($coachedBar.rate*100)}%</b>{/if}
  </div>
 {/if}
 <div class="tools">
   <button onclick={()=> $actions.recordTake()}>{$takeState==='recording'||$takeState==='playing'?ui('■ Stop','■ Stopp'):ui('● Record guitar','● Gitarre aufnehmen')}</button>
   {#if $takeState==='ready'}
    <button onclick={()=> $actions.hearTake()}>{ui('Listen with backing','Mit Begleitung anhören')}</button>
    <button onclick={()=> $actions.clearTake()}>{ui('Discard','Verwerfen')}</button>
   {:else if $takeState==='error'}{ui('Recording unavailable','Aufnahme nicht verfügbar')}
   {:else}<small>{ui('Local backing only · headphones recommended · temporary take','Nur lokale Begleitung · Kopfhörer empfohlen · temporäre Aufnahme')}</small>{/if}
 </div>
</div>
<style>
 .trainer{margin:8px 0}
 .heat{display:flex;gap:2px;overflow:auto;min-width:0}
 .heat button{flex:1;min-width:6px;min-height:23px;border:0;border-radius:4px;padding:0}
 .heat button:hover{outline:2px solid var(--text);outline-offset:-2px}
 @media(pointer:coarse){.heat button{min-width:28px;min-height:40px}}
 .tools{display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-top:6px}
 small{color:var(--muted)}
 b{color:var(--good)}
</style>
