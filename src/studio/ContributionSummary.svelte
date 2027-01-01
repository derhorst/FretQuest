<script lang="ts">
  import {ui} from '../progress/profile.ts';
  import {displaySong} from '../library/song-meta.ts';
  import {sourceLabel,type CatalogSong} from '../sync/community-catalog.ts';
  import TabLink from '../sync/TabLink.svelte';
  import VideoLinks from '../sync/VideoLinks.svelte';
  import {videosFor} from './community-import.ts';
  let {item,origin,needScore}:{item:CatalogSong;origin:string;needScore:boolean}=$props();
</script>

<section class="box">
  <div class="line">
    <h3>{item.listing?displaySong(item.listing):sourceLabel(item)}</h3>
    <a href={origin}>← {ui('Back to contributions','Zurück zu den Beiträgen')}</a>
  </div>
  <div>
    <TabLink url={item.tabUrl}/>
    <VideoLinks ids={videosFor(item)}/>
    {#if needScore}
      <small>{ui('Choose the matching score or paste the tab. Files stay on this device.',
        'Wähle die passende Partitur oder füge den Tab ein. Die Dateien bleiben auf diesem Gerät.')}</small>
    {/if}
    {#if !item.recordingId.startsWith('youtube.')}
      <small>{ui('Use the original audio file to import markers. Related videos have their own timing.',
        'Für die Marker brauchst du die Originalaufnahme. Verknüpfte Videos haben ihr eigenes Timing.')}</small>
    {/if}
  </div>
</section>
<style>
  h3{flex:1 1 200px}
  a{color:var(--accent);font-weight:600;font-size:14px}
  small{display:block;margin-top:8px}
</style>
