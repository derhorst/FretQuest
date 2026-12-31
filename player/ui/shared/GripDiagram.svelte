<script lang="ts">
  import type {Fretboard} from 'fretted';
  import {drawGrip} from '../../src/shared/grip.ts';
  import type {GripNote} from '../../src/shared/fingering.ts';
  import {tr} from '../../src/i18n/i18n.ts';

  let {id,board,positions,name,nearby,flagged=[],description=$bindable('')}:{
    id:string,board:Fretboard,positions:readonly GripNote[],name:string,nearby?:number[],flagged?:number[],description?:string
  }=$props();
  let svg:SVGSVGElement;
  let label=$state('');
  $effect(()=>{
    svg.replaceChildren();
    const {legend,barre}=drawGrip(svg,positions,board,nearby,flagged);
    label=name+' · '+legend.join(', ');
    description=(barre?tr('Barre · '):'')+name+'\n'+legend.join('\n');
  });
</script>
<svg bind:this={svg} {id} role="img" aria-label={label}></svg>
