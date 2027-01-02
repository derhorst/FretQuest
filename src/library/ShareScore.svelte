<script lang="ts">
  import {onDestroy,onMount,untrack} from 'svelte';
  import {ui} from '../progress/profile.ts';
  import CommunityAccount from '../sync/CommunityAccount.svelte';
  import ListingFields from '../sync/ListingFields.svelte';
  import {session,endpoint,clearSession} from '../sync/community-session.ts';
  import {CommunityError} from '../sync/community-client.ts';
  import {licenses,maxScoreBytes,scoreFormat,validMeta,type License,type ScoreMeta} from '../sync/score-wire.ts';
  import {tabSource} from '../sync/tab-source.ts';
  import {songInfo} from './song-meta.ts';
  import {readSong,type Song} from './song-store.ts';
  import {sources,withSource} from './song-sources.ts';
  import {shareScore} from './score-sources.ts';

  let {song}:{song:Song}=$props();
  let name=$state(untrack(()=>songInfo(song)));
  let credit=$state(''),license=$state<License|''>(''),url=$state(''),confirmed=$state(false);
  let file=$state.raw<File>(),busy=$state(false),error=$state(''),unavailable=$state('');
  const videos=$derived(sources(song).flatMap(b=>b?.kind==='youtube'?[b.id]:[]));
  let video=$state('');
  $effect(()=>{
    if(!$session)confirmed=false;
  });
  const ext=$derived(file?.name.match(/\.[^.]+$/)?.[0].toLowerCase()??'');
  const meta=$derived<ScoreMeta>({title:name.title.trim(),artist:name.artist.trim(),track:song.track,
    credit:credit.trim(),license:license as License,url:url.trim(),ext,videoId:video||undefined});
  const ready=$derived(file&&$session&&confirmed&&validMeta(meta)&&!busy&&!unavailable);
  const controller=new AbortController();
  onDestroy(()=>controller.abort());
  onMount(()=>{
    // Never open the local audio file when preparing a publication.
    void readSong(withSource(song,undefined)).then(([score])=>{
      file=score;
      if(!score.size||score.size>maxScoreBytes)unavailable=ui('Choose a score of up to 256 KiB.','Wähle eine Partitur mit maximal 256 KiB.');
      else if(!scoreFormat(ext))unavailable=ui('This format cannot be shared.','Dieses Format kann nicht geteilt werden.');
    }).catch(()=>unavailable=ui('Local score unavailable.','Lokale Partitur nicht verfügbar.'));
  });
  async function publish(){
    if(!ready||!file||!$session)return;
    const token=$session.token;
    busy=true;error='';
    try{
      await shareScore(endpoint,token,controller.signal,file,song.scoreId,meta,confirmed);
      if(!controller.signal.aborted&&token===$session?.token)location.hash='#contributions';
    }catch(e){
      if(controller.signal.aborted)return;
      const status=e instanceof CommunityError?e.status:0;
      if(status===401)clearSession(token);
      error=status===409?ui('This exact score is already in the catalog.','Diese Partitur ist bereits im Katalog.'):
        status===507?ui('The score storage limit has been reached.','Das Speicherlimit für Partituren ist erreicht.'):
        status===422?ui('The file failed the format or identity check.','Format oder Prüfsumme der Datei stimmt nicht.'):
        ui('Could not share this score. Please try again.','Partitur konnte nicht geteilt werden. Versuche es erneut.');
    }finally{busy=false;}
  }
</script>

<section class="box">
  <h3>{song.title}</h3>
  {#if song.publication}<small>{ui('Original credit','Ursprüngliche Namensnennung')} · {song.publication.credit} · {song.publication.license}</small>{/if}
  {#if file}<small>{song.trackName} · {ext} · {Math.ceil(file.size/1024)} KiB / 256 KiB</small>{/if}
  {#if unavailable}
    <p role="alert">{unavailable}</p>
  {:else}
    <p>{ui('Anyone can download the complete original score, including embedded text, all tracks and metadata. Audio files and practice history stay private.',
      'Alle können die Originalpartitur samt Texten, allen Spuren und Metadaten herunterladen. Audiodateien und Übungsverlauf bleiben privat.')}</p>
    <CommunityAccount disabled={busy}/>
    {#if $session}
      <form class="stack" onsubmit={e=>{e.preventDefault();void publish()}}>
        <ListingFields bind:value={name} disabled={busy}/>
        <div class="pair">
          <label>{ui('Creator / attribution','Urheber / Namensnennung')}
            <input required maxlength="200" bind:value={credit} disabled={busy}/>
          </label>
          <label>{ui('License','Lizenz')}
            <select required disabled={busy} bind:value={license} onchange={()=>confirmed=false}>
              <option value="">{ui('Choose a license','Lizenz wählen')}</option>
              {#each licenses as l}<option value={l}>{l}</option>{/each}
            </select>
          </label>
        </div>
        <label>{ui('Source URL','Quell-URL')}{license==='Public domain'?' *':''}
          <input type="url" required={license==='Public domain'} maxlength="1024" placeholder="https://…" bind:value={url} disabled={busy}/>
        </label>
        {#if (url.trim()||license==='Public domain')&&!tabSource(url.trim())}
          <small role="alert">{ui('Enter a public HTTPS source.','Gib eine öffentliche HTTPS-Quelle an.')}</small>
        {/if}
        {#if videos.length}
          <label>{ui('Public backing track','Öffentliche Begleitung')}
            <select bind:value={video} disabled={busy}>
              <option value="">{ui('Score only','Nur Partitur')}</option>
              {#each videos as id}<option value={id}>YouTube · {id}</option>{/each}
            </select>
          </label>
        {/if}
        <small>{ui('Published markers for this score are linked automatically. Share new timing separately in Edit → Community sync.',
          'Veröffentlichte Marker für diese Partitur werden automatisch verknüpft. Neue Marker kannst du unter Bearbeiten → Community-Synchronisation teilen.')}</small>
        <label class="check"><input type="checkbox" required disabled={busy} bind:checked={confirmed}/>
          {ui('I can distribute the work, arrangement and all included content under these terms.',
            'Ich darf Werk, Arrangement und alle enthaltenen Inhalte unter diesen Bedingungen verbreiten.')}</label>
        <div class="line"><button class="appAction" disabled={!ready}>{busy?ui('Publishing…','Veröffentliche …'):ui('Publish score','Partitur veröffentlichen')}</button>
          <a href="#saved">{ui('Cancel','Abbrechen')}</a></div>
      </form>
    {/if}
  {/if}
  {#if error}<p role="alert">{error}</p>{/if}
</section>
<style>
  section{max-width:760px;margin:auto}
  label:not(.check){display:grid;gap:6px}
  p{margin:0;color:var(--muted)}
  [role=alert]{color:var(--bad)}
  .check{align-items:flex-start}
  a{color:var(--accent)}
</style>
