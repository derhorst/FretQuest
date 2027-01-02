<script lang="ts">
  import {onDestroy} from 'svelte';
  import {ui} from '../progress/profile.ts';
  import {fileId} from '../library/file-id.ts';
  import {videoId} from '../sync/youtube.ts';
  import {endpoint} from '../sync/community-session.ts';
  import {transport} from '../sync/community-client.ts';
  import {recordingTabs,type RecordingTab} from '../sync/community-catalog.ts';
  import type {TabChoice} from './tab-import.ts';
  import {feedbackText} from '../sync/community-labels.ts';
  import TabLink from '../sync/TabLink.svelte';

  let {audio,add,scoreIds,importSource}:{audio:File[];importSource:(selection:TabChoice)=>void;add:(files:File[])=>Promise<void>;scoreIds:string[]}=$props();
  let selected=$state.raw<File>(),video=$state(''),message=$state(''),busy=$state(false);
  let rows=$state.raw<RecordingTab[]>([]);
  let recording=$state.raw<Pick<TabChoice,'video'|'audio'>>({});
  let pending:AbortController|undefined;
  const file=$derived(selected??(audio.length===1&&!video?audio[0]:undefined));
  function reset(){
    pending?.abort();
    pending=undefined;
    rows=[];
    message='';
    busy=false;
  }
  onDestroy(reset);
  async function search(){
    if(busy)return;
    const id=videoId(video);
    if(!file&&!id)return;
    reset();
    busy=true;
    const controller=pending=new AbortController();
    try{
      recording=file?{audio:file}:{video:id!};
      const recordingId=file?await fileId(await file.arrayBuffer()):'youtube.'+id;
      if(controller.signal.aborted)return;
      const data=await transport(endpoint,'',controller.signal)('sources',{version:1,recordingId});
      if(controller.signal.aborted)return;
      rows=recordingTabs(data,recordingId);
      message=rows.length?ui('Choose a tab to import with this recording.',
        'Wähle einen Tab für den Import mit dieser Aufnahme.'):
        ui('No tab sources shared for this recording yet.','Für diese Aufnahme gibt es noch keine Tab-Quellen.');
    }catch{if(!controller.signal.aborted)message=ui('Could not search for tabs. Please try again.','Tab-Suche fehlgeschlagen. Versuche es erneut.');}
    finally{if(controller===pending){pending=undefined;busy=false;}}
  }
</script>

<details class="box" ontoggle={e=>{if(!e.currentTarget.open)reset()}}>
  <summary>{ui('Find tabs for a recording','Tabs zu einer Aufnahme finden')}</summary>
  <div class="stack">
    <small>{ui('Search sends only the recording hash or YouTube ID. This can identify the song. Your audio stays on this device.',
      'Die Suche sendet nur den Aufnahme-Hash oder die YouTube-ID. Diese können den Song verraten. Die Audiodatei bleibt auf diesem Gerät.')}</small>
    <div class="line">
      {#if audio.length}
        <select aria-label={ui('Recording','Aufnahme')} value={file?audio.indexOf(file):-1}
          onchange={e=>{reset();selected=audio[Number(e.currentTarget.value)];video=''}}>
          <option value={-1} disabled>{ui('Choose recording','Aufnahme auswählen')}</option>
          {#each audio as item,i}<option value={i}>{item.name}</option>{/each}
        </select>
      {/if}
      <label class="file">{ui('Choose audio','Audio auswählen')}
        <input type="file" accept="audio/*,.flac,.ogg,.opus,.mp3" onchange={e=>{
          const input=e.currentTarget,f=input.files?.[0];
          if(f){reset();selected=f;video='';if(!audio.includes(f))void add([f]);}
          input.value='';
        }}/>
      </label>
      <span>{ui('or','oder')}</span>
      <input type="url" aria-label={ui('YouTube link for tab search','YouTube-Link zur Tab-Suche')}
        placeholder="https://youtu.be/…" bind:value={video} oninput={()=>{reset();selected=undefined}}/>
      <button disabled={busy||(!file&&!videoId(video))} onclick={search}>
        {busy?ui('Searching…','Suche …'):ui('Find tabs','Tabs suchen')}
      </button>
    </div>
    {#if message}<small role="status">{message}</small>{/if}
    {#each rows as row}
      <div>
        <div class="line">
          <TabLink url={row.tabUrl}/>
          {#if !scoreIds.length}
            <button onclick={()=>importSource({source:row.timing??row,origin:'#add',...recording})}>
              {ui('Import','Importieren')} →
            </button>
          {/if}
        </div>
        {#if row.related}
          <small>{ui('Linked video. The shared timing belongs to a different recording.',
            'Verknüpftes Video. Die geteilten Marker gehören zu einer anderen Aufnahme.')}</small>
        {/if}
        <small>{feedbackText(row)} · {scoreIds.includes(row.scoreId)?ui('Matches your score','Passt zu deiner Partitur'):ui('Score','Partitur')+' '+row.scoreId.slice(0,8)}</small>
      </div>
    {/each}
  </div>
</details>
<style>
  summary{cursor:pointer;color:var(--accent);font-weight:650}
  .stack{margin-top:12px}
  select{max-width:100%}
  input[type=url]{flex:1;min-width:min(100%,170px)}
</style>
