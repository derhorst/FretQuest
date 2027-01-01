<script lang="ts">
  import type {Lesson} from './course.ts';
  import {type lessonMeter,pickingFinger} from './lesson-rhythm.ts';
  import {ui} from '../progress/profile.ts';

  let {lesson,meter,shown}:{lesson:Lesson;meter:ReturnType<typeof lessonMeter>;shown:number}=$props();
  const current=$derived(shown%meter.perBar);
  const slot=$derived(meter.attacks[current]?.slot??current);
  const marks=$derived.by(()=>{
    if(lesson.strum)return [...lesson.strum].map(d=>d==='D'?'↓':d==='U'?'↑':'–');
    const start=shown-current;
    return lesson.steps.slice(start,start+meter.perBar).map(step=>pickingFinger(step).symbol);
  });
</script>

<div class="hand" role="group" aria-label={ui('Picking hand','Anschlaghand')}>
  <div class="strip">
    {#each marks as mark,i}
      <div class={{active:slot===i,skip:mark==='–'}} aria-current={slot===i?'step':undefined}>
        <small>{marks.length===8?(i%2?'&':i/2+1):i+1}</small>
        <b>{mark}</b>
      </div>
    {/each}
  </div>
  <small>{lesson.strum
    ?ui('↓ Down · ↑ Up · – Let ring','↓ Ab · ↑ Auf · – Klingen lassen')
    :ui('p Thumb · i Index · m Middle · a Ring','p Daumen · i Zeige · m Mittel · a Ring')}</small>
</div>

<style>
  .hand{max-width:330px;margin:10px auto;color:var(--muted);text-align:center}
  .strip{display:flex;gap:3px;margin-bottom:4px}
  .strip div{flex:1;display:grid;place-items:center;line-height:1.15;padding:4px 0;border-radius:4px;border:1px solid var(--line);font-size:18px;color:var(--text)}
  .strip .skip{color:var(--muted);border-style:dashed}
  .strip .active{color:var(--black);background:var(--brass);border-color:var(--brass)}
  .hand small{font-size:12px;letter-spacing:normal;text-transform:none;color:inherit}
</style>
