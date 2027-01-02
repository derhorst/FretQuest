<script lang="ts">
  import {untrack} from 'svelte';
  import {ui} from '../progress/profile.ts';
  import {session} from '../sync/community-session.ts';
  import CommunityAccount from '../sync/CommunityAccount.svelte';
  import {cloud,cloudError,type Cloud} from './cloud-client.ts';
  import {localCopy,remember} from './cloud-state.ts';
  import {displaySong} from './song-meta.ts';
  import {sourceLink,sources,withSource} from './song-sources.ts';
  import {songKey,type Song} from './song-store.ts';
  import type {Project,Permission,Report} from '../sync/cloud-wire.ts';
  import Publication from './Publication.svelte';
  import TabLink from '../sync/TabLink.svelte';

  let {rows,hash,refresh}:{rows:Song[];hash:string;refresh:()=>Promise<void>}=$props();
  const parent=$derived(hash.startsWith('#alternative=')?hash.slice(13):undefined);
  const initial=$derived(hash.startsWith('#cloud=')?hash.slice(7):'');
  let selected=$state(''),source=$state(''),audio=$state(false),sharing=$state(false);
  let admin=$state(false),busy=$state(false),error=$state(''),message=$state(''),ready=$state(false);
  let all=$state.raw<Project[]>([]),conflicts=$state<string[]>([]),reports=$state.raw<Report[]>([]);
  const privateRows=$derived(all.filter(p=>!p.public));
  const published=$derived(all.filter(p=>p.public));
  const editions=$derived(published.filter(p=>!published.some(n=>n.edition===p.edition&&n.revision>p.revision)));
  const base=$derived(rows.find(s=>s.key===(selected||initial)));
  const song=$derived(base&&source?withSource(base,sources(base).find(b=>songKey(base.scoreId,b)===source)):base);
  const current=$derived(song&&privateRows.find(p=>p.score===song.scoreId&&p.recording===
    (!song.backing||song.backing.kind==='local'&&!audio?'':(song.backing.kind==='youtube'?'youtube.':'')+song.backing.id)));
  let client:Cloud;
  $effect(()=>{
    const token=$session?.token;
    const controller=new AbortController();
    client=cloud(token??'',controller.signal);
    admin=false;all=[];reports=[];conflicts=[];busy=ready=false;message=error='';
    selected=source='';sharing=!!parent;audio=false;
    if(token)untrack(()=>void run(load));
    return ()=>controller.abort();
  });
  async function run(task:(api:Cloud)=>Promise<void>){
    if(busy)return;
    const api=client;
    busy=true;message=error='';
    try{await task(api);}
    catch(e){if(!api.signal.aborted)error=cloudError(e);}
    finally{if(!api.signal.aborted)busy=false;}
  }
  async function load(api:Cloud){
    const projects:Project[]=[];
    for(let page=0;page<25;page++){
      const data=await api.list(true,page);
      api.signal.throwIfAborted();admin=!!data.admin;
      projects.push(...data.items);
      if(!data.more)break;
    }
    api.signal.throwIfAborted();
    all=projects;ready=true;
  }
  function save(permission?:Permission,parts=false){
    if(!song)return;
    const target=song,previous=current?.digest;
    if(!permission&&previous&&!confirm(ui('Replace this private cloud copy with this device’s version?',
      'Diese private Cloud-Kopie durch die Version dieses Geräts ersetzen?')))return;
    void run(async api=>{
      const {makeProject}=await import('./cloud-projects.ts');
      const file=await makeProject(target,!!permission,audio,parts);
      const saved=await api.upload(file,permission?{access:'public',permission}:{access:'private',previous});
      if(!permission)remember(saved);
      await load(api);
      selected=source='';sharing=audio=false;
      conflicts=conflicts.filter(id=>id!==saved.id);
      message=permission?ui('Published in Community.','In der Community veröffentlicht.'):ui('Private copy saved.','Private Kopie gespeichert.');
    });
  }
  function receive(p:Project,play=false,replace=false){
    if(replace&&!confirm(ui('Use the cloud title, track, markers and sections on this device?',
      'Titel, Spur, Marker und Abschnitte aus der Cloud auf diesem Gerät übernehmen?')))return;
    void run(async api=>{
      const {install}=await import('./cloud-projects.ts');
      const entry=await install(api,p,rows,replace);
      if(play){location.assign(sourceLink(entry)+'&play=1');return;}
      if(replace)conflicts=conflicts.filter(id=>id!==p.id);
      await refresh();
      message=ui('Saved on this device.','Auf diesem Gerät gespeichert.');
    });
  }
  function sync(){
    void run(async api=>{
      await load(api);
      const {synchronize}=await import('./cloud-projects.ts');
      try{
        const result=await synchronize(api,privateRows,rows,title=>message=title+' …');
        conflicts=result.conflicts;
        message='↑ '+result.uploaded+' · ↓ '+result.downloaded+' · '+conflicts.length+' '+(conflicts.length===1?ui('conflict','Konflikt'):ui('conflicts','Konflikte'));
      }finally{if(!api.signal.aborted)await Promise.all([load(api),refresh()]);}
    });
  }
  function remove(p:Project){
    if(!confirm(p.public?ui('Withdraw this public version? Existing downloads will remain.',
      'Öffentliche Version zurückziehen? Bestehende Downloads bleiben erhalten.'):
      ui('Delete the private cloud copy? Local songs will remain.','Private Cloud-Kopie löschen? Lokale Songs bleiben erhalten.')))return;
    void run(async api=>{await api.request('remove',{id:p.id,digest:p.digest});await load(api);});
  }
  function review(id?:string,dismiss=false){
    const reason=id&&!dismiss?prompt(ui('Reason for removal','Grund für das Entfernen'))?.trim():'';
    if(id&&!dismiss&&!reason)return;
    void run(async api=>{
      if(id)await api.request(dismiss?'dismiss':'moderate',{id,reason});
      reports=await api.request('reports');
      if(!reports.length)message=ui('No open reports.','Keine offenen Meldungen.');
    });
  }
