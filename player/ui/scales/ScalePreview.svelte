<script lang="ts">
  import type {Exercise} from '../../src/scales/scale-panel.ts';
  import {pattern} from '../../src/scales/pattern.ts';
  import {scalePattern} from '../../src/scales/scales.ts';
  import {tr} from '../../src/i18n/i18n.ts';

  let {exercise:e}:{exercise:Exercise}=$props();
  const steps=$derived(scalePattern(e.root,e.name,e.octaves,e.box));
  const grid=$derived(pattern(steps,e.root));
  const active=$derived(new Set(e.segment?steps.slice(e.segment.first-1,e.segment.last):steps));
  const width=$derived((grid.high-grid.low+1)*16);
</script>

<svg class="scaleThumb" viewBox={`-1 -1 ${width+2} 57`} aria-hidden="true">
  {#each Array(6) as _,i}
    <path d={`M${grid.low?0:16} ${5+i*9}H${width}`} stroke-width={0.65+i*.12}/>
  {/each}
  {#each Array(grid.high-grid.low+2) as _,i}
    {#if grid.low+i>0}
      <path d={`M${i*16} 5V50`} stroke-width={grid.low+i===1?2:1}/>
    {/if}
  {/each}
  {#each grid.cells as c}
    {#if c.inScale}
      <circle cx={(c.fret-grid.low)*16+8} cy={5+(5-c.string)*9} r={c.used?3.5:2.5}
        fill={c.fret?'var(--finger-'+c.finger+')':'var(--panel)'}
        opacity={active.has(String(6-c.string)+c.fret)?1:.28}
        stroke={c.root?'var(--gold)':c.fret?'none':'white'} stroke-width="1.5"/>
    {/if}
  {/each}
</svg>
<span>{tr('Fret')} {Math.max(grid.low,1)}–{grid.high}</span>
<style>
  svg {width:78px;height:52px;display:block;--line:#81705b;--panel:#231d18;--gold:#ffcf77;background:var(--panel);border-radius:3px;padding:3px}
  path {stroke:var(--line)}
  span {display:block;text-align:center;color:var(--muted);font-size:10px}
</style>
