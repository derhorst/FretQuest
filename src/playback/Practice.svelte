<script lang="ts">
  import Focus from '../shared/Focus.svelte';
  import PlayTools from './PlayTools.svelte';
  import {ui} from '../progress/profile.ts';
  import {tr} from '../i18n/i18n.ts';
  const scales=new URLSearchParams(location.search).has('scales');
  import {actions,loopPending,bestTempo,roundLabel,autoLabel,testSignal} from './practice-state.ts';
  import {pauseMenu} from './practice-state.ts';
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
  function show(id:string){
    $pauseMenu();
    (document.getElementById(id) as HTMLDialogElement).showModal();
  }
</script>

<PlayerGrip />
<PersonalBests />
<PlayerSettings />
<ScaleOptions bind:this={options} />
{#if overview}
  <section class="overview" aria-label={ui('Song overview','Songübersicht')}>
    <a class="back" href={$activeStarter?'songs.html#starters':'songs.html'}>← {ui('My songs','Meine Songs')}</a>
    {#if $songBook&&$actions}
      {#key $songBook.key}<SongOverview book={$songBook}/>{/key}
    {:else if $overviewError}
      <p role="alert">{$overviewError}</p>
    {:else}
      <p role="status">{$startup||ui('Loading song…','Song wird geladen …')}</p>
    {/if}
  </section>
{/if}
<nav class={['gameNav',{covered:overview}]} aria-label="Player navigation" inert={overview}>
  <div class="inner">
    {#if scales}<a class="home" href="scales.html">← {tr('Scales')}</a>{:else}<PlayTools/>{/if}

    <div class="scalesOnly"><button id="openRecords" onclick={()=>options?.showRecords()} aria-label="Personal bests">{tr('Best tempo')}<span>{ui(' overview','-Übersicht')}</span></button></div>
    {#if scales}<Focus/><button class="globalGear" onclick={()=>document.querySelector<HTMLButtonElement>('.shell .gear')?.click()} aria-label={tr('Settings')}>⚙</button>{/if}
    <button data-dialog="settings"  onclick={()=>show('settings')} aria-haspopup="dialog" aria-label={ui("Playback settings","Wiedergabeeinstellungen")}>☷<span> {ui("Audio","Audio")}</span></button>
  </div>
</nav>
<header class={{covered:overview}} inert={overview}>
  <div class="inner">
    <div class="scalesOnly exerciseLine">
      <button onclick={()=>options?.customize()}><strong id="exerciseName">{options?.label()}</strong> <span>Change →</span></button>
      <strong id="scaleBest" role="status">{$bestTempo}</strong>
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
</header>
<main class={{covered:overview}} inert={overview}>
  {#if $exerciseDone&&$songReport}<SongReport report={$songReport}/>{/if}
  <PlayerSync />
  <ScoreView />
</main>
<div id="clickScore" aria-hidden="true"></div>
<style>
  .overview{max-width:970px;margin:0 auto;padding:24px 22px 60px;overflow-wrap:anywhere}
  .back{font-size:14px;color:var(--accent);font-weight:600;text-decoration:none}
  .overview p{margin-top:24px;color:var(--muted)}
  .overview p[role=alert]{color:var(--bad)}
  @media(max-width:690px){.overview{padding:16px}}
  /* Keep the score at its actual layout width while alphaTab renders in the background. */
  .covered{position:absolute!important;inset:0 0 auto!important;width:100%;height:1px;visibility:hidden;overflow:hidden;padding-block:0;pointer-events:none}
</style>
