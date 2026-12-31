<script lang="ts">
  import Focus from '../shared/Focus.svelte';
  import PlayTools from './PlayTools.svelte';
  import {ui} from '../../src/progress/profile.ts';
  import {tr} from '../../src/i18n/i18n.ts';
  const scales=new URLSearchParams(location.search).has('scales');
  import {actions,loopPending,bestTempo,roundLabel,autoLabel,testSignal} from '../../src/playback/practice-state.ts';
  import {pauseMenu,startup} from '../../src/playback/practice-state.ts';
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
<nav class="gameNav" aria-label="Player navigation">
  <div class="inner">
    {#if scales}<a class="home" href="scales.html">← {tr('Scales')}</a>{:else}<PlayTools/>{/if}

    <div class="scalesOnly"><button id="openRecords" onclick={()=>options?.showRecords()} aria-label="Personal bests">Best tempo<span> overview</span></button></div>
    {#if scales}<Focus/><button class="globalGear" onclick={()=>document.querySelector<HTMLButtonElement>('.shell .gear')?.click()} aria-label={tr('Settings')}>⚙</button>{/if}
    <button data-dialog="settings"  onclick={()=>show('settings')} aria-haspopup="dialog" aria-label={ui("Playback settings","Wiedergabeeinstellungen")}>☷<span> {ui("Audio","Audio")}</span></button>
  </div>
</nav>
<div id="startup" role="status">{$startup}</div>
<header>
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
<main>
  <PlayerSync />
  <ScoreView />
</main>
<div id="clickScore" aria-hidden="true"></div>
