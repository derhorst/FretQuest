<script lang="ts">
  import {tr} from '../../src/i18n/i18n.ts';
  import {gridSelection,gridData} from '../../src/scales/scale-grid.ts';
  import {roots} from '../../src/scales/scales.ts';
  let filter=$derived($gridSelection?.current.name??'Major');
  let exact=$derived(!!($gridSelection?.current.segment || $gridSelection?.current.box));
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
      <div class="bestList">
        <select aria-label={tr('Scale')} bind:value={filter}>
          {#each grid.rows as row}<option value={row.name}>{tr(row.name)}</option>{/each}
        </select>
        {#each grid.rows.filter(r=>r.name===filter) as row}
          {#each row.cells as cell,i}
            {#if cell}<button onclick={()=>$gridSelection.start(i,row.name,cell.variant)}>{roots[i]} · {cell.value}{cell.record?' BPM':''}</button>
            {:else}<span>{roots[i]} · {tr('N/A')}</span>{/if}
          {/each}
        {/each}
      </div>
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
<style>
  .bestList{display:none}
  @media(max-width:700px){
    #matrix table{display:none}
    #matrix .bestList{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px;padding:4px}
    #matrix .bestList select{grid-column:1/-1}
    #matrix .bestList button{width:auto;min-width:0;height:44px;font-size:14px}
  }
</style>
