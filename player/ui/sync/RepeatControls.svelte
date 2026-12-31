<script lang="ts">
  import {untrack} from 'svelte';
  import {tr} from '../../src/i18n/i18n.ts';
  import {analyzing,repeatSetup,repeatStatus,repeatPreview} from '../../src/sync/repeat-panel.ts';
  import type {TimeMap} from '../../src/sync/sync.ts';

  let previous:TimeMap|undefined;
  let open=$state(false),manual=$state(false),first=$state(0),last=$state(3),missing=$state(1);
  const bars=$derived($repeatSetup?.map.bars.slice(0,-1)??[]);
  const offer=$derived(!!$repeatSetup?.suggestion&&!manual);
  const idle=$derived($repeatStatus.mode==='idle');
  const preview=$derived($repeatSetup && repeatPreview($repeatSetup,manual?{first,end:last+1,missing}:undefined));

  $effect(()=>{
    const setup=$repeatSetup;
    if(!setup)return;
    untrack(()=>{
      if(previous!==setup.map){
        manual=false;
        previous=setup.map;
        first=0;
        last=Math.min(3,bars.length-1);
        missing=1;
      }
      const section=setup.restored??(!manual?setup.suggestion?.sections[0]:undefined);
      if(section){
        first=section.first;
        last=section.end-1;
        missing=section.missing;
        if(setup.restored)manual=true;
      }
      open=!setup.keep&&(manual||!!setup.suggestion);
    });
  });
  $effect(()=>{
    document.body.classList.toggle('practiceRepeat',!idle);
    if(!idle||$repeatStatus.message)open=true;
  });
</script>
<details id="repeatPanel" bind:open hidden={$analyzing} class={{suggested:offer}}>
  <summary>{!idle?tr('Practice version'):offer?tr('Missing repeat detected'):tr('Add missing repeats')}</summary>
  <div id="repeatSetup" hidden={!idle}>
    <div class="controls">
      <span id="repeatInfo" role="status">{preview?.text??''}</span>
      <button id="repeatApply" class="primary" disabled={!preview?.plan}
        onclick={()=>preview?.plan && $repeatSetup.actions.enable(preview.plan)}>
        {offer?tr('Add repeats'):tr('Use practice version')}
      </button>
      <button id="keepOriginal" hidden={!offer} onclick={()=>{$repeatSetup.actions.keep();open=false;}}>Keep original</button>
      <label><input id="repeatManual" type="checkbox" bind:checked={manual}> Choose section manually</label>
    </div>
    <div id="repeatRange" hidden={!manual}>
      <div class="controls">
        <label>From <select id="repeatFirst" bind:value={first}>
          {#each bars as bar,i}<option value={i}>{bar.label}</option>{/each}
        </select></label>
        <label>Through <select id="repeatLast" bind:value={last}>
          {#each bars as bar,i}<option value={i}>{bar.label}</option>{/each}
        </select></label>
        <label>Missing bars <input id="repeatMissing" type="number" min="1" step="1" bind:value={missing}></label>
      </div>
      <div class="sub">Select the entire repeat in the tab and enter the number of bars missing from the recording. Check the markers at the start and just after the section.</div>
    </div>
  </div>
  <div id="repeatMessage" role="status">{$repeatStatus.message}</div>
  <div id="repeatRunning" class="controls" hidden={$repeatStatus.mode!=='active'}>
    <button id="repeatPreview" onclick={()=> $repeatSetup.actions.preview()}>Preview transition</button>
    <button id="repeatOff" onclick={()=> $repeatSetup.actions.disable()}>Restore original</button>
    <span class="sub">Switch to the original to edit markers.</span>
  </div>
</details>
