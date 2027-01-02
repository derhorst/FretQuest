<script lang="ts">
  import type {Lesson} from './course.ts';
  import {handMarks,type RhythmPlan} from './rhythm-practice.ts';
  import {ui} from '../progress/profile.ts';

  let {lesson,plan,shown,slot}:{lesson:Lesson;plan:RhythmPlan;shown:number;slot:number}=$props();
  const marks=$derived(handMarks(lesson,plan,shown));
  const current=$derived(slot>=0?slot:plan.slots[shown%plan.perBar]);
</script>

<div class="hand" role="group" aria-label={ui('Beat','Zählzeit')}>
  <div class="strip">
    {#each plan.counts as count,i}
      <div class={{active:current===i,weak:i%plan.division!==0,play:plan.slots.includes(i)}} aria-current={current===i?'step':undefined}>
        <span>{count}</span>
        {#if marks}<b>{marks[i]}</b>{/if}
      </div>
    {/each}
  </div>
  {#if marks}
    <small>{lesson.strum
      ?lesson.strum.includes('-')?ui('↓ Down · ↑ Up · – Let ring','↓ Ab · ↑ Auf · – Klingen lassen')
        :ui('↓ Down on the click · ↑ Up between clicks','↓ Ab beim Klick · ↑ Auf zwischen den Klicks')
      :ui('p Thumb · i Index · m Middle · a Ring','p Daumen · i Zeige · m Mittel · a Ring')}</small>
  {/if}
</div>

<style>
  .hand{flex:1 1 200px;max-width:330px;font-variant-numeric:tabular-nums;color:var(--muted);text-align:center}
  .strip{display:flex;gap:3px}
  .strip div{flex:1;display:grid;place-items:center;line-height:1.15;padding:4px 0;border-radius:4px;min-height:33px;border:1px solid var(--line);font-size:13px}
  .strip .weak{border-top-style:dashed}
  .strip .play{font-weight:750;color:var(--text);border-bottom:3px solid var(--accent)}
  .strip .active{color:var(--black);background:var(--brass);border-color:var(--brass)}
  .strip b{font-size:17px}
  .hand small{font-size:12px;letter-spacing:normal;text-transform:none;color:inherit}
  @container (max-width:620px){.hand{order:1;flex-basis:100%;max-width:none}}
</style>
