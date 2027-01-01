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
<section id="videoBox" hidden>
  <div id="videoFrame"></div>
  <div class="sub">Choose a local recording or the Guitar Pro timeline in the sync assistant. If the video has an intro, pause on the first beat and confirm it. Confirm another beat later to correct tempo differences.</div>
  <button id="closeVideo" onclick={()=> $actions.detach()}>Close video</button>
</section>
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
