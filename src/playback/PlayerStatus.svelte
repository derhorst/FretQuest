<script lang="ts">
  import {tr} from '../i18n/i18n.ts';
  import {nextName,streak,boosted,inLead,countProgress} from './practice-state.ts';
  import {ui} from '../progress/profile.ts';
  import {actions,upcoming,progress,verdict,heardNote,level} from './practice-state.ts';
  let expanded=$state(false);
</script>
{#if $boosted}{#key $boosted}<div class="boostToast">↑ {$boosted} BPM</div>{/key}{/if}
<div class="status">
  <div class="target">
    <h2>{$countProgress?ui('Count-in','Einzählen'):$inLead?ui('After lead-in','Nach Vorlauf'):tr("Play now")} {#if $streak>1&&!$inLead}· {$streak}×{/if}</h2>
    <button id="gripButton" onclick={()=> $actions?.showDiagram()} aria-haspopup="dialog" aria-label={tr("Show chord diagram · ")+$upcoming.name} title="Show chord diagram" disabled={!$upcoming.grip}>
      <svg width="20" height="22" viewBox="0 0 20 22" fill="none" stroke="currentColor" aria-hidden="true">
        <path d="M2 3H18M2 10H18M2 17H18M2 3V20M7 3V20M13 3V20M18 3V20"/>
        <circle cx="7" cy="6.5" r="2" fill="currentColor"/><circle cx="13" cy="13.5" r="2" fill="currentColor"/>
      </svg>
    </button>
    <div id="next" class={["big",{idle:$upcoming.idle}]}>{$upcoming.name}</div>
    <div id="nextString">{$upcoming.detail}</div>
  </div>
  <div>
    <h2>{tr('Up next')}</h2>
    <div class="big">{$nextName||'–'}</div>
  </div>
  <div class="heardCard">
    <h2>Heard</h2>
    <div id="heard" class={["big",{idle:!$heardNote}]}>{$heardNote || "–"}</div>
    <div class="bar"><div id="level" style:width={$level+"%"}></div></div>
  </div>
  <div class={["progressCard",{expanded}]}>
    <div class="progressHeading">
      <h2><span class="progressTitle">Progress</span> <span id="progressText">{$progress.done}{tr(" of ")}{$progress.total}</span></h2>
      <button class="breakdown" aria-expanded={expanded} aria-controls="stats" aria-label={tr('Statistics')} title={tr('Statistics')} onclick={()=>expanded=!expanded}>
        <svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" stroke="currentColor" stroke-width="2"><path d="M3 14V9M8 14V3M13 14V6"/></svg>
        <span>Statistics</span>
      </button>
    </div>
    <div class="bar"><div id="progress" style:width={($progress.total?100*$progress.done/$progress.total:0)+"%"}></div></div>
    <div id="verdict" class="verdict {$verdict.kind}" title={$verdict.text}>{$verdict.text}</div>
    <div id="stats" class="sub" hidden={!expanded}>{$progress.details}</div>
  </div>
</div>
