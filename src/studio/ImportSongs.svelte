<script lang="ts">
  import {onDestroy,onMount} from 'svelte';
  import {ui} from '../progress/profile.ts';
  import {tr} from '../i18n/i18n.ts';
  import {inspectSong,prepareSong,selectTrack,type ParsedSong} from '../library/song-form.ts';
  import {saveSong,readSong,songKey,type Song} from '../library/song-store.ts';
  import {findSource,sources,withSource,sourceLink} from '../library/song-sources.ts';
  import {splitFiles} from '../library/file-drop.ts';
  import {fileId} from '../library/file-id.ts';
  import {scoreMatch,type Fingerprint} from '../sync/community-catalog.ts';
  import {fingerprint} from '../notation/score-identity.ts';
  import {listTracks} from '../notation/score.ts';
  import {scoreExtensions} from '../notation/import-score.ts';
  import {videoId} from '../sync/youtube.ts';
  import {pairFiles,summarize,analyze,checkTimeline} from './imports.ts';
  import {unpack,type Manifest} from './project.ts';
  import {timingRecords,restorePractice,cleanTiming,type Timing} from './transfer.ts';
  import Preview from './Preview.svelte';
  import CapoSelect from '../library/CapoSelect.svelte';
  import FindTabs from './FindTabs.svelte';
  import ContributionSummary from './ContributionSummary.svelte';
  import {exactSource,fetchMarkers,libraryScore,linkedVideo,videosFor} from './community-import.ts';
  import {transport} from '../sync/community-client.ts';
  import {importInfo,pastedTab,type TabChoice} from './tab-import.ts';
  import {downloadScore} from '../library/score-sources.ts';
  import {songInfo} from '../library/song-meta.ts';
  import {synced} from '../library/song-stats.ts';
  import {endpoint} from '../sync/community-session.ts';

  let {rows,dropped,refresh,choice,importSource}:{rows:Song[];choice?:TabChoice;importSource:(selection:TabChoice)=>void;dropped:File[];refresh:()=>Promise<void>}=$props();
  type Row={file:File;capoOverride?:number;print?:Fingerprint;allowGrid?:boolean;pasted?:boolean;score?:Awaited<ReturnType<typeof inspectSong>>['score'];parsed?:ParsedSong;
    title:string;artist:string;audio?:File;audioId?:string;link:string;project?:Manifest;
    suggested?:{title:string;artist:string};album?:string;duration?:number;timing?:Timing;manual?:boolean;error:string;busy:boolean;version:number;complete?:boolean};
  let items=$state<Row[]>([]),audio=$state<File[]>([]),selected=$state(0),text=$state(''),status=$state(''),issue=$state('');
  let saving=$state(false),analysis=$state.raw<AbortController>(),analysisText=$state('');
  let timer:number|undefined;
  const source=$derived(choice?.source);
  const contribution=$derived(source&&'recordingId' in source?source:undefined);
  const available=$derived(contribution&&libraryScore(rows,contribution));
  const videos=$derived(contribution?videosFor(contribution):[]);
  const controller=new AbortController();
  let useMarkers=$state(true);
  const row=$derived(items[selected]);
  function matchKind(r:Row){
    if(!contribution||!r.parsed||r.project)return 'different';
    return scoreMatch(contribution,r.parsed.scoreId,r.print?.track===r.parsed.track?r.print:undefined);
  }
  function matchedId(r:Row){
    return matchKind(r)==='different'?'':contribution!.scoreId;
  }
  function linked(r:Row){
    if(contribution&&!r.project&&r.parsed)return linkedVideo(contribution,matchedId(r),r.audioId,r.link);
  }
  function canImportMarkers(r:Row){
    return !!(contribution&&!r.project&&r.parsed&&(linked(r)||exactSource(contribution,matchedId(r),r.audioId,r.link)));
  }
  const summary=$derived(row?.score&&row.parsed?summarize(row.score,row.parsed.track):undefined);
  const ready=$derived(items.filter(canSave));
  const detached=$derived(audio.filter(f=>!items.some(r=>r.audio===f)));
  const accept=scoreExtensions+',.fretted,audio/*,.flac,.ogg,.opus,.mp3';
  const errorText=(e:unknown)=>e instanceof Error?e.message:String(e);
  const playable=(r:Row)=>r.score?listTracks(r.score).filter(t=>t.playable):[];
  const writtenCapo=(r:Row)=>r.parsed?.details?.capo??0;
  const manualShift=(r:Row)=>r.capoOverride===undefined?undefined:r.capoOverride-writtenCapo(r);
  const autoCapo=(r:Row)=>Math.max(0,writtenCapo(r)+(r.timing?.transpose??0));
  function key(r:Row){
    const id=videoId(r.link);
    return r.parsed?songKey(r.parsed.scoreId,r.audioId?{kind:'local',id:r.audioId,name:''}:id?{kind:'youtube',id}:undefined):'';
  }
  function existingSong(r:Row){
    // When the contribution still needs its recording, the preloaded score
    // alone should not create a second, silent copy in the library.
    if(available&&!r.project&&r.parsed?.scoreId===available.scoreId&&!r.audio&&!r.link)
      return rows.find(s=>s.key===available.key);
    return findSource(rows,key(r));
  }
  function duplicate(r:Row){
    const k=key(r);
    return !!k&&(!!existingSong(r)||items.slice(0,items.indexOf(r)).some(s=>key(s)===k));
  }
  function canSave(r:Row){
    return !r.complete&&!r.busy&&!r.error&&r.parsed&&r.title.trim()&&(!r.link||videoId(r.link))&&!duplicate(r);
  }
  function stop(){
    analysis?.abort();analysis=undefined;analysisText='';
  }
  onDestroy(()=>{clearTimeout(timer);stop();controller.abort();});
  onMount(()=>{
    if(choice?.audio)audio.push(choice.audio);
    const saved=available;
    if(dropped.length)return;
    if(!saved){
      if(contribution?.shared){
        status=ui('Loading shared score…','Lade geteilte Partitur …');
        void downloadScore(endpoint,contribution.shared,controller.signal).then(async file=>{
          if(!controller.signal.aborted&&!items.length)await inspect(add(file,choice?.audio));
        }).catch(()=>{
          if(!controller.signal.aborted)issue=ui('Shared file unavailable. You can still import your own.',
            'Geteilte Datei nicht verfügbar. Du kannst weiterhin deine eigene importieren.');
        }).finally(()=>status='');
      }
      return;
    }
    void readSong(saved).then(async([score,sound])=>{
      if(controller.signal.aborted||items.length)return;
      if(sound)audio.push(sound);
      await inspect(add(score,choice?.video?undefined:sound));
    }).catch(()=>{issue=ui('Choose the score file again.','Wähle die Partiturdatei erneut aus.');});
  });
  async function inspect(r:Row,keep=false){
    const version=++r.version;
    r.busy=true;r.error='';r.timing=undefined;r.audioId=undefined;
    try{
      const data=await inspectSong(r.file,r.audio,!!r.pasted);
      if(version!==r.version)return;
      if(!data.parsed||!data.score)throw Error(data.message||tr('No playable guitar track found.'));
      const suggestedTrack=contribution?.print?.track??(contribution?.scoreId===data.parsed.scoreId?contribution.shared?.track:undefined);
      const preferred=suggestedTrack!==undefined&&listTracks(data.score).some(t=>t.playable&&t.index===suggestedTrack)?suggestedTrack:undefined;
      const track=r.project?.source.track??(keep?r.parsed?.track:undefined)??preferred??(source?.scoreId===data.parsed.scoreId?available?.track:undefined)??data.parsed.track;
      const print=contribution?.print&&!r.project?await fingerprint(data.score,track):undefined;
      if(version!==r.version)return;
      r.print=print;r.allowGrid=false;
      const match=!r.project&&(source?.scoreId===data.parsed.scoreId||
        (contribution&&scoreMatch(contribution,data.parsed.scoreId,print)==='musical'));
      // A single score can be a different export of the selected song.
      // For a batch, only associate the entry with a matching file.
      const selectedSource=!r.project&&(match||items.length===1)?source:undefined;
      const saved=source?.scoreId===data.parsed.scoreId?available:undefined;
      r.score=data.score;r.album=data.album;r.duration=data.duration;
      r.parsed=selectTrack(r.file,data.parsed.scoreId,r.score,track);
      const published=contribution?.shared;
      const suggested=saved?songInfo(saved):published?.scoreId===data.parsed.scoreId? songInfo(published):selectedSource?importInfo(selectedSource,data.score,data.info):data.info;
      if(!keep||r.title===r.suggested?.title)r.title=r.project?.title??suggested.title;
      if(!keep||r.artist===r.suggested?.artist)r.artist=r.project?.artist??suggested.artist;
      r.suggested=suggested;
      if(selectedSource&&!r.audio&&!r.manual&&choice?.video)
        r.link='https://youtu.be/'+choice.video;
      const audioId=r.audio?await fileId(await r.audio.arrayBuffer()):undefined;
      if(version!==r.version)return;
      r.audioId=audioId;
      if(r.project){
        const {source,settings}=r.project;
        if(data.parsed.scoreId!==source.scoreId||audioId!==(r.project.audio?source.recordingId:undefined))
          throw Error(tr('The file does not match this project.'));
        if(settings.timing)checkTimeline(data.score,settings.timing,data.duration);
        r.timing=settings.timing;
      }
    }catch(e){if(version===r.version)r.error=errorText(e);}
    finally{if(version===r.version)r.busy=false;}
  }
  function add(file:File,sound?:File,m?:Manifest){
    items.push({file,title:'',artist:'',link:m?.source.recordingId.startsWith('youtube.')?'https://youtu.be/'+m.source.recordingId.slice(8):'',
      audio:sound,project:m,capoOverride:m?.settings.capoOverride,error:'',busy:true,version:0});
    return items.at(-1)!;
  }
  function attach(r:Row,file?:File){
    stop();r.audio=file;r.manual=true;r.link='';
    if(!file&&choice?.video&&(items.length===1||source?.scoreId===r.parsed?.scoreId))r.link='https://youtu.be/'+choice.video;
    void inspect(r,true);
  }
  let pending=$state.raw<Awaited<ReturnType<typeof unpack>>>();
  async function relink(files:File[]){
    if(!pending)return;
    const bundle=pending,m=bundle.manifest;
    const candidates=[...files];
    for(const s of rows){
      const local=sources(s).find(b=>b?.kind==='local'&&b.id===m.source.recordingId);
      if((!bundle.score&&s.scoreId===m.source.scoreId)||(!bundle.audio&&m.audio&&local))
        candidates.push(...await readSong(withSource(s,local)));
    }
    for(const f of candidates){
      if(bundle.score&&(!m.audio||bundle.audio))break;
      const id=await fileId(await f.arrayBuffer());
      if(id===m.source.scoreId)bundle.score=new File([f],'score'+m.score.ext);
      if(m.audio&&id===m.source.recordingId)bundle.audio=f;
    }
    if(!bundle.score||(m.audio&&!bundle.audio)){
      pending={...bundle};
      issue=ui('Select the matching originals to finish this project.','Wähle die passenden Originaldateien, um das Projekt zu öffnen.');
      return;
    }
    pending=undefined;
    selected=items.length;
    await inspect(add(bundle.score,bundle.audio,m));
  }
  async function enqueue(files:File[]){
    if(!files.length||saving)return;
    stop();issue=status='';
    try{
      const projects=files.filter(f=>/\.fretted$/i.test(f.name));
      if(projects.length>1)throw Error(ui('Open one project at a time.','Öffne jeweils nur ein Projekt.'));
      if(projects.length)pending=await unpack(projects[0]);
      if(pending)return await relink(files.filter(f=>!projects.includes(f)));
      const scores:File[]=[],errors:string[]=[];
      for(const f of files){
        try{
          const data=splitFiles([f]);
          if(data.score)scores.push(f);
          if(data.audio)audio.push(f);
        }catch(e){errors.push(errorText(e));}
      }
      issue=errors.join(' · ');
      if(scores.length)selected=items.length;
      scores.forEach(f=>add(f));
      const batch=items.filter(r=>!r.project&&!r.complete);
      const pairs=pairFiles(batch.map(r=>r.file),audio);
      for(const [i,r] of batch.entries()){
        if(!r.manual&&!r.link&&!r.audio&&pairs[i]){
          r.audio=pairs[i];
          if(r.pasted&&r.busy&&!r.parsed)continue;
        }
        else if(r.version)continue;
        await inspect(r,!!r.parsed);
      }
    }catch(e){issue=errorText(e);}
  }
  $effect(()=>{const files=dropped;if(files.length)queueMicrotask(()=>void enqueue(files));});
  function pick(input:HTMLInputElement){void enqueue(Array.from(input.files??[]));input.value='';}
  // The text box owns one row in the batch. Editing it must never replace
  // a selected file, its metadata or its sync settings.
  let draft:Row|undefined;
  function removeRow(index:number,keepDraft=false){
    stop();
    const [removed]=items.splice(index,1);
    removed.version++;
    if(removed===draft){
      clearTimeout(timer);
      if(!keepDraft){draft=undefined;text='';}
    }
    selected=Math.max(0,selected>index?selected-1:Math.min(selected,items.length-1));
  }
  function changed(value:string){
    stop();clearTimeout(timer);
    issue=status='';
    if(!value.trim()){
      const index=draft?items.indexOf(draft):-1;
      if(index!==-1)removeRow(index,true);
      return;
    }
    if(!draft||draft.complete){
      const sound=detached.length===1?detached[0]:undefined;
      draft=add(new File([],'Tablature.txt'),sound);
      draft.pasted=true;
    }else if(!items.includes(draft))items.push(draft);
    const r=draft;
    selected=items.indexOf(r);
    const version=++r.version;
    r.busy=true;
    r.score=r.parsed=r.timing=undefined;
    timer=window.setTimeout(async()=>{
      try{
        const file=await pastedTab(value,source?.scoreId);
        if(controller.signal.aborted||version!==r.version)return;
        r.file=file;
        await inspect(r,!!r.suggested);
      }catch(e){
        if(version===r.version){r.error=errorText(e);r.busy=false;}
      }
    },250);
  }
  async function check(r:Row){
    if(!r.score||!r.audio||!r.audioId||analysis)return;
    const token=analysis=new AbortController();
    analysisText=tr('Starting analysis…');issue='';
    try{
      const timing=await analyze(r.score,r.audio,r.audioId,token.signal,msg=>analysisText=msg,manualShift(r));
      if(token===analysis)r.timing=cleanTiming(timing);
    }
    catch(e){if(!token.signal.aborted)issue=errorText(e);}
    finally{if(token===analysis)stop();}
  }
  async function merge(r:Row,existing:Song){
    if(!r.project||saving)return;
    saving=true;
    try{
      const [file,sound]=await readSong(existing);
      const settings=r.project.settings;
      const merged={...existing};
      if(existing.capoOverride===undefined && existing.track===r.project.source.track && settings.capoOverride!==undefined){
        merged.capoOverride=settings.capoOverride;
        if(existing.details)merged.details={...existing.details,capo:settings.capoOverride};
      }
      await saveSong(merged,file,sound,true,timingRecords(merged,settings.timing));
      if(!restorePractice({...existing,track:r.project.source.track},settings))throw Error(tr('Save failed. Please check browser memory.'));
      location.assign('practice.html?song='+existing.key);
    }catch(e){issue=errorText(e);}
    finally{saving=false;}
  }
  async function sharedTiming(r:Row){
    if(!contribution||!r.score||!canImportMarkers(r))return;
    const video=linked(r),sourceKey=key(r);
    const timing=await fetchMarkers(transport(endpoint,'',controller.signal),contribution,video);
    if(sourceKey!==key(r)||!canImportMarkers(r))return;
    checkTimeline(r.score,timing,video?contribution.duration:r.duration??contribution.duration);
    return {timing,linkedDuration:video?contribution.duration:undefined};
  }
  function failedMarkers(){
    useMarkers=false;
    issue=ui('Cannot import these markers. Try again or save the song without them.',
      'Marker konnten nicht importiert werden. Versuche es erneut oder speichere den Song ohne Marker.');
  }
  async function fillMarkers(r:Row,existing:Song){
    if(saving||!canImportMarkers(r))return;
    saving=true;
    try{
      const shared=await sharedTiming(r);
      if(!shared)return;
      await saveSong(existing,r.file,r.audio,true,timingRecords(existing,shared.timing,shared.linkedDuration));
      location.assign(sourceLink(existing));
    }catch{failedMarkers();}
    finally{saving=false;}
  }
  async function commit(batch:Row[],play=false){
    if(saving||analysis)return;
    if(detached.length&&batch.some(r=>!r.audio&&!r.link&&!r.project)&&
       !confirm(ui('Import scores without the unassigned recordings?','Noten ohne die nicht zugeordneten Aufnahmen importieren?')))return;
    saving=true;issue=status='';
    let count=0;
    try{
      for(const r of batch){
        if(!canSave(r))continue;
        try{
          let shared:Awaited<ReturnType<typeof sharedTiming>>;
          if(canImportMarkers(r)&&(matchKind(r)==='grid'?r.allowGrid:useMarkers)&&!r.timing){
            try{shared=await sharedTiming(r);}
            catch{failedMarkers();return;}
            if(!shared||!canSave(r))return;
          }
          const {entry,file,sound}=await prepareSong({title:r.title.trim(),artist:r.artist.trim()},undefined,r.parsed,r.audio,r.link,r.audioId);
          const settings={...r.project?.settings,timing:shared?.timing??r.timing};
          const song:Song={...$state.snapshot(entry),workId:r.project?.workId??entry.scoreId,parentScoreId:r.project?.parentScoreId};
          song.capoOverride=r.capoOverride;
          if(song.details)song.details.capo=r.capoOverride??autoCapo(r);
          if(contribution?.shared&&contribution.scoreId===song.scoreId){
            const {id,credit,license,url}=contribution.shared;
            song.publication={id,credit,license,url};
          }
          const savedInfo=available&&songInfo(available);
          if(available&&available.scoreId===song.scoreId&&song.backing?.kind==='youtube'&&!r.project&&
            available.track===song.track&&savedInfo?.title===song.title&&savedInfo.artist===song.artist){
            song.key=available.key;
            song.workId=available.workId;
            song.parentScoreId=available.parentScoreId;
          }
          await saveSong(song,file,sound,false,timingRecords(song,settings.timing,shared?.linkedDuration));
          r.complete=true;count++;
          if(!restorePractice(entry,settings)){issue=ui('Song saved. Practice preferences could not be saved.','Song gespeichert. Übungseinstellungen konnten nicht gespeichert werden.');continue;}
          if(batch.length===1){location.assign(sourceLink(song)+(play?'&play=1':''));return;}
        }catch(e){r.error=errorText(e);}
      }
      await refresh();
      status=count+ui(' saved',' gespeichert');
    }finally{saving=false;}
  }
