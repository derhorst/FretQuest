<script lang="ts">
  import type {Fretboard} from 'fretted';
  import {tr} from '../../src/i18n/i18n.ts';
  import {stringLabel} from '../../src/shared/string-label.ts';
  import {firstFret,type courseTarget} from '../../src/course/course-target.ts';

  let {board,task,frets,wanted,blocked,repeat,hit,miss,selected=$bindable()}:{
    board:Fretboard,task:ReturnType<typeof courseTarget>,frets:number[],wanted?:number,
    blocked:boolean,repeat:boolean,hit:()=>void,miss:(message:string)=>void,selected:Record<number,number>
  }=$props();
  const low=$derived(firstFret(frets));
  const high=$derived(Math.max(low+4,...frets));
  const columns=$derived(high-Math.max(1,low)+1);
  const single=$derived(task.notes.length===1);

  function choose(s:number,f:number){
    if(blocked)return;
    if(single){
      const p=task.positions[0];
      if(p.string===s&&p.fret===f)hit();
      else miss(tr('That was ')+stringLabel(board.midiAt(s,f),s,board.strings,f)+tr('. Give it another try.'));
    }else if(selected[s]===f)delete selected[s];
    else selected[s]=f;
  }
  function check(){
    if(blocked)return;
    for(let s=0;s<6;s++){
      if(selected[s]!==task.positions.find(p=>p.string===s)?.fret){
        miss(tr('Check the string ')+(6-s)+tr(' in the diagram.'));
        return;
      }
    }
    hit();
  }
</script>

{#snippet cell(s:number,f:number)}
  <button class={{wantedString:wanted===s,selected:selected[s]===f}}
    aria-label={tr('string ')+(6-s)+(f?tr(', fret ')+f:tr(', open'))}
    aria-pressed={single?undefined:selected[s]===f} onclick={()=>choose(s,f)}>{f||'○'}</button>
{/snippet}
<p id="guide">{single?tr('Tap the matching fret or ○ for an open string.'):tr('Select one fret per sounding string. Use ○ for open strings and skip ×. Tap again to clear.')}</p>
<div id="board" inert={blocked} style:grid-template-columns={'auto repeat('+columns+',minmax(0,1fr))'}>
  {#each [5,4,3,2,1,0] as s}
    <span class={{wantedString:wanted===s}}>{6-s} · {stringLabel(board.openNotes()[s],s,board.strings)}
      {#if !low}{@render cell(s,0)}{/if}
    </span>
    {#each Array(columns) as _,i}{@render cell(s,Math.max(1,low)+i)}{/each}
  {/each}
</div>
<button id="check" hidden={single} inert={blocked} class="primary" onclick={check}>
  {repeat?task.data+tr(' confirm again'):tr('Check fingering')}
</button>