</script>

<section class="cloudList">
  <h2>{ui('Cloud library','Cloud-Bibliothek')}</h2>
  <p>{ui('Sign in on another device with the same account. Only songs you select here are backed up.',
    'Melde dich auf anderen Geräten mit demselben Konto an. Nur hier ausgewählte Songs werden gesichert.')}</p>
  <CommunityAccount disabled={busy}/>
  {#if error}<p role="alert">{error}</p>{/if}
  {#if message||busy}<p role="status">{message||ui('Working…','Wird geladen …')}</p>{/if}
  {#if $session}
    <fieldset disabled={busy}>
      <div class="line">
        <button onclick={()=>run(load)}>{ui('Refresh','Aktualisieren')}</button>
        {#if privateRows.length}<button class="appAction" onclick={sync}>{ui('Sync private songs','Private Songs abgleichen')}</button>{/if}
        {#if ready}<small>{(all.reduce((n,p)=>n+p.bytes,0)/1048576).toFixed(2)} / 256 MiB</small>{/if}
      </div>
      {#if ready&&rows.length}
        <div class="box">
          <div class="line">
            <select aria-label={ui('Local song','Lokaler Song')} value={base?.key??''}
              onchange={e=>{selected=e.currentTarget.value;source='';sharing=!!parent;audio=false;message='';}}>
              <option value="" disabled>{ui('Choose a local song…','Lokalen Song auswählen …')}</option>
              {#each rows as row}<option value={row.key}>{displaySong(row)}</option>{/each}
            </select>
            {#if song&&base&&sources(base).length>1}
              <select aria-label={ui('Source','Quelle')} value={songKey(song.scoreId,song.backing)}
                onchange={e=>{source=e.currentTarget.value;audio=false;}}>
                {#each sources(base) as b}
                  <option value={songKey(base.scoreId,b)}>{!b?'MIDI':b.kind==='local'?b.name:'YouTube · '+b.id}</option>
                {/each}
              </select>
            {/if}
          </div>
          {#if song}
            <p>{song.trackName} · {song.details?.tuning??''} · Capo {song.details?.capo??0}</p>
            <div class="line">
              <button aria-pressed={!sharing} onclick={()=>sharing=false}>{ui('Private backup','Private Sicherung')}</button>
              <button aria-pressed={sharing} onclick={()=>sharing=true}>{ui('Share publicly','Öffentlich teilen')}</button>
            </div>
            {#if sharing}
              {#key song}
                <Publication {song} {parent} {editions} publish={save}/>
              {/key}
            {:else}
              <p>{ui('Includes score, selected track, YouTube link, markers and practice sections. Up to 4 MiB per score, 24 MiB total per project.',
                'Enthält Partitur, Spur, YouTube-Link, Marker und Übungsabschnitte. Bis 4 MiB pro Partitur und 24 MiB pro Projekt.')}</p>
              {#if song.backing?.kind==='local'}
                <label><input type="checkbox" bind:checked={audio}/>{ui('Include the local recording and its markers in this private backup',
                  'Lokale Aufnahme samt Markern in dieser privaten Sicherung speichern')}</label>
              {/if}
              <div><button class="appAction" onclick={()=>save()}>{current?ui('Update private copy','Private Kopie aktualisieren'):ui('Back up privately','Privat sichern')}</button></div>
            {/if}
          {/if}
        </div>
      {/if}
      {#if ready&&!rows.length&&!all.length}<a href="#add">{ui('Add a song','Song hinzufügen')} →</a>{/if}
      {#if privateRows.length}
        <h3>{ui('Private songs','Private Songs')}</h3>
        <p>{ui('Sync transfers changes in both directions. If both copies changed, choose which one to keep. Deletions stay local.',
          'Der Abgleich überträgt Änderungen in beide Richtungen. Bei Konflikten wählst du die Version. Löschungen werden nicht übertragen.')}</p>
      {/if}
      {#each [...privateRows,...published] as p,i (p.id)}
        {let local=$derived(localCopy(rows,p))}
        {#if i===privateRows.length}<h3>{ui('My public scores','Meine öffentlichen Partituren')}</h3>{/if}
        <article>
          <div class="details">
            <strong>{displaySong(p)} · v{p.revision}</strong>
            <small>{new Date(p.updated).toLocaleString()} · {p.markers} {ui('markers','Marker')} · {p.recording.startsWith('youtube.')?'YouTube':p.recording?ui('Audio','Audio'):'MIDI'}</small>
            {#if p.public}<small>{p.label} · {p.license} · ↑ {p.up} ↓ {p.down}</small>{/if}
            {#if conflicts.includes(p.id)&&local}
              <p role="alert">{ui('Conflicting changes','Änderungskonflikt')}</p>
              <small>{ui('On this device','Auf diesem Gerät')} · {displaySong(local)} · {local.trackName} · {new Date(local.updated).toLocaleString()}</small>
            {/if}
          </div>
          <div class="line">
            {#if local}
              <a href={sourceLink(local)+'&play=1'}>▶ {ui('Play','Spielen')}</a>
              {#if !p.public}
                <button onclick={()=>receive(p,false,true)}>{ui('Use cloud','Cloud übernehmen')}</button>
                <button onclick={()=>{selected=local.key;source=songKey(local.scoreId,local.backing);audio=!!p.recording&&local.backing?.kind==='local';sharing=false;save();}}>{ui('Use local','Lokal übernehmen')}</button>
              {/if}
            {:else}
              <button onclick={()=>receive(p,true)}>▶ {ui('Play','Spielen')}</button>
              <button onclick={()=>receive(p)}>{ui('Save here','Hier speichern')}</button>
            {/if}
            <button onclick={()=>remove(p)}>{p.public?ui('Withdraw','Zurückziehen'):ui('Delete backup','Sicherung löschen')}</button>
          </div>
        </article>
      {/each}
      {#if $session.provider==='github'&&admin}
        <button onclick={()=>review()}>{ui('Review score reports','Partiturmeldungen prüfen')}</button>
        {#each reports as r}
          <article><div class="details"><strong>{displaySong(r)}</strong>{r.reason} · {r.credit}<TabLink url={r.url}/></div>
            <button onclick={()=>review(r.id,true)}>{ui('Dismiss','Abweisen')}</button>
            <button onclick={()=>review(r.id)}>{ui('Remove score','Partitur entfernen')}</button>
          </article>
        {/each}
      {/if}
    </fieldset>
  {/if}
</section>