</script>

<div class="stack" inert={saving}>
  {#if choice}
    <ContributionSummary {choice} info={row?.parsed?row:undefined}
      audio={row?row.audio:choice.audio} video={row?.parsed?videoId(row.link):choice.video}/>
  {/if}
  <div class="inputs">
    <div class="drop">
      <strong>{ui('Import files','Dateien importieren')}</strong>
      <small>{ui('Drop Guitar Pro, MusicXML, MIDI, audio or a Fretted project here.',
        'Guitar Pro, MusicXML, MIDI, Audio oder ein Fretted-Projekt hier ablegen.')}</small>
      <label class="file">{ui('Choose files','Dateien wählen')}<input id="newGP" type="file" multiple {accept} disabled={saving} onchange={e=>pick(e.currentTarget)}/></label>
    </div>
    <label class="paste">
      <strong>{ui('Paste tabs or chords','Tabs oder Akkorde einfügen')}</strong>
      <textarea id="songText" rows="4" wrap="off" maxlength="500000" bind:value={text} oninput={e=>changed(e.currentTarget.value)}
        onkeydown={e=>{
          if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)&&row?.pasted&&canSave(row)){
            e.preventDefault();void commit([row],true);
          }
        }}
        placeholder={ui('Paste an ASCII tab, chord sheet or ChordPro…','ASCII-Tab, Akkordblatt oder ChordPro einfügen …')}></textarea>
    </label>
  </div>
  {#if endpoint&&!pending&&!choice}
    <FindTabs {audio} {importSource} add={enqueue} scoreIds={items.flatMap(r=>r.parsed?[r.parsed.scoreId]:[])}/>
  {/if}
  {#if pending}
    <section class="box">
      <h3>{pending.manifest.title}</h3>
      {#if !pending.score}<small>{tr('Score file')} · {pending.manifest.score.ext} · {pending.manifest.source.scoreId.slice(0,12)}…</small>{/if}
      {#if pending.manifest.audio&&!pending.audio}<small>{tr('Recording')} · {pending.manifest.audio.ext} · {pending.manifest.source.recordingId.slice(0,12)}…</small>{/if}
      <button onclick={()=>{pending=undefined;issue=''}}>{tr('Cancel')}</button>
    </section>
  {/if}
  {#if issue}<p role="alert">{issue}</p>{/if}
  {#if status}<p class="ok" role="status">{status}</p>{/if}
  {#if detached.length&&(!choice||items.length)}
    <small>{ui('Unassigned recordings','Nicht zugeordnete Aufnahmen')} · {detached.map(f=>f.name).join(' · ')}</small>
  {/if}
  {#if items.length}
    <div class={{columns:items.length>1}}>
      {#if items.length>1}
        <aside class="stack">
          <button class="primary" disabled={!ready.length||!!analysis||saving||items.some(s=>s.busy)} onclick={()=>commit(ready)}>
            {ui('Import ready songs','Bereite Songs importieren')} ({ready.length})
          </button>
          {#each items as r,i}
            <button class="entry" aria-pressed={i===selected} onclick={()=>{stop();selected=i}}>
              {r.title||r.file.name}
              <small>{r.complete?'✓':r.error?ui('Check file','Datei prüfen'):r.busy?'…':duplicate(r)?ui('Duplicate','Duplikat'):r.audio?.name||r.link||tr('No recording')}</small>
            </button>
          {/each}
        </aside>
      {/if}
      {#if row}
        <section class="box">
          {#if !row.pasted||items.length>1}
            <div class="line">
              <h2>{row.project?'Fretted':row.pasted?ui('Pasted tab','Eingefügter Tab'):row.file.name}</h2>
              <button disabled={saving} onclick={()=>removeRow(selected)}>{tr('Remove')}</button>
            </div>
          {/if}
          {#if row.busy}<p role="status">{tr('Reading files…')}</p>
          {:else if row.error}<p role="alert">{row.error}</p>
          {:else if row.complete}<p class="ok">✓ {tr('Saved locally')}</p>
          {:else if row.score&&row.parsed&&summary}
            {let current=$derived(row)}
            {#snippet fields()}
              <div class="pair">
                <label>{tr('Title')}<input id="newTitle" maxlength="200" bind:value={row.title}/></label>
                <label>{tr('Artist')}<input id="newArtist" maxlength="200" bind:value={row.artist}/></label>
              </div>
              <div class="pair">
                {#if !row.pasted}
                  <label>{tr('Track')}
                    <select disabled={!!row.project||!!analysis} value={row.parsed!.track} onchange={e=>{
                      if(current.capoOverride!==undefined)current.timing=undefined;
                      current.parsed=selectTrack(current.file,current.parsed!.scoreId,current.score!,Number(e.currentTarget.value));
                      if(contribution?.print)void inspect(current,true);
                    }}>
                      {#each playable(current) as t}<option value={t.index}>{t.name} · {t.strings}</option>{/each}
                    </select>
                  </label>
                {/if}
                {#if !row.project}
                  {#if audio.length}
                    <label>{ui('Audio file','Audiodatei')}
                      <select value={row.audio} onchange={e=>attach(current,audio[e.currentTarget.selectedIndex-1])}>
                        <option value={undefined}>{tr('No recording')}</option>
                        {#each audio as sound}<option value={sound}>{sound.name}</option>{/each}
                      </select>
                    </label>
                  {/if}
                  {#if contribution&&(videos.length>1||(videos.length===1&&row.audio))&&(items.length===1||row.parsed!.scoreId===contribution.scoreId)}
                    <label>{ui('Community video','Community-Video')}
                      <select value={videoId(row.link)??''} onchange={e=>{
                        const id=e.currentTarget.value;
                        if(current.audio)attach(current);
                        current.manual=true;
                        current.link=id?'https://youtu.be/'+id:'';
                      }}>
                        <option value="">{ui('None','Keins')}</option>
                        {#each videos as id}
                          <option value={id}>{contribution.recordingId==='youtube.'+id?ui('Original','Original'):ui('Related','Verknüpft')} · {id}</option>
                        {/each}
                      </select>
                    </label>
                  {/if}
                  {#if !row.audio}<label>YouTube<input type="url" placeholder="https://youtu.be/…" bind:value={row.link} oninput={()=>current.manual=true}/></label>{/if}
                {:else}
                  <small>{row.link||row.audio?.name||tr('No recording')}</small>
                {/if}
              </div>
              {#if !row.project}
                <div class="line">
                  <label class="file">+ {tr('Recording')}<input type="file" accept="audio/*,.ogg,.flac" onchange={e=>{
                    const f=e.currentTarget.files?.[0];if(f){audio.push(f);attach(current,f);}
                  }}/></label>
                  {#if row.link&&!videoId(row.link)}<span role="alert">{ui('Check the YouTube link','YouTube-Link prüfen')}</span>{/if}
                </div>
              {/if}
            {/snippet}
            {#if choice&&row.pasted}
              <details class="editDetails" open={!row.suggested?.artist||!row.suggested?.title}>
                <summary>{ui('Edit song details and recording','Songdaten und Aufnahme bearbeiten')}</summary>
                <div class="stack">{@render fields()}</div>
              </details>
            {:else}
              {@render fields()}
            {/if}
            <div class="line">
              <CapoSelect id="newCapo" automatic={autoCapo(current)} override={current.capoOverride}
                disabled={!!analysis||saving||duplicate(current)} change={fret=>{
                  current.capoOverride=fret;
                  if(current.audio && !current.project)current.timing=undefined;
                }}/>
              <small>{ui('Written capo','Kapo laut Partitur')} {writtenCapo(current)}</small>
            </div>
            {#if contribution&&!row.project}
              {#if matchKind(row)==='musical'}
                <small>{ui('Same notes and rhythm · formatting differs','Gleiche Noten und gleicher Rhythmus · andere Formatierung')}</small>
              {:else if matchKind(row)==='grid'}
                <small>{ui('Same beat grid, different notes. Check the markers in Edit.','Gleiches Taktraster, andere Noten. Prüfe die Marker unter Bearbeiten.')}</small>
              {/if}
              {#if matchKind(row)==='different'}
                <small>{row.pasted?ui('The pasted tab differs from the original. You can save it without the shared timing.',
                  'Der eingefügte Tab weicht vom Original ab. Du kannst ihn ohne die geteilten Marker speichern.'):
                  ui('Different score. Shared markers will not be imported.','Andere Partitur. Geteilte Marker werden nicht übernommen.')}</small>
              {:else if !canImportMarkers(row)}
                <small>{ui('Score matches. Choose the original recording for the shared markers.','Partitur passt. Wähle die Originalaufnahme für die geteilten Marker.')}</small>
              {:else if !duplicate(row)&&!row.timing}
                <label class="check">
                  {#if matchKind(row)==='grid'}<input type="checkbox" bind:checked={row.allowGrid}/>
                  {:else}<input type="checkbox" bind:checked={useMarkers}/>{/if}
                  {linked(row)?ui('Use the shared recording markers if the video duration matches','Aufnahmemarker übernehmen, wenn die Videolänge passt'):
                    ui('Import matching community markers · Keep existing sync','Passende Community-Marker übernehmen · Vorhandene Sync bleibt erhalten')}
                </label>
              {/if}
            {/if}
            {#if row.timing}
              {let anchors=$derived(row.timing.anchors)}
              <p>{anchors.length} {ui('markers','Marker')} · {anchors.filter(a=>a.uncertain||(a.confidence??1)<.68).length} {ui('to review','zu prüfen')}{row.timing.meter?' · '+row.timing.meter:''}</p>
              {#if row.timing.transpose && row.capoOverride===undefined}
                {let shift=$derived(row.timing.transpose)}
                {let capo=$derived(row.score.tracks[row.parsed.track].staves[0].capo+shift)}
                <small>{ui('Recording','Aufnahme')} {shift>0?'+':''}{shift} {ui('semitones','Halbtöne')}
                  {#if capo>0}<strong>{tr(' · Capo at fret {fret}').replace('{fret}',String(capo))}</strong>{/if}
                </small>
              {/if}
            {:else if row.audio&&!duplicate(row)}
              <div class="line">
                {#if analysis}
                  <button onclick={stop}>{tr('Cancel')}</button><span role="status">{analysisText}</span>
                {:else}
                  <button onclick={()=>check(current)}>{ui('Check sync now','Sync jetzt prüfen')}</button>
                  <small>{ui('Otherwise analyzed on first open','Sonst erfolgt die Analyse beim ersten Öffnen')}</small>
                {/if}
              </div>
            {/if}
            {#if duplicate(row)}
              <p>{ui('Already in the library or import list. No files will be overwritten.','Bereits in Bibliothek oder Importliste. Keine Dateien werden überschrieben.')}</p>
              {let existing=$derived(existingSong(row))}
              {#if existing}
                {#if canImportMarkers(row)}
                  {#if synced(existing)}
                    <small>{ui('Your saved markers take priority.','Deine gespeicherten Marker haben Vorrang.')}</small>
                  {:else}
                    <button class="primary" disabled={saving} onclick={()=>fillMarkers(current,existing!)}>{ui('Import markers & open','Marker übernehmen und öffnen')}</button>
                  {/if}
                {/if}
                {#if row.project&&(row.timing||row.project.settings.practice||row.project.settings.capoOverride!==undefined)}
                  <button disabled={saving} onclick={()=>merge(current,existing!)}>{ui('Fill missing settings & open','Fehlende Einstellungen ergänzen und öffnen')}</button>
                {/if}
                <a href={sourceLink(existing)}>{ui('Open saved song','Gespeicherten Song öffnen')}</a>
              {/if}
            {:else}
              {#if row.pasted}
                <button class="appAction" disabled={!canSave(row)||saving||!!analysis} onclick={()=>commit([current],true)}>{ui('Paste & play','Einfügen und spielen')} ▶</button>
              {/if}
              <button id="saveEntry" class="primary" disabled={!canSave(row)||saving||!!analysis} onclick={()=>commit([current])}>{tr('Save & open')}</button>
            {/if}
            <div class="facts">
              <b>{summary.tempo} BPM · {summary.meter} · {summary.bars} {ui('bars','Takte')}</b>
              <span>{row.parsed.details?.tuning} · Capo {row.capoOverride??autoCapo(current)} · {ui('Difficulty','Schwierigkeit')} {row.parsed.details?.difficulty}/3</span>
              {#if row.album}<small>Album · {row.album}</small>{/if}
              {#if summary.key}<span>{ui('Key','Tonart')} · {summary.key}</span>{/if}
              {#if row.duration}<small>{tr('Recording')} · {Math.round(row.duration)} s</small>{/if}
              {#if summary.estimated}<small>{ui('Estimated rhythm','Geschätzter Rhythmus')}</small>{/if}
              {#if summary.chords.length}<span>{summary.chords.slice(0,18).join(' · ')}{summary.chords.length>18?' …':''}</span>{/if}
              <small>{summary.parts.slice(0,10).map(p=>p.name).join(' → ')}{summary.parts.length>10?' …':''}</small>
            </div>
            <Preview score={row.score} track={row.parsed.track} transpose={manualShift(current)??row.timing?.transpose??0}/>
          {/if}
        </section>
      {/if}
    </div>
  {/if}
</div>
<style>
  .inputs{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}
  .drop,.paste{display:flex;flex-direction:column;align-items:flex-start;justify-content:center;gap:10px;min-width:0;padding:16px 20px;border-radius:var(--radius)}
  .drop{border:1px dashed var(--accent);background:var(--tint)}
  .paste{border:1px solid var(--line);background:var(--panel)}
  .inputs strong{font:600 20px/1.2 var(--serif);color:var(--text)}
  .inputs textarea{flex:1;box-sizing:border-box;resize:vertical;min-height:84px}
  .entry small{display:block;margin-top:5px}
  @media(max-width:680px){
    .inputs{grid-template-columns:minmax(0,1fr);gap:10px}
    .drop,.paste{padding:14px}
    .drop{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center}
    .drop small{grid-column:1/-1}
    .drop .file{grid-column:2;grid-row:1}
  }
  .editDetails summary{color:var(--accent);cursor:pointer;font-weight:600}
  .editDetails .stack{margin-top:12px}
  .entry{text-align:left;overflow-wrap:anywhere;min-width:0;padding:12px}
  .facts{display:flex;gap:6px 22px;align-items:baseline;flex-wrap:wrap;padding:12px 0;border-block:1px solid var(--line);font-size:14px;overflow-wrap:anywhere}
  .facts small{width:100%}
  h2{flex:1;overflow-wrap:anywhere}
  textarea{font-family:var(--mono)!important;width:100%}
  a{color:var(--accent)}
</style>
