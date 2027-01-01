<script lang="ts">
  import {actions,overviewOpen,playerView} from '../playback/practice-state.ts';
  import {communityOrigin,communityTarget} from './community-client.ts';
  import CommunitySync from './CommunitySync.svelte';
  import RecordingControls from './RecordingControls.svelte';
  import VideoSync from './VideoSync.svelte';
  import RepeatControls from './RepeatControls.svelte';
  import WaveEditor from './WaveEditor.svelte';
  const origin=communityOrigin(location.hostname);
</script>
<section id="syncPanel" hidden aria-label="Recording sync">
  <div class="controls" id="recordingControls">
    <RecordingControls play={()=> $actions.play()} detach={()=> $actions.detach()} saveLead={value=>$actions.saveLead(value)}/>
  </div>
  <VideoSync />
  {#if origin&&$communityTarget&&$playerView==='edit'&&!$overviewOpen}
    {#key $communityTarget}
      <CommunitySync target={$communityTarget} {origin}/>
    {/key}
  {/if}
  <RepeatControls />
  <WaveEditor />
</section>
