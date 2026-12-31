<script lang="ts">
  import {tr} from '../src/i18n.ts';
  import {gridSelection,gridData} from '../src/scale-grid.ts';
  import {roots} from '../src/scales.ts';
  let exact=$derived(!!$gridSelection?.current.segment);
  let grid=$derived.by(()=>{
    if(!$gridSelection)return;
    try{return gridData($gridSelection.current,exact);}catch{return;}
  });
</script>
<dialog id="records" aria-labelledby="recordsTitle">
  <form method="dialog"><button>Close</button></form>
  <h2 id="recordsTitle">Personal bests in BPM</h2>
  <p>Select a tempo to start that exercise. A dash means you have no record yet.</p>
  <label class="check"><input type="checkbox" id="exactVariant" bind:checked={exact}> Current exercise only</label>
  <p id="recordsHint" class="sub">{grid?.hint??''}</p>
  <div id="matrix">
    {#if grid}
      <table>
        <thead><tr><th scope="col">{tr('Scale')}</th>{#each roots as root}<th scope="col">{root}</th>{/each}</tr></thead>
        <tbody>
          {#each grid.rows as row}
            <tr>
              <th scope="row">{tr(row.name)}</th>
              {#each row.cells as cell,i}
                {#if cell}
                  <td><button class={{record:cell.record}} title={cell.title}
                    aria-label={cell.title+tr(' · Start exercise')}
                    onclick={()=>$gridSelection.start(i,row.name,cell.variant)}>{cell.value}</button></td>
                {:else}
                  <td title={tr('Not enough notes for this section')}>{tr('N/A')}</td>
                {/if}
              {/each}
            </tr>
          {/each}
        </tbody>
      </table>
    {:else if $gridSelection}
      {tr('Personal bests unavailable in this browser.')}
    {/if}
  </div>
  <a class="home" href="./"><span aria-hidden="true">←</span> Main menu</a>
</dialog>
