<script lang="ts">
  import SetlistReturn from '../shared/SetlistReturn.svelte';
  import StrumHint from '../shared/StrumHint.svelte';
  import {setlistAction} from '../shell/setlist-action.ts';
  import {advanceSetlist} from '../progress/setlist.ts';
  import Sections from './Sections.svelte';
  import MicPrompt from '../shared/MicPrompt.svelte';
  import Result from '../shared/Result.svelte';
  import {loopRange,performanceResult,playerView,songLoop,songReport,barHistory,songBook} from './practice-state.ts';
  import {ui} from '../progress/profile.ts';
  import {actions,pauseMenu,exerciseDone,countProgress,playLabel,playDisabled,testSignal,videoLoading} from './practice-state.ts';
  import {tr} from '../i18n/i18n.ts';
  const scales=new URLSearchParams(location.search).has('scales');
  const starting=$derived($videoLoading==='starting');
  function openSettings(){
    $pauseMenu();
    document.querySelector<HTMLDialogElement>('#settings')?.showModal();
  }
</script>
<div class="controls playLine">
  <label>Mode<select id="mode" disabled={!!$videoLoading} onchange={e=>$actions?.changeMode(e.currentTarget.value)}><option value="wait">Wait for the right notes</option><option value="tempo">Play in time</option><option value="rank">Play for points</option></select></label>
  <div id="transport" class="controls">
    <label id="speedLabel">Tempo<select id="speed" disabled={!!$videoLoading} onchange={e=>$actions?.changeSpeed(Number(e.currentTarget.value))}><option value="0.5">50 %</option><option value="0.6">60 %</option><option value="0.75">75 %</option><option value="0.85">85 %</option><option value="1" selected>100 %</option></select></label>
    <button id="play" class={{primary:true,counting:!!$countProgress||starting}} disabled={$playDisabled&&!starting}
      aria-label={starting?ui('Cancel start','Start abbrechen'):$countProgress?ui('Stop count-in','Einzählen stoppen')+' · '+$countProgress:undefined}
      title={starting?ui('Cancel start','Start abbrechen'):!$playLabel?tr('Loading sounds…'):undefined}
      onclick={()=> $actions?.play()}>{starting?tr('Starting…'):$videoLoading?tr('Loading YouTube…'):$countProgress||$playLabel||tr('Play')}</button>
  </div>
  <button data-dialog="settings" onclick={openSettings} aria-haspopup="dialog" aria-label={ui('Playback settings','Wiedergabeeinstellungen')}>
    <svg aria-hidden="true" width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round">
      <path d="M3 8v4M7.5 4v12M12 2v16M16.5 6v8"/>
    </svg>
    <span>Audio</span>
  </button>
</div>
 {#if $actions&&!$testSignal&&!$exerciseDone&&$playerView!=='edit'}<MicPrompt/>{/if}
 {#if !scales&&$playerView==='practice'}
  {#if $songLoop}
    {let part=$derived($songBook?.parts.find(p=>p.start===$songLoop?.start&&p.end===$songLoop?.end))}
    <div class="practiceLoop" role="status">
      <strong>{part?part.name+' · ':''}{#if $songLoop.end===$songLoop.start+1}{ui('Bar','Takt')} {$barHistory[$songLoop.start]?.number}{:else}{ui('Bars','Takte')} {$barHistory[$songLoop.start]?.number}–{$barHistory[$songLoop.end-1]?.number}{/if}</strong>
      {#if $songLoop.kind!=='loop'}
        <span>{ui('Clean passes','Fehlerfrei')} · {$songLoop.clean}/2</span>
      {/if}
      {#if $songLoop.lead&&$barHistory[$songLoop.start]?.leadTime!==undefined}<span>{ui('1 lead-in bar','1 Takt Vorlauf')}</span>{/if}
      {#if $songReport}<span>{ui('Last pass','Zuletzt')} · {$songReport.counts.onTime}/{$songReport.total}</span>{/if}
      <button onclick={()=> $actions.showOverview()}>{ui('End loop','Schleife beenden')}</button>
    </div>
  {:else}
  <Sections/>
  <div class="loopTools">
    <small>{ui('Mark A and B during playback to repeat a section.','Setze A und B beim Abspielen, um den Abschnitt zu wiederholen.')}</small>
    <button onclick={()=> $actions.markLoop('a')}>A · {$loopRange.a?.toFixed(1)??ui('Start','Start')}</button>
    <button onclick={()=> $actions.markLoop('b')}>B · {$loopRange.b?.toFixed(1)??ui('End','Ende')}</button>
    <button disabled={$loopRange.a===undefined} onclick={()=> $loopRange={}}>{ui('Clear loop','Schleife löschen')}</button>
    <button onclick={()=> $actions.reviewMistake()}>{ui('Review mistake','Fehler üben')}</button>
  </div>
  {/if}
 {/if}
 {#if $exerciseDone&&$performanceResult}<Result {...$performanceResult}/>{/if}
{#if $exerciseDone&&$setlistAction}<p>{$setlistAction.detail}</p>{/if}
<div class="finishButtons"  hidden={!$exerciseDone} id="exerciseEnd">
  <button id="repeatExercise" onclick={()=> $actions.repeatExercise()}>Repeat</button>
  <button id="advance" title={$setlistAction?.detail??(scales?tr("Next root note"):tr("My songs"))}
    onclick={()=> $setlistAction?advanceSetlist():$actions.advance()}>{$setlistAction?.label??tr('Next')}</button>
  <StrumHint/>
  <SetlistReturn/>
</div>
<details class="scalesOnly" id="patternPanel" open><summary>Show or hide scale pattern</summary><div id="scalePattern"></div></details>
<style>
  .practiceLoop{display:flex;align-items:center;gap:6px 16px;flex-wrap:wrap;font-size:14px;padding-block:6px}
  .practiceLoop strong{color:var(--good)}
  .practiceLoop button{margin-left:auto}
</style>
