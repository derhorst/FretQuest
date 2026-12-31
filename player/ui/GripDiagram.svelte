<script lang="ts">
  import type {Fretboard} from 'fretquest';
  import {drawGrip} from '../src/grip.ts';
  import type {GripNote} from '../src/fingering.ts';
  import {tr} from '../src/i18n.ts';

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
