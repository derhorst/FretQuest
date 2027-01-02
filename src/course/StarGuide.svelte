<script lang="ts">
  import {ui} from '../progress/profile.ts';
  import {maxStars,starThresholds,xpPerStar} from './lesson-rating.ts';
  let {earned=0}:{earned?:number}=$props();
</script>

<div class="starGuide">
  <ol>
    {#each starThresholds as percent,i}
      <li class={{earned:i<earned}} aria-current={i+1===earned?'step':undefined}>
        <b>{i+1} ★</b>
        {percent?percent+' %':ui('Finish','Fertig')}
      </li>
    {/each}
  </ol>
  {#if !earned}
    {ui('Finish the whole exercise for one star. Your hit rate determines the rest. Five stars require a perfect run without hints.',
      'Für die ganze Übung gibt es einen Stern. Die Trefferquote entscheidet über die weiteren Sterne. Für fünf Sterne brauchst du einen fehlerfreien Durchgang ohne Tipps.')}
    {ui('Each new star earns ','Jeder neue Stern bringt ')}{xpPerStar} XP.
  {:else if earned===maxStars}
    {ui('Perfect run without hints!','Fehlerfrei und ohne Tipps!')}
  {:else if earned===maxStars-1}
    {ui('For five stars, play without mistakes or hints.','Für fünf Sterne spiele ohne Fehler und ohne Tipps.')}
  {:else}
    {ui('Next star at ','Nächster Stern ab ')}{starThresholds[earned]} % {ui('accuracy.','Trefferquote.')}
  {/if}
</div>

<style>
  .starGuide{max-width:440px;margin:12px auto 0;text-align:center;font-size:14px;line-height:1.4}
  ol{display:flex;list-style:none;padding:0;gap:4px;margin:0 0 8px}
  li{flex:1;padding:5px 0;border-top:3px solid var(--line);font-size:13px;font-variant-numeric:tabular-nums}
  b{display:block;font-size:15px}
  .earned{border-color:var(--good);color:var(--good)}
  [aria-current]{background:color-mix(in srgb,var(--good) 10%,transparent)}
</style>
