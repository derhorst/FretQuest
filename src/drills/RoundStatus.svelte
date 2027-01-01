<script lang="ts">
  import {tr} from '../i18n/i18n.ts';

  let {seconds,timed,summary,points,streak,best,progress}:{
    seconds?:number;
    timed:boolean;
    summary:string;
    points?:number;
    streak:number;
    best:number;
    progress?:{value:number;max:number};
  }=$props();
</script>

<div class="roundStats">
  {#if seconds!==undefined}
    <strong id="clock" class={{urgent:timed&&seconds<=10}} role="timer" aria-label={timed?tr('Time left'):tr('Endless')}>
      {Math.floor(seconds/60)}:{String(seconds%60).padStart(2,'0')}
    </strong>
  {/if}
  <strong id="progress">{summary}</strong>
  <span id="points">{points===undefined?tr('Endless'):points+tr(' Points')}{tr(' · Streak ')}{streak}</span>
  {#if points!==undefined}<span id="best">{tr('Record · ')}{best||'–'}</span>{/if}
</div>
{#if progress}
  <progress id="bar" max={progress.max} value={progress.value} aria-label={tr('Round progress')}></progress>
{/if}

<style>
  .roundStats{display:flex;align-items:center;gap:4px 16px;flex-wrap:wrap;font:550 14px/1.35 var(--sans);font-variant-numeric:tabular-nums;margin:0 0 8px}
  #clock{font-size:25px;line-height:1.2;color:var(--good);min-width:4ch}
  #clock.urgent{color:var(--bad)}
  #best{margin-left:auto;color:var(--gold)}
  #bar{display:block;width:100%;margin:0 0 14px}
  @media(max-width:600px){
    .roundStats{font-size:13px;gap:3px 8px}
    .roundStats:has(#clock){display:grid;grid-template-columns:auto 1fr auto}
    #clock{grid-row:1/3;font-size:23px}
    #best{grid-column:3;grid-row:1/3}
    #points{grid-column:2}
    #bar{margin-bottom:10px}
  }
</style>
