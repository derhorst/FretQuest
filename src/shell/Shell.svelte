<script lang="ts">
  import {onMount} from 'svelte';
  import {profile,changed,focusPlay,pauseGame,ui,prefs,defaults,save,stopTracking} from '../progress/profile.ts';
  import {tr} from '../i18n/i18n.ts';
  import {snapshot} from '../progress/progress-sync.ts';
  import AudioSetup from './AudioSetup.svelte';
  import LatencySetup from './LatencySetup.svelte';
  import {readLatency,saveLatency} from '../audio/latency.ts';
  let calibrating=$state(false),levelTest=$state(false);
  import Offline from './Offline.svelte';
  import Tuner from './Tuner.svelte';
  let tuner:Tuner;
  import Session from './Session.svelte';
  import LanguagePicker from './LanguagePicker.svelte';
  const page=location.pathname.split('/').pop()||'index.html';
  const area=page==='progress.html'?-1:page==='index.html'?0:page==='learn.html'?1:page==='songs.html'||page==='practice.html'&&!location.search.includes('scales')?3:2;
  const links=[
    ['./',ui('Home','Start')],['learn.html',ui('Learn','Lernpfad')],
    ['./#practice',ui('Practice','Üben')],['songs.html','Songs']
  ];
  const games=[['scales.html',tr('Scales')],['chords.html',tr('Practice chords')],['frets.html',tr('Find notes')],['ear.html',tr('Ear training')]];
  const recognitionLevels={relaxed:ui('Relaxed','Locker'),normal:'Normal',strict:ui('Strict','Streng')};
  let dropdown=$state(false),settings=$state<HTMLDialogElement>(null!);
  let stats=$state(profile()),config=$state({...prefs}),devices=$state<MediaDeviceInfo[]>([]);
  let error=$state(''),latency=$state(0);
  function refresh(){stats=profile();}
  onMount(()=>{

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
    latency=readLatency();
    settings.showModal();
    try{devices=(await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==='audioinput'&&d.deviceId);}catch{devices=[];}
  }
  function apply(){
    try{
      saveLatency(latency);
      if(!save('preferences',config))throw Error();
      settings.close();
      location.reload();
    }catch{error=tr('Allow browser storage to save your language.');}
  }
  function download(){
    const data=snapshot();
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
    a.download='Fretted-progress.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  }
</script>
<svelte:window onpageshow={refresh} onstorage={refresh} onkeydown={e=>{if(e.key==='Escape')dropdown=false;}}
  onclick={e=>{if(!(e.target as Element).closest('.destinations'))dropdown=false;}}/>
<div class={["shell",{playing:$focusPlay}]}>
  <div class="rail" translate="no">
    <a translate="no" class="brand" href="./" aria-label="Fretted">
      <svg width="34" height="28" viewBox="0 0 42 32" fill="none" stroke="currentColor" stroke-width="2.1" aria-hidden="true"><path d="M2 16 13 2l11 14-11 14ZM17 16 28 2l11 14-11 14Z"/><path d="m6 11 14 0m-9 5h20m-10 5h14"/></svg>Fretted
    </a>
    <div class="destinations" role="navigation" aria-label={tr('Main menu')}>
      {#each links as item,i}
        {#if i===2}
          <button class={{current:area===i}} aria-expanded={dropdown} onclick={()=>dropdown=!dropdown}>{item[1]}</button>
        {:else}
          <a class={{current:area===i}} aria-current={area===i?'page':undefined} href={item[0]}>{item[1]}</a>
        {/if}
      {/each}
      {#if dropdown}<div class="games">{#each games as game}<a href={game[0]} aria-current={page===game[0]?'page':undefined}>{game[1]} →</a>{/each}</div>{/if}
    </div>
    <div class="utilities">
      <button class="tune" onclick={e=>{$pauseGame();tuner.open(e.currentTarget)}} aria-haspopup="dialog">
        <svg width="17" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" aria-hidden="true"><path d="M7 2v9a5 5 0 0 0 10 0V2M12 16v6M5 2h4M15 2h4"/></svg>
        {ui('Tune','Stimmen')}
      </button>
      <a href="progress.html" class={['rank',{current:page==='progress.html'}]} aria-label={ui('Progress','Fortschritt')} title={stats.streak+' '+ui('days','Tage')+' · '+stats.xp+' XP'}>
        <svg width="19" height="19" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M3 16v-4m5 4V8m5 8v-6m5 6V3"/></svg>
      </a>
      <button class="gear" aria-label={tr('Settings')} title={tr('Settings')} onclick={open}>
        <svg width="19" height="19" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M1 6h4m6 0h8M1 14h9m6 0h3"/><circle cx="8" cy="6" r="2.5"/><circle cx="13" cy="14" r="2.5"/></svg>
      </button>
    </div>
  </div>
</div>
<Tuner bind:this={tuner}/>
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
      <label>{ui('Note & chord recognition','Noten- und Akkorderkennung')}
        <select id="recognition" aria-describedby="recognitionHint" bind:value={config.recognition}>
          {#each Object.entries(recognitionLevels) as [level,label]}
            <option value={level}>{label}{level===defaults.recognition?ui(' (default)',' (Standard)'):''}</option>
          {/each}
        </select>
      </label>
      <p id="recognitionHint">
        {#if config.recognition==='relaxed'}
          {ui('Allows up to 50 cents of pitch deviation. In chords of four or more notes, one doubled note may be missing.',
            'Erlaubt bis zu 50 Cent Abweichung. Bei Griffen ab vier Tönen darf ein doppelt gespielter Ton fehlen.')}
        {:else if config.recognition==='strict'}
          {ui('Requires notes within 25 cents and checks more closely for extra notes.',
            'Erlaubt bis zu 25 Cent Abweichung und prüft genauer auf zusätzlich gespielte Töne.')}
        {:else}
          {ui('Checks all required chord tones and tolerates some string noise.',
            'Prüft alle geforderten Akkordtöne und toleriert leichte Nebengeräusche.')}
        {/if}
      </p>
      <label>{ui('Metronome & count-in','Metronom & Einzählen')} · {config.clickVolume} %
        <input id="clickVolume" type="range" min="5" max="100" step="5" bind:value={config.clickVolume}/>
      </label>
      <label>{tr('Latency compensation (ms)')}<input type="number" min="0" max="500" required bind:value={latency}/></label>
      <LatencySetup {config} dialog={settings} measured={ms=>latency=ms} bind:busy={calibrating} disabled={levelTest}/>
      <AudioSetup bind:config bind:latency dialog={settings} bind:running={levelTest} disabled={calibrating}/>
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
      <p>{tr('Level ')}{stats.level} · {stats.xp} XP · {stats.streak} {ui('days','Tage')}</p>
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
  .shell{background:var(--black);color:var(--cream);border-bottom:1px solid #d5b27975;position:sticky;top:0;z-index:20;flex:none}
  .rail,.utilities,.destinations,.shell a,.shell button{display:flex;align-items:center}
  .rail{width:var(--page-width);height:calc(var(--shell-height) - 1px);margin:auto;justify-content:space-between}
  .shell a,.shell button{gap:7px;min-height:42px;background:transparent;color:var(--cream);border:0;border-radius:0;text-decoration:none;padding:0;justify-content:center;font:550 15px/1.3 var(--sans);cursor:pointer}
  .shell .brand{gap:9px;font-weight:650;font-size:22px;letter-spacing:-.05em}
  .brand svg,.shell .current,.shell a:hover,.shell button:hover{color:var(--brass)}
  .destinations{position:relative;gap:clamp(20px,3.8vw,48px);height:100%}
  .destinations>a,.destinations>button{position:relative;height:100%;color:#c6c2b9}
  .destinations .current:after,.destinations button[aria-expanded=true]:after{content:'';position:absolute;bottom:-1px;height:2px;width:100%;background:var(--brass)}
  .utilities>*{min-width:40px}
  .shell .tune{font-size:14px;padding-right:10px}
  .games{position:absolute;top:100%;right:0;background:var(--black);border-radius:0 0 6px 6px;padding:8px 18px;box-shadow:0 12px 24px #0004;border:1px solid #464035;min-width:215px}
  .games a{min-height:44px;justify-content:flex-start}
  .games a+a{border-top:1px solid #fff2}
  .games a[aria-current]{color:var(--brass)}
  .shell :focus-visible{outline-color:var(--brass)}
  .preferences button:enabled:hover{border-color:var(--accent)}
  .preferences .save:enabled:hover{background:var(--brass-hover)}
  .preferences{width:min(480px,95vw);max-height:90dvh;padding:20px;background:var(--panel);border:1px solid var(--line);border-radius:8px;color:var(--text);text-align:left}
  .preferences::backdrop{background:#100f0ecc}
  .preferences button{font:inherit;background:var(--panel);border:1px solid var(--line);padding:8px 14px;color:inherit;cursor:pointer;border-radius:5px}
  .close{float:right}
  .preferences details{padding:10px 0;border-top:1px solid var(--line);margin:0}
  .preferences summary{cursor:pointer;color:var(--accent);font-weight:bold;font-size:16px}
  .preferences label{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:14px;color:var(--text);margin:10px 0}
  #recognitionHint{font-size:13px;line-height:1.45;color:var(--muted);margin:-3px 0 14px}
  .preferences label:has(input[type=checkbox]){justify-content:flex-start}
  .preferences input,.preferences select{background:var(--bg);border:1px solid var(--line);border-radius:var(--control-radius);color:var(--text);padding:8px;max-width:52%;font:inherit}
  .preferences a{color:var(--good);background:none;border:none;padding:0}
  .preferences .save{background:var(--brass);color:var(--black);width:100%;margin-top:14px;font-weight:bold}
  @media(max-width:850px){
    .rail{flex-wrap:wrap}
    .destinations{order:3;flex:1 0 100%;height:43px;justify-content:space-between;border-top:1px solid #fff2;gap:7px}
    .destinations>a,.destinations>button{font-size:14px}
    .brand svg{width:26px}
    .shell .brand{font-size:19px;gap:5px}
    .utilities>*{min-width:36px}
    .shell .tune{padding-right:3px;font-size:13px;gap:4px}
    .playing .destinations{display:none}
  }
  @media(max-width:370px){
    .shell .brand{font-size:17px}
    .shell .brand svg{width:19px}
    .utilities>*{min-width:33px}
  }
  @media(max-height:500px){.playing{display:none}}
</style>
