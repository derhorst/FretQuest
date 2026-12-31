<script lang="ts">
  import {onMount} from 'svelte';
  import {profile,changed,focusPlay,pauseGame,ui,prefs,save,stylePreferences,stopTracking} from '../src/profile.ts';
  import {tr} from '../src/i18n.ts';
  import {snapshot} from '../src/progress-sync.ts';
  import AudioSetup from './AudioSetup.svelte';
  import Offline from './Offline.svelte';
  import Session from './Session.svelte';
  import LanguagePicker from './LanguagePicker.svelte';
  const page=location.pathname.split('/').pop()||'index.html';
  const area=page==='index.html'?0:page==='learn.html'?1:page==='songs.html'||page==='practice.html'&&!location.search.includes('scales')?3:2;
  const links=[
    ['./',ui('Home','Start'),'M3 11 12 3 21 11V21H15V14H9V21H3Z'],
    ['learn.html',ui('Learn','Lernen'),'M2 5Q7 3 12 6Q17 3 22 5V20Q17 18 12 21Q7 18 2 20ZM12 6V21'],
    ['./#practice',ui('Practice','Üben'),'M4 13V11M8 18V6M12 22V2M16 17V7M20 14V10'],
    ['songs.html',tr('My songs'),'M9 17V5L21 3V15M9 9L21 7M9 17A3 3 0 1 1 3 17A3 3 0 1 1 9 17M21 15A3 3 0 1 1 15 15A3 3 0 1 1 21 15']
  ];
  const games=[['scales.html',tr('Scales')],['chords.html',tr('Practice chords')],['frets.html',tr('Find notes')],['ear.html',tr('Ear training')]];
  let dropdown=$state(false),settings=$state<HTMLDialogElement>(null!);
  let stats=$state(profile()),config=$state({...prefs}),devices=$state<MediaDeviceInfo[]>([]);
  let error=$state(''),latency=$state(0);
  function refresh(){stats=profile();}
  onMount(()=>{
    stylePreferences();
    let timer:number|undefined;
    const unsub=changed.subscribe(()=>{
      if(timer===undefined)timer=window.setTimeout(()=>{timer=undefined;refresh();},150);
    });
    const stop=()=>stopTracking();
    document.addEventListener('visibilitychange',stop);
    return ()=>{clearTimeout(timer);unsub();document.removeEventListener('visibilitychange',stop);};
  });
  async function open(){
    dropdown=false;
    $pauseGame();
    config={...prefs};
    try{latency=Number(localStorage.getItem('guitar-detect.latency'))||0;}catch{}
    settings.showModal();
    try{devices=(await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==='audioinput'&&d.deviceId);}catch{devices=[];}
  }
  function apply(){
    try{
      localStorage.setItem('guitar-detect.latency',String(latency));
      if(!save('preferences',config))throw Error();
      settings.close();
      location.reload();
    }catch{error=tr('Allow browser storage to save your language.');}
  }
  function download(){
    const data=snapshot();
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
    a.download='FretQuest-progress.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  }
</script>
<svelte:window onpageshow={refresh} onstorage={refresh} onkeydown={e=>{if(e.key==='Escape')dropdown=false;}}
  onclick={e=>{if(!(e.target as Element).closest('.destinations'))dropdown=false;}}/>
<div class={["shell",{playing:$focusPlay}]}>
  <div class="rail" translate="no">
    <a translate="no" class="brand" href="./" aria-label="FretQuest">
      <svg width="28" height="31" viewBox="0 0 34 36" aria-hidden="true"><path fill="#ad89ff" d="M2 7Q5 0 17 1T32 7Q36 17 20 33Q17 36 14 33Q-2 17 2 7"/><path stroke="#17112d" stroke-width="3" d="M10 10H25M11 16H21M12 22H17"/></svg>
      <span>Fret<b>Quest</b></span>
    </a>
    <div class="destinations" role="navigation" aria-label={tr('Main menu')}>
      {#each links as item,i}
        {#snippet icon()}
          <svg width="19" height="19" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8" aria-hidden="true"><path d={item[2]}/></svg>
        {/snippet}
        {#if i===2}
          <button class={{current:area===i}} aria-expanded={dropdown} onclick={()=>dropdown=!dropdown}>{@render icon()}{item[1]} ▾</button>
        {:else}
          <a class={{current:area===i}} href={item[0]}>{@render icon()}{item[1]}</a>
        {/if}
      {/each}
      {#if dropdown}<div class="games">{#each games as game}<a href={game[0]}>{game[1]} →</a>{/each}</div>{/if}
    </div>
    <a href="progress.html" class="rank" title={ui('Consecutive practice days','Übungstage in Folge')}>🔥 {stats.streak} <b>★ {stats.xp} XP</b></a>
    <button class="gear" aria-label={tr('Settings')} onclick={open}>⚙</button>
  </div>
</div>
<Session/>
<dialog class="preferences" bind:this={settings} aria-labelledby="prefTitle">
  <button class="close" aria-label={tr('Close')} onclick={()=>settings.close()}>×</button>
  <h2 id="prefTitle">{tr('Settings')}</h2>
  <form onsubmit={e=>{e.preventDefault();apply()}}>
    <details open>
      <summary>{tr('Audio and timing')}</summary>
      <label>{ui('Microphone','Mikrofon')}<select bind:value={config.device}>
        <option value="">{ui('System default','Systemstandard')}</option>
        {#if config.device&&!devices.some(d=>d.deviceId===config.device)}<option value={config.device}>{ui('Saved input','Gespeicherter Eingang')}</option>{/if}
        {#each devices as d,i}<option value={d.deviceId}>{d.label||'Input '+(i+1)}</option>{/each}
      </select></label>
      <label>{tr('Latency compensation (ms)')}<input type="number" min="0" max="500" required bind:value={latency}/></label>
      <AudioSetup bind:config bind:latency dialog={settings}/>
      <a href="practice.html?calibrate">{tr('Measure latency')} →</a>
    </details>
    <details>
      <summary>{tr('Guitar')}</summary>
      <p>{ui('Note finder defaults. Remove the capo for tuning. Lessons use standard tuning. Songs follow the score.','Vorgaben für die Notensuche. Zum Stimmen den Capo abnehmen. Lektionen verwenden die Standardstimmung, Songs die Partitur.')}</p>
      <label>{tr('Tuning')}<select bind:value={config.tuning}>
        <option value="standard">Standard</option><option value="dropD">Drop D</option><option value="halfStepDown">E♭</option><option value="dadgad">DADGAD</option><option value="openG">Open G</option>
      </select></label>
      <label>Capo<input type="number" min="0" max="7" bind:value={config.capo} required/></label>
      <label><input type="checkbox" bind:checked={config.left}/> {ui('Left-handed diagrams','Griffbilder für Linkshänder')}</label>
    </details>
    <details>
      <summary>{ui('Display','Darstellung')}</summary>
      <label><input type="checkbox" bind:checked={config.light}/>{ui('Light theme','Helles Design')}</label>
      <label>{tr('Scales')}<select bind:value={config.labels}><option value="notes">{tr('Notes')}</option><option value="intervals">{ui('Intervals','Intervalle')}</option><option value="fingers">{ui('Finger numbers','Fingernummern')}</option></select></label>
      <label><input type="checkbox" bind:checked={config.fingers}/>{ui('Show fingering','Fingersätze anzeigen')}</label>
      <label><input type="checkbox" bind:checked={config.motion}/>{ui('Animations','Animationen')}</label>
      <label><input type="checkbox" bind:checked={config.contrast}/>{ui('High contrast','Hoher Kontrast')}</label>
    </details>
    <details>
      <summary>{ui('Practice defaults','Übungsvorgaben')}</summary>
      <label>{tr('Starting tempo (BPM)')}<input required type="number" min="30" max="160" bind:value={config.bpm}/></label>
      <label>{tr('Tempo increase (BPM)')}<input required type="number" min="1" max="50" bind:value={config.step}/></label>
      <label>{tr('Repetitions')}<select bind:value={config.passes}>{#each [1,2,3,4,6,8] as n}<option value={n}>{n}</option>{/each}</select></label>
      <label>{ui('Timing window · unranked songs','Zeitfenster · Songs ohne Wertung')}<select bind:value={config.window}>{#each [55,90,140] as n}<option value={n}>±{n} ms</option>{/each}</select></label>
    </details>
    <details>
      <summary>{ui('Profile & language','Profil & Sprache')}</summary>
      <LanguagePicker/>
      <Offline/>
      <a href="progress.html">{ui('Progress & device sync','Fortschritt & Geräteabgleich')} →</a>
      <p>{tr('Level ')}{stats.level} · {stats.xp} XP · 🔥 {stats.streak}</p>
      <button type="button" onclick={download}>{ui('Export progress (JSON)','Fortschritt exportieren (JSON)')}</button>
    </details>
    <details>
      <summary>{tr('Debug and test signal')}</summary>
      <label><input type="checkbox" bind:checked={config.debug}/>{ui('Show test controls in chord and song practice','Testwerkzeuge für Akkorde und Songs anzeigen')}</label>
    </details>
    <div role="alert">{error}</div>
    <button class="save">{ui('Save & reload','Speichern & neu laden')}</button>
  </form>
</dialog>
<style>
  .shell,.shell *, .preferences,.preferences *{box-sizing:border-box}
  .shell{background:#10111c;border-bottom:1px solid var(--line);position:sticky;top:0;z-index:20;flex:none}
  .rail,.destinations,.shell a,.shell button,.rank{display:flex;align-items:center;gap:8px}
  .rail{max-width:1180px;padding:0 20px;height:63px;margin:auto;justify-content:space-between}
  .shell a,.shell button{background:transparent;color:var(--muted);border:0;border-radius:11px;text-decoration:none;padding:10px 12px;font:600 14px/1.3 system-ui;cursor:pointer}
  .shell .brand{min-height:40px;color:var(--text);padding:0;font-size:21px;letter-spacing:-.05em}
  .brand b{color:var(--accent)}
  .rank{margin-left:auto;color:var(--gold);font-size:13px;font-weight:700}
  .destinations{position:relative;margin-left:auto;gap:3px}
  .shell .current,.shell a:hover,.shell button:hover{background:#2b2245;color:#d4bfff}
  .shell .gear{font-size:22px;min-width:40px;padding:6px;justify-content:center}
  .games{position:absolute;top:110%;right:0;background:#19182a;border-radius:14px;padding:8px;box-shadow:0 10px 36px #0009;border:1px solid var(--line);min-width:215px}
  .games a{min-height:44px}
  .preferences{width:min(480px,95vw);max-height:90dvh;padding:20px;background:#151623;border:1px solid #474460;border-radius:18px;color:var(--text);text-align:left}
  .preferences::backdrop{background:#060611c9}
  .preferences h2{color:inherit;margin:4px 0 18px;font-size:22px;text-transform:none;letter-spacing:-.02em}
  .preferences button{font:inherit;background:#282540;border:1px solid #4d4365;padding:8px 14px;color:inherit;cursor:pointer;border-radius:10px}
  .close{float:right}
  .preferences details{padding:10px 0;border-top:1px solid #34354c;margin:0}
  .preferences summary{cursor:pointer;color:var(--accent);font-weight:bold;font-size:16px}
  .preferences label{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:14px;color:var(--text);margin:10px 0}
  .preferences label:has(input[type=checkbox]){justify-content:flex-start}
  .preferences input,.preferences select{background:#0b0c14;border:1px solid #43455e;border-radius:8px;color:white;padding:8px;max-width:52%;font:inherit}
  .preferences a{color:var(--good);background:none;border:none;padding:0}
  .preferences .save{background:var(--good);color:#08241f;width:100%;margin-top:14px;font-weight:bold}
  @media(max-width:850px){
    .rail{height:47px;padding:0 12px}
    .destinations{position:fixed;bottom:0;left:0;right:0;padding:4px 0 calc(4px + env(safe-area-inset-bottom));background:#131421;border-top:1px solid var(--line);justify-content:space-evenly}
    .destinations>a,.destinations>button{flex-direction:column;gap:2px;font-size:12px;padding:6px}
    .games{top:auto;bottom:100%;right:8px}
    .playing .destinations{display:none}
    .brand span{font-size:17px}
  }
  @media(max-height:500px){.playing{display:none}}
</style>
