<script lang="ts">
  import {ui} from '../progress/profile.ts';
  import {displaySong,type Info} from '../library/song-meta.ts';
  import {sourceLabel} from '../sync/community-catalog.ts';
  import {tabSource} from '../sync/tab-source.ts';
  import {tabInfo,type TabChoice} from './tab-import.ts';

  let {choice,info,video,audio}:{choice:TabChoice;info?:Info;video?:string|null;audio?:File}=$props();
  const item=$derived(choice.source);
  const shared=$derived('shared' in item?item.shared:undefined);
  const link=$derived(tabSource(item.tabUrl??shared?.url));
  const name=$derived(info?.title?info:shared??('listing' in item?item.listing:undefined)??tabInfo(link));
  const title=$derived(name?displaySong(name):'recordingId' in item?sourceLabel(item):ui('Import tab','Tab importieren'));
</script>

<section class="box">
  <div class="line">
    <h3>{title}</h3>
    <a href={choice.origin}>← {choice.origin==='#add'?ui('Back to files','Zurück zu den Dateien'):ui('Back to results','Zurück zu den Ergebnissen')}</a>
  </div>
  <div class="line">
    {#if shared}<small>{shared.credit} · {shared.license}</small>{/if}
    {#if link}
      <a class="source" href={link} title={link} target="_blank" rel="noopener noreferrer nofollow ugc" referrerpolicy="no-referrer">
        {ui('Open source','Quelle öffnen')} · {new URL(link).hostname} ↗
      </a>
    {/if}
    {#if audio}
      <small>{ui('Recording','Aufnahme')} · {audio.name}</small>
    {:else if video}
      <a href={'https://youtu.be/'+video} target="_blank" rel="noopener noreferrer nofollow ugc">
        YouTube · {video} ↗
      </a>
    {/if}
  </div>
</section>
<style>
  h3{flex:1 1 200px}
  a{color:var(--accent);font-weight:600;font-size:14px;overflow-wrap:anywhere}
  .source{background:var(--tint);border:1px solid var(--accent);padding:8px 12px;border-radius:var(--radius);text-decoration:none}
  .source:hover{text-decoration:underline}
</style>
