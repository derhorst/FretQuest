<script lang="ts">
  import {matchMessage,matchOptions} from './recording-controls.ts';
  let choice=$derived($matchOptions.length?0:-1);
  import {tr} from '../i18n/i18n.ts';
  import {TimeMap} from './sync.ts';
  import {offsetDraft} from './guide.ts';
  import {guideSetup,guideDraft,previewGuide,videoSummary} from './assistant.ts';

  let initial=$state(0),source=$state(0),target=$state(1),open=$state(false),error=$state('');
  const template=$derived($guideSetup?.templates[source]);
  const preview=$derived(template && previewGuide($guideSetup.map,template,$guideDraft,target));
  const offset=$derived(template?.local&&$guideDraft.every(a=>a.bar===0)
    ?Math.round((($guideDraft[0]?.seconds??template.times[0])-template.times[0])*1000):undefined);

  function shift(ms:number){
    if(offset===undefined)return;
    const pins=offsetDraft(template,$guideSetup.map.duration,ms);
    if(!pins){error=tr('Keep all markers inside the video.');return;}
    error='';
    $guideDraft=pins;
  }

  $effect(()=>{
    const setup=$guideSetup;
    if(!setup)return;
    initial=source=setup.initial;
    target=Math.max(1,Math.floor((setup.map.bars.length-1)*.75));
    open=!setup.map.anchors.length;
    error='';
  });

  function capture(index:number){
    const {map,now}=$guideSetup;
    const temp=new TimeMap(map.bars,map.duration);
    temp.restore($guideDraft);
    if(!temp.pin(index,now())){
      error=tr('The position must be between adjacent confirmed markers.');
      return;
    }
    error='';
    $guideDraft=temp.anchors;
  }
  function apply(){
    if(!preview?.anchors||error)return;
    initial=source;
    $guideSetup.accept(template,preview.anchors);
    open=false;
  }
  function cancel(){
    source=initial;
    error='';
    $guideDraft=$guideSetup.map.anchors.filter(a=>a.confidence===undefined);
  }
</script>
<div id="matchPanel" hidden={!$matchMessage}>
  <div class="controls">
    <strong>Local match</strong>
    <span id="matchInfo" role="status">{$matchMessage}</span>
    <select id="matchChoice" aria-label="Sync suggestions" hidden={!$matchOptions.length} bind:value={choice}>
      {#each $matchOptions as item,i}<option value={i}>{item.label}</option>{/each}
    </select>
    <button id="applyMatch" hidden={!$matchOptions.length} onclick={()=> $matchOptions[choice]?.apply()}>Apply markers</button>
  </div>
</div>
<details id="guide" bind:open>
  <summary>Sync assistant <span class="sub" id="guideSummary">{$guideSetup?videoSummary($guideSetup.map):''}</span></summary>
  <div class="controls">
    <label>Reference <select id="guideSource" bind:value={source} onchange={()=>error=''}>
      {#each $guideSetup?.templates??[] as item,i}<option value={i}>{item.name}</option>{/each}
    </select></label>
    <span class="sub" id="guideLibrary">
      {$guideSetup?.templates.length===1
        ?tr('First open a local recording with the same tab and wait for it to save automatically.')
        :tr('Local markers work best with the same recording. If the intro differs, confirm the first beat.')}
    </span>
  </div>
  {#if offset!==undefined}
    <div class="controls">
      <label>{tr('Shift all bars (ms)')} <input type="number" step="1" value={offset}
        onchange={e=>shift(e.currentTarget.valueAsNumber)}/></label>
      <button onclick={()=>shift(offset!-50)}>−50 ms</button>
      <button onclick={()=>shift(offset!+50)}>+50 ms</button>
      <button onclick={()=>shift(0)}>{tr('Reset offset')}</button>
      <small>{tr('Positive values move the score and grading later. Apply the preview to save.')}</small>
    </div>
  {/if}
  <div class="controls">
    <button id="guideFirst" onclick={()=>capture(0)}>1. Confirm bar 1 here</button>
    <label>2. Reference bar <select id="guideBar" bind:value={target} onchange={()=>error=''}>
      {#each $guideSetup?.map.bars.slice(1)??[] as bar,i}<option value={i+1}>{bar.label}</option>{/each}
    </select></label>
    <button id="guideJump" disabled={preview?.time===undefined} onclick={()=>{if(preview?.time!==undefined)$guideSetup.seek(preview.time);}}>Go to suggestion</button>
    <button id="guideLater" onclick={()=>capture(target)}>Confirm here</button>
  </div>
  <div id="guidePreview" role="status">{error||preview?.text||''}</div>
  <div class="controls">
    <button id="guideApply" onclick={apply} disabled={!preview?.anchors||!!error} class="primary">Apply suggestion</button>
    <button id="guideCancel" onclick={cancel}>Discard draft</button>
    <span class="sub">✓ Confirmed · The grid changes only when you apply the draft. Yellow markers are estimates without video audio analysis.</span>
  </div>
</details>
