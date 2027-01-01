<script lang="ts">
  import ExerciseControls from '../shared/ExerciseControls.svelte';
  import PlayTools from './PlayTools.svelte';
  import {ui} from '../progress/profile.ts';
  import {tr} from '../i18n/i18n.ts';
  const scales=new URLSearchParams(location.search).has('scales');
  import {actions,loopPending,bestTempo,roundLabel,autoLabel,testSignal} from './practice-state.ts';
  import PlayerGrip from './PlayerGrip.svelte';
  import PlayerSettings from './PlayerSettings.svelte';
  import ScaleOptions from '../scales/ScaleOptions.svelte';
  import PersonalBests from '../scales/PersonalBests.svelte';
  import SongSources from '../library/SongSources.svelte';
  import PlayerTransport from './PlayerTransport.svelte';
  import Leaderboard from './Leaderboard.svelte';
  import PlayerCalibration from './PlayerCalibration.svelte';
  import PlayerStatus from './PlayerStatus.svelte';
  import PlayerSync from '../sync/PlayerSync.svelte';
  import ScoreView from './ScoreView.svelte';
  import SongOverview from './SongOverview.svelte';
  import SongReport from './SongReport.svelte';
  import {songBook,overviewOpen,overviewError,songReport,exerciseDone,activeStarter,startup} from './practice-state.ts';
  const overview=$derived(!scales&&$overviewOpen);

  let options=$state<ScaleOptions>();
</script>

<PlayerGrip />
<PersonalBests />
<PlayerSettings />
<ScaleOptions bind:this={options} />
{#if overview}
  <section class="overview" aria-label={ui('Song overview','Songübersicht')}>
    {#if $songBook&&$actions}
      {#key $songBook.key}<SongOverview book={$songBook}/>{/key}
    {:else}
      <div class="pageBody">
        <a class="back" href={$activeStarter?'songs.html#starters':'songs.html'}>← {ui('My songs','Meine Songs')}</a>
        {#if $overviewError}
          <p role="alert">{$overviewError}</p>
        {:else}
          <p role="status">{$startup||ui('Loading song…','Song wird geladen …')}</p>
        {/if}
      </div>
    {/if}
  </section>
{/if}
<nav class={['gameNav',{covered:overview}]} aria-label="Player navigation" inert={overview}>
  <div class="inner">
    {#if scales}
      <a class="exerciseBack" href="scales.html">← {tr('Scales')}</a>
      <button class="globalGear" onclick={()=>document.querySelector<HTMLButtonElement>('.shell .gear')?.click()} aria-label={tr('Settings')}>⚙</button>
      <ExerciseControls microphone={()=> $actions?.microphone()} restart={()=> $actions?.restart()} disabled={!$actions}/>
    {:else}
      <PlayTools/>
    {/if}
  </div>
</nav>
<header class={{covered:overview}} inert={overview}>
  <div class="inner">
    <div class="scalesOnly exerciseLine">
      <button onclick={()=>options?.customize()}><strong id="exerciseName">{options?.label()}</strong> <span>Change →</span></button>
      <button id="openRecords" onclick={()=>options?.showRecords()} aria-label={tr('Personal bests')} title={tr('View personal bests →')}>
        <strong id="scaleBest" role="status">{$bestTempo}</strong>
      </button>
      <div id="trainer">
        <strong id="roundStatus" role="status">{$roundLabel}</strong>
        <button id="stopRound" hidden={!$loopPending} onclick={()=> $actions.stopRound()}>Stop loop</button>
      </div>
    </div>
    <SongSources />
    <PlayerTransport />
    <Leaderboard />
    <PlayerCalibration />
    <div id="message" role="status"></div>
    <PlayerStatus />
    <div id="testPanel" hidden={!$testSignal}>
      <strong>DEBUG · Test signal</strong>
      <button id="endTest" onclick={()=>$actions.synth()}>Exit</button>
      <button id="right" onclick={()=> $actions.playCurrent(false)}>Play correctly</button>
      <button id="wrong" onclick={()=> $actions.playCurrent(true)}>Play incorrectly</button>
      <label><input type="checkbox" id="checkSignal"> Test audio detection</label>
      <button id="auto" onclick={()=> $actions.toggleAuto()}>{$autoLabel}</button>
    </div>
  </div>
  <section id="videoBox" hidden>
    <div id="videoFrame"></div>
    <div class="sub">Choose a local recording or the Guitar Pro timeline in the sync assistant. If the video has an intro, pause on the first beat and confirm it. Confirm another beat later to correct tempo differences.</div>
    <button id="closeVideo" aria-label={tr('Close video')} title={tr('Close video')} onclick={()=> $actions.detach()}>
      <span>Close video</span>
      <svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M4 4 14 14M14 4 4 14"/></svg>
    </button>
  </section>
</header>
<main class={{covered:overview}} inert={overview}>
  {#if $exerciseDone&&$songReport}<SongReport report={$songReport}/>{/if}
  <PlayerSync />
  <ScoreView />
</main>
<div id="clickScore" aria-hidden="true"></div>
<style>
  .overview{overflow-wrap:anywhere}
  .back{font-size:14px;color:var(--accent);font-weight:600;text-decoration:none}
  .overview p{margin-top:24px;color:var(--muted)}
  .overview p[role=alert]{color:var(--bad)}
  /* Keep the score at its actual layout width while alphaTab renders in the background. */
  .covered{position:absolute!important;inset:0 0 auto!important;width:100%;height:1px;visibility:hidden;overflow:hidden;padding-block:0;pointer-events:none}
</style>
