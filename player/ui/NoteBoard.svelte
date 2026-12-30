<script lang="ts">
  import {pitchClassName} from 'fretquest';
  import {tr} from '../src/i18n.ts';
  import {stringLabel} from '../src/string-label.ts';
  import type {Spot} from '../src/fret-quiz.ts';

  let {open,low,high,active,marks,choose}:{
    open:number[]; low:number; high:number; active:number;
    marks:Record<string,'correct'|'wrong'|'hint'>;
    choose:(spot:Spot)=>void;
  }=$props();
  let frets=$derived(Array.from({length:high-low+1},(_,i)=>low+i));
  function reveal(button:HTMLButtonElement){
    button.scrollIntoView({block:'nearest',inline:'center'});
  }
</script>

<div id="neck" role="group" aria-label={tr('Griffbrett')} style:--frets={frets.length}>
  <div class="fret">{tr('Bund')}</div>
  {#each frets as f}
    <div class={["fret",{mark:[3,5,7,9,12,15,17].includes(f)}]}>{f}</div>
  {/each}
  {#each open as _,i}
    {let s = $derived(open.length-1-i)}
    {let name = $derived(stringLabel(open[s],s,open.length))}
    <div class={["string",{active:s===active}]} data-string={s}>{i+1} · {name}</div>
    {#each frets as fret}
      {let midi = $derived(open[s]+fret)}
      {let mark = $derived(marks[s+'-'+fret])}
      <button class={["cell",mark,{active:s===active}]} data-string={s}
        style:--weight={1+i*0.45+'px'}
        aria-label={tr('Saite ')+(i+1)+' ('+name+')'+tr(', Bund ')+fret}
        {@attach mark==='hint'||mark==='correct'?reveal:undefined}
        onclick={()=>choose({string:s,fret,midi})}>
        <span>{mark?pitchClassName(midi%12).replace('#','♯'):''}</span>
      </button>
    {/each}
  {/each}
</div>
