<script lang="ts">
  import {onDestroy} from 'svelte';
  import {ui} from '../progress/profile.ts';
  import {identity} from '../studio/transfer.ts';
  import {contributions,pageSize,type Contribution} from '../sync/community-account.ts';
  import {CommunityError,transport} from '../sync/community-client.ts';
  import {clearSession,endpoint,session} from '../sync/community-session.ts';
  import MyScores from './MyScores.svelte';
  import CommunityAccount from '../sync/CommunityAccount.svelte';
  import TabLink from '../sync/TabLink.svelte';
  import VideoLinks from '../sync/VideoLinks.svelte';
  import {videoId,maxRelatedVideos} from '../sync/video-id.ts';
  import TabSourceField from '../sync/TabSourceField.svelte';
  import {tabSource} from '../sync/tab-source.ts';
  import {feedbackText,standingLabel,trustHint} from '../sync/community-labels.ts';
  import {publicName,searchText,terms,type CatalogSong} from '../sync/community-catalog.ts';
  import ListingFields from '../sync/ListingFields.svelte';
  import {displaySong,songInfo} from './song-meta.ts';
  import {readSong,type Song} from './song-store.ts';
  import {sources,sourceLink,withSource} from './song-sources.ts';

  let {songs,choose}:{songs:Song[];choose:(item:CatalogSong)=>void}=$props();
  let scores=$state<MyScores>();
  const titles={
    pending:ui('Not shared','Nicht veröffentlicht'),published:ui('Published','Veröffentlicht'),
    hidden:ui('Hidden','Ausgeblendet'),revoked:ui('Withdrawn','Zurückgezogen'),
    superseded:ui('Replaced','Ersetzt')
  };
  const date=new Intl.DateTimeFormat(document.documentElement.lang,{dateStyle:'medium',timeStyle:'short'});
  const library=$derived(new Map(songs.flatMap(song=>sources(song).map(backing=>{
    const {scoreId,recordingId}=identity({...song,backing});
    return [scoreId+'.'+recordingId,withSource(song,backing)] as const;
  }))));
  let items=$state.raw<Contribution[]>([]),more=$state(false),busy=$state(false),error=$state('');
  let admin=$state(false);
  let editId=$state(''),link=$state(''),editor=$state<'source'|'video'|'listing'>('source');
  let name=$state({title:'',artist:''}),query=$state('');
  const words=$derived(terms(query));
  const filtered=$derived(items.filter(item=>{
    const song=library.get(item.scoreId+'.'+item.recordingId);
    const text=searchText([song?.title,song?.artist,item.listing?.title,item.listing?.artist,item.tabUrl,
      item.recordingId,item.scoreId,item.id,...(item.videoIds??[])].join(' '));
    return words.every(w=>text.includes(w));
  }));
  const parsedVideo=$derived(videoId(link));
  let pending:AbortController|undefined;
  onDestroy(()=>pending?.abort());
  $effect(()=>{
    const token=$session?.token;
    pending?.abort();
    pending=undefined;
    items=[];more=busy=admin=false;
    query=editId=link='';
    if(token){error='';void load(token);}
  });

  // Keep the search terms on the device so private library names are searchable.
  // Read additional pages only while there are fewer than a page of matches.
  $effect(()=>{
    const token=$session?.token,last=items.at(-1);
    if(!token||!last||!words.length||!more||busy||error||editId||filtered.length>=pageSize)return;
    const timer=setTimeout(()=>void load(token,last),400);
    return ()=>clearTimeout(timer);
  });

  async function request(token:string,action:'fingerprint'|'mine'|'withdraw'|'source'|'video'|'listing',body:object,apply:(data:any)=>void){
    const controller=pending=new AbortController();
    busy=true;
    error='';
    try{
      const data=await transport(endpoint,token,controller.signal)(action,{version:1,...body});
      if(!controller.signal.aborted&&token===$session?.token)apply(data);
    }catch(e){
      if(controller.signal.aborted)return;
      if(e instanceof CommunityError&&e.status===401){
        clearSession(token);
        error=ui('Session expired. Sign in again.','Sitzung abgelaufen. Melde dich erneut an.');
      }else error=ui('Could not update contributions. Please refresh.','Beiträge konnten nicht aktualisiert werden. Bitte aktualisieren.');
    }finally{if(pending===controller){busy=false;pending=undefined;}}
  }
  function updateVideo(token:string,item:Contribution,id:string,remove=false){
    if(remove&&!confirm(ui('Remove this public link?','Diesen öffentlichen Link entfernen?')+'\nhttps://youtu.be/'+id))return;
    void request(token,'video',{id:item.id,videoId:id,remove},ok=>{
      if(ok!==true)throw Error('Video update failed');
      const current=item.videoIds??[];
      const videoIds=remove?current.filter(v=>v!==id):[...current,id];
      items=items.map(row=>row.id===item.id?{...row,videoIds}:row);
      editId=link='';
    });
  }
  async function enableMatching(token:string,item:Contribution,song:Song){
    if(!confirm(ui('Share hashes of the notes and rhythm to match reformatted tabs? The score stays on this device.',
      'Fingerabdrücke von Noten und Rhythmus für anders formatierte Tabs teilen? Die Partitur bleibt auf diesem Gerät.')))return;
    busy=true;
    try{
      const [{fingerprint},{inspectSong},[file]]=await Promise.all([
        import('../notation/score-identity.ts'),import('./song-form.ts'),readSong(withSource(song,undefined))
      ]);
      const {score,parsed}=await inspectSong(file,undefined,false);
      if(!score||parsed?.scoreId!==item.scoreId)throw Error('Missing score');
      const print=await fingerprint(score,song.track);
      if(token!==$session?.token)return;
      await request(token,'fingerprint',{id:item.id,scoreId:item.scoreId,print},()=>{
        items=items.map(row=>row.id===item.id?{...row,hasPrint:true}:row);
      });
    }catch{error=ui('Could not read the original score.','Originalpartitur konnte nicht geladen werden.');}
    finally{if(token===$session?.token)busy=false;}
  }
  function saveName(token:string,id:string,remove=false){
    const listing=remove?undefined:publicName(name);
    if(!remove&&!listing)return;
    void request(token,'listing',{id,listing:listing??null},ok=>{
      if(ok!==true)throw Error('Title update failed');
      items=items.map(row=>row.id===id?{...row,listing}:row);
      editId='';
    });
  }
  function saveLink(token:string,id:string){
    const tabUrl=tabSource(link.trim())??null;
    if(link.trim()&&!tabUrl)return;
    void request(token,'source',{id,tabUrl},ok=>{
      if(ok!==true)throw Error('Source update failed');
      items=items.map(row=>row.id===id?{...row,tabUrl}:row);
      editId=link='';
    });
  }
  function load(token:string,last?:Contribution){
    const body=last?{cursor:{id:last.id,createdAt:last.createdAt}}:{};
    return request(token,'mine',body,data=>{
      const page=contributions(data);
      admin=page.admin===true;
      items=last?[...items,...page.items]:page.items;
      if(!last)editId=link='';
      more=page.more;
    });
  }
  function withdraw(token:string,item:Contribution,name:string){
    if(!confirm(ui('Withdraw these markers? This cannot be undone.','Diese Marker unwiderruflich zurückziehen?')+'\n'+name))return;
    void request(token,'withdraw',{id:item.id},ok=>{
      if(ok!==true)throw Error('Withdrawal failed');
      items=items.map(row=>row.id===item.id?{...row,status:'revoked'}:row);
    });
  }
