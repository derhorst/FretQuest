<script lang="ts">
  import {actions,loopPending,bestTempo,roundLabel,autoLabel,testSignal} from '../src/practice-state.ts';
  import {pauseMenu,startup} from '../src/practice-state.ts';
  import PlayerGrip from './PlayerGrip.svelte';
  import PlayerSettings from './PlayerSettings.svelte';
  import ScaleOptions from './ScaleOptions.svelte';
  import PersonalBests from './PersonalBests.svelte';
  import SongLibrary from './SongLibrary.svelte';
  import SongSources from './SongSources.svelte';
  import PlayerTransport from './PlayerTransport.svelte';
  import Leaderboard from './Leaderboard.svelte';
  import PlayerCalibration from './PlayerCalibration.svelte';
  import PlayerStatus from './PlayerStatus.svelte';
  import PlayerSync from './PlayerSync.svelte';
  import ScoreView from './ScoreView.svelte';

  let library:SongLibrary;
  let options=$state<ScaleOptions>();
  function show(id:string){
    $pauseMenu();
    (document.getElementById(id) as HTMLDialogElement).showModal();
  }
</script>

<PlayerGrip />
<SongLibrary bind:this={library}/>
<PersonalBests />
<PlayerSettings />
<ScaleOptions bind:this={options} />
<nav class="gameNav" aria-label="Player navigation">
  <div class="inner">
    <a class="home" href="./"><span aria-hidden="true">←</span> Main menu</a>
    <button class="songOnly" id="openLibrary" onclick={()=>library.open()}>My songs</button>
    <div class="scalesOnly"><button id="openRecords" onclick={()=>options?.showRecords()} aria-label="Personal bests">Best tempo<span> overview</span></button></div>
    <button data-dialog="settings" onclick={()=>show('settings')} aria-haspopup="dialog" aria-label="Settings">⚙<span> Settings</span></button>
  </div>
</nav>
<div id="startup" role="status">{$startup}</div>
<header>
  <div class="inner">
    <div class="scalesOnly exerciseLine">
      <button data-dialog="exercise" onclick={()=>show('exercise')} aria-haspopup="dialog"><strong id="exerciseName">{options?.label()}</strong> <span>Change ▾</span></button>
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