</script>

<section aria-labelledby="mineTitle">
  <div class="top">
    <h2 id="mineTitle">{ui('My contributions','Meine Beiträge')}</h2>
    <a href="#community">{ui('Search community songs','Community-Songs suchen')} →</a>
    {#if $session&&admin}<a class="admin" href="#admin">{ui('Administration','Verwaltung')} →</a>{/if}
    {#if $session}<button disabled={busy} onclick={()=>{scores?.refresh();void load($session!.token)}}>{ui('Refresh','Aktualisieren')}</button>{/if}
  </div>
  {#if !$session}
    <p>{ui('Sign in to share scores and sync markers, see community votes and withdraw your submissions. Searching and practicing stay available without an account.',
      'Melde dich an, um Partituren und Marker zu teilen, Bewertungen zu sehen und Beiträge zurückzuziehen. Suchen und Üben geht auch ohne Konto.')}</p>
  {/if}
  <CommunityAccount disabled={busy}/>
  {#if error}<p role="alert">{error}</p>{/if}
  {#if $session}
    {#if busy}<p role="status">{ui('Updating…','Aktualisiere …')}</p>{/if}
    <input class="filter" type="search" bind:value={query} oninput={()=>editId=''}
      aria-label={ui('Search my contributions','Meine Beiträge durchsuchen')}
      placeholder={ui('Title, artist, link or ID…','Titel, Interpret, Link oder ID…')}/>
    {#key $session.token}<MyScores bind:this={scores} token={$session.token} {words}/>{/key}
    {#if !items.length&&!busy&&!error}
      <p>{ui('No shared markers yet. Open a song with a recording, then go to Edit → Community sync.',
        'Noch keine geteilten Marker. Öffne einen Song mit Aufnahme und gehe zu Bearbeiten → Community-Synchronisation.')}</p>
      <a href="#saved">{ui('Choose a song','Song auswählen')} →</a>
    {:else if items.length}
      <p>{ui('Search your contributions and local song names.','Durchsuche deine Beiträge und lokalen Songnamen.')} {trustHint}</p>
      {#if !filtered.length&&!more&&!busy}<p role="status">{ui('No matching markers.','Keine passenden Marker.')}</p>{/if}
    {/if}
    {#each filtered as item (item.id)}
      {let song=$derived(library.get(item.scoreId+'.'+item.recordingId))}
      {let title=$derived(song?displaySong(song):item.listing?displaySong(item.listing):ui('Score','Partitur')+' '+item.scoreId.slice(0,8)+' · '+(item.recordingId.startsWith('youtube.')?'YouTube '+item.recordingId.slice(8):ui('Recording','Aufnahme')+' '+item.recordingId.slice(0,8)))}
      <article>
        <div class="info">
          {#if song}<a href={sourceLink(song)}>{title}</a>{:else}<strong>{title}</strong>{/if}
          {#if item.listing}
            <div>{ui('Public name','Öffentlicher Name')} · {displaySong(item.listing)}</div>
          {/if}
          <div>{date.format(item.createdAt*1000)} · {item.markers} {ui('markers','Marker')} · {Math.floor(item.duration/60)}:{String(Math.floor(item.duration)%60).padStart(2,'0')}</div>
          {#if item.status==='published'||item.up+item.down}
            <div>{feedbackText(item)}</div>
          {/if}
          <TabLink url={item.tabUrl}/>
          <VideoLinks ids={item.videoIds} disabled={busy}
            remove={item.status==='published'?id=>updateVideo($session!.token,item,id,true):undefined}/>
        </div>
        <strong class={item.status==='published'?item.standing:item.status}>
          {item.status==='published'?(item.standing==='trusted'?standingLabel.trusted:titles.published):item.status==='hidden'&&item.standing==='low'?standingLabel.low:titles[item.status]}
        </strong>
        {#if item.status==='published'&&editId!==item.id}
          {#if song&&!item.hasPrint}
            <button disabled={busy} onclick={()=>enableMatching($session!.token,item,song)}>{ui('Match reformatted tabs','Anders formatierte Tabs erkennen')}</button>
          {/if}
          {#if !song}
            <button disabled={busy} onclick={()=>choose(item)}>{ui('Import','Importieren')}</button>
          {/if}
          <button disabled={busy} onclick={()=>{
            editId=item.id;editor='listing';
            name=item.listing?{...item.listing}:song?songInfo(song):{title:'',artist:''};
          }}>{item.listing?ui('Edit public name','Öffentlichen Namen ändern'):ui('Share song name','Songnamen teilen')}</button>
          <button disabled={busy} onclick={()=>{editId=item.id;editor='source';link=item.tabUrl??''}}>
            {item.tabUrl?ui('Edit source','Quelle ändern'):ui('Add source','Quelle hinzufügen')}
          </button>
          {#if (item.videoIds?.length??0)<maxRelatedVideos}
            <button disabled={busy} onclick={()=>{editId=item.id;editor='video';link=''}}>
              {ui('Add YouTube link','YouTube-Link hinzufügen')}
            </button>
          {/if}
        {/if}
        {#if item.status!=='revoked'&&editId!==item.id}
          <button disabled={busy} onclick={()=>withdraw($session!.token,item,title)}>{ui('Withdraw','Zurückziehen')}</button>
        {/if}
        {#if item.status==='published'&&editId===item.id}
          <div class="edit">
            {#if editor==='listing'}
              <ListingFields bind:value={name} disabled={busy}/>
              <button disabled={busy||!publicName(name)} onclick={()=>saveName($session!.token,item.id)}>{ui('Publish name','Namen veröffentlichen')}</button>
              {#if item.listing}
                <button disabled={busy} onclick={()=>saveName($session!.token,item.id,true)}>{ui('Remove public name','Öffentlichen Namen entfernen')}</button>
              {/if}
            {:else if editor==='video'}
              {let duplicate=$derived(parsedVideo&&(item.videoIds?.includes(parsedVideo)||item.recordingId==='youtube.'+parsedVideo))}
              <label>{ui('YouTube link','YouTube-Link')}
                <input type="url" disabled={busy} bind:value={link} placeholder="https://youtu.be/…"/>
              </label>
              {#if link.trim()&&!parsedVideo}
                <small role="alert">{ui('Enter a valid YouTube video link.','Gib einen gültigen YouTube-Link ein.')}</small>
              {:else if duplicate}
                <small role="alert">{ui('This video is already linked.','Dieses Video ist bereits verknüpft.')}</small>
              {:else}
                <small>{ui('The video ID will be public. The sync stays with the original recording.',
                  'Die Video-ID wird veröffentlicht. Die Synchronisation bleibt bei der ursprünglichen Aufnahme.')}</small>
              {/if}
              <button disabled={busy||!parsedVideo||!!duplicate} onclick={()=>updateVideo($session!.token,item,parsedVideo!)}>
                {ui('Publish YouTube link','YouTube-Link veröffentlichen')}
              </button>
            {:else}
              <TabSourceField bind:value={link} disabled={busy}/>
              <button disabled={busy||!!link.trim()&&!tabSource(link.trim())||link.trim()===(item.tabUrl??'')} onclick={()=>saveLink($session!.token,item.id)}>
                {link.trim()?ui('Publish link','Link veröffentlichen'):ui('Remove link','Link entfernen')}
              </button>
            {/if}
            <button disabled={busy} onclick={()=>{editId=link=''}}>{ui('Cancel','Abbrechen')}</button>
          </div>
        {/if}
      </article>
    {/each}
    {#if more}<button disabled={busy} onclick={()=>load($session!.token,items.at(-1))}>{ui('Show more','Mehr anzeigen')}</button>{/if}
  {/if}
</section>

<style>
  .filter{width:min(100%,560px);margin-top:16px;box-sizing:border-box}
  .top a{color:var(--accent);font-weight:600}
  .admin{color:var(--accent);font-weight:650;margin-left:auto}
  section{padding:clamp(12px,3vw,26px);border:1px solid var(--line);border-radius:8px;background:var(--panel)}
  .top,article{display:flex;align-items:center;flex-wrap:wrap;gap:10px 20px;justify-content:space-between}
  h2{margin:0;font:500 clamp(20px,5.5vw,27px)/1.2 var(--serif);text-transform:none;letter-spacing:normal;color:var(--text)}
  p{max-width:68ch;color:var(--muted)}
  [role=alert]{color:var(--bad)}
  article{border-top:1px solid var(--line);padding:16px 0;font-size:14px}
  .info{flex:1 1 270px;min-width:0;color:var(--muted);overflow-wrap:anywhere}
  .info strong,.info a{font-size:16px;font-weight:650;color:var(--text)}
  .info a:hover,.pending{color:var(--accent)}
  .revoked,.hidden,.superseded,.new{color:var(--muted)}
  .edit{width:100%}
  .edit input{display:block;width:100%;margin:5px 0;padding:8px;font:400 16px var(--sans);color:var(--text);background:var(--bg);border:1px solid var(--line);border-radius:5px;box-sizing:border-box}
  .edit small{display:block;font-size:13px}
  .edit button{margin:8px 8px 0 0}
  .trusted{color:var(--good)}
  @media(max-width:600px){.info{flex-basis:100%}.top{gap:6px}}
</style>
