<script lang="ts">
  import {onMount} from 'svelte';
  import {ui,read,save} from '../progress/profile.ts';
  import {tr} from '../i18n/i18n.ts';
  import {readSong,saveSong,listSongs,type Song} from '../library/song-store.ts';
  import {findSource} from '../library/song-sources.ts';
  import {prepareSong,inspectSong} from '../library/song-form.ts';
  import {importSong} from '../notation/import-score.ts';
  import {chordFrets} from '../notation/text-score.ts';
  import {videoId} from '../sync/youtube.ts';
  import {arrangementFile,barCount,create,decodeArrangement,editable,emptyFrets,meters,move,names,put,
    removePart,renderArrangement,simplify,standard,transpose,units,validateArrangement,type Arrangement,type Hit} from './arrangement.ts';
  import {adjacent,setFret} from './steps.ts';
  import StepGrid from './StepGrid.svelte';
  import Preview from './Preview.svelte';
  import AddYouTube from '../library/AddYouTube.svelte';

  let {song,refresh}:{song?:Song;refresh:()=>Promise<void>}=$props();
  const draftKey=$derived('studio.v1.'+(song?.key??'new'));
  const adapting=$derived(song&&!song.name.endsWith('.fretarr'));
  let doc=$state.raw<Arrangement>(create());
  let undo=$state.raw<Arrangement[]>([]),redo=$state.raw<Arrangement[]>([]);
  let pos=$state(0),bar=$state(0),at=$state(0),tab=$state(false),chord=$state(''),drag=-1;
  let ready=$state(false),error=$state(''),status=$state(''),busy=$state(false),restored=$state(false);
  let audio=$state.raw<File>(),url=$state(''),link=$state(''),player=$state<HTMLAudioElement>()!;
  let details=$state(true),structure=$state(true);
  let firstBeat=$state(0),grid=$state(8),advance=$state(true);
  let appendOnEntry=$state(false);
  let editor=$state<StepGrid>()!;
  let video=$state<AddYouTube>()!;
  const cursor=$derived({part:pos,bar,at});
  const previous=$derived(adjacent(doc,cursor,grid,-1));
  const next=$derived(adjacent(doc,cursor,grid,1));
  const part=$derived(doc.parts[doc.order[pos]]);
  const hits=$derived(part.bars[bar]);
  const hit=$derived(hits.find(h=>h.at===at));
  const size=$derived(units(doc.meter));
  const length=$derived((hits.find(h=>h.at>at)?.at??size)-at);
  const total=$derived(barCount(doc));
  const number=$derived(doc.order.slice(0,pos).reduce((n,i)=>n+doc.parts[i].bars.length,0)+bar+1);
  const valid=$derived(doc.parts.some(p=>p.bars.some(b=>b.some(h=>h.frets.some(n=>n>=0)))));
  const preview=$derived.by(()=>{
    if(!valid)return;
    try{return renderArrangement(doc);}catch{return;}
  });
  const grips=['C','D','E','F','G','A','Am','Dm','Em','Bm','A7','D7','G7'];
  const tunings=[{name:'Standard',notes:standard},{name:'Drop D',notes:[38,45,50,55,59,64]},
    {name:'E♭',notes:[39,44,49,54,58,63]},{name:'DADGAD',notes:[38,45,50,55,57,62]}];
  const tuning=$derived(tunings.findIndex(t=>t.notes.join()===doc.tuning.join()));
  const title=(i:number)=>doc.parts[doc.order[i]].name;
  const linked=(i:number)=>doc.order.filter(n=>n===doc.order[i]).length>1;
  const beat=(n:number)=>String(n/(doc.meter.endsWith('/8')?4:8)+1).replace('.',ui('.',','));
  const summary=(h:Hit)=>h.chord||(h.frets.every(n=>n<0)?'𝄽':h.frets.filter(n=>n>=0).join('/'));
  const fail=(e:unknown)=>error=e instanceof Error?e.message:String(e);
  let initial:Arrangement;
  function reset(){
    if(!confirm(ui('Discard this draft?','Diesen Entwurf verwerfen?')))return;
    change(a=>Object.assign(a,initial));save(draftKey,null);status='';select(0);
  }
  onMount(()=>{
    void load();
    return ()=>{if(url)URL.revokeObjectURL(url);};
  });
  async function load(){
    try{
      initial=create();
      if(song){
        const [file,sound]=await readSong(song);
        const bytes=new Uint8Array(await file.arrayBuffer());
        initial=adapting?editable(await importSong(bytes,undefined,file.name),song.track):decodeArrangement(bytes);
        initial.title=song.title.slice(0,200);initial.artist=song.artist?.slice(0,200)??'';
        if(song.backing?.kind==='youtube')link='https://youtu.be/'+song.backing.id;
        if(sound)attach(sound);
      }
      doc=initial;
      const saved=read<Arrangement|null>(draftKey,null);
      if(saved){
        try{doc=validateArrangement(saved);restored=true;}catch{error=ui('Could not restore the draft.','Entwurf konnte nicht geladen werden.');}
      }
      details=!song;structure=!matchMedia('(max-width:750px)').matches;
      grid=doc.meter.endsWith('/8')?4:8;ready=true;select(0);
    }catch(e){fail(e);}
  }
  function attach(file?:File){
    if(url)URL.revokeObjectURL(url);
    audio=file;url=file?URL.createObjectURL(file):'';
    firstBeat=0;if(file)link='';
  }
  function setMeter(value:string){
    const denominator=doc.meter.split('/')[1];
    if(change(a=>a.meter=value)&&denominator!==value.split('/')[1]){
      grid=value.endsWith('/8')?4:8;
      if(!hit)select(pos,bar,at-at%grid);
    }
  }
  function select(index:number,b=0,t=0){
    appendOnEntry=false;
    pos=Math.max(0,Math.min(doc.order.length-1,index));
    bar=Math.max(0,Math.min(doc.parts[doc.order[pos]].bars.length-1,b));
    at=t<size?t:0;
    chord=hit?.chord??'';
  }
  function replace(next:Arrangement){
    doc=next;error='';restored=false;
    select(pos,bar,at);
    status=save(draftKey,next)?ui('Draft saved locally','Entwurf lokal gespeichert'):ui('Draft storage full','Kein Platz für den Entwurf');
  }
  function change(update:(a:Arrangement)=>void){
    const next=structuredClone(doc);
    try{
      update(next);
      validateArrangement(next);
      undo=[...undo.slice(-39),doc];redo=[];replace(next);return true;
    }catch(e){fail(e);return false;}
  }
  function history(back:boolean){
    const stack=back?undo:redo;
    if(!stack.length)return;
    if(back){redo=[...redo,doc];undo=undo.slice(0,-1);}
    else{undo=[...undo,doc];redo=redo.slice(0,-1);}
    replace(stack.at(-1)!);
  }
  function addSection(mode:'new'|'copy'|'link'){
    change(a=>{
      let id=a.order[pos];
      if(mode!=='link'){
        const data=mode==='new'?{name:ui('Section ','Abschnitt ')+(a.parts.length+1),bars:[[]]}:structuredClone(a.parts[id]);
        id=a.parts.push(data)-1;
      }
      a.order.splice(pos+1,0,id);
    });
    select(pos+1);
  }
  function reorder(from:number,to:number){
    change(a=>move(a.order,from,to));select(to);drag=-1;
  }
  function addBar(copy=false){
    const insert=bar+1;
    if(change(a=>a.parts[a.order[pos]].bars.splice(insert,0,copy?structuredClone(hits):[])))select(pos,insert);
  }
  function navigate(direction:1|-1,extend=false){
    const target=direction===1?next:previous;
    if(target)select(target.part,target.bar,target.at);
    else if(extend&&direction===1)addBar();
  }
  function modify(update:(list:Hit[])=>void){
    return change(a=>update(a.parts[a.order[pos]].bars[bar]));
  }
  // Wait for the next entry before creating a new bar. Saving immediately
  // after the last beat must never leave a trailing empty measure.
  function enter(symbol:string|undefined,forward:boolean){
    const append=appendOnEntry&&forward;
    if(!change(a=>{
      const bars=a.parts[a.order[pos]].bars;
      const note={at:append?0:at,frets:symbol?chordFrets(symbol):emptyFrets(),chord:symbol,
        words:append?undefined:hit?.words};
      if(append)bars.push([note]);
      else put(bars[bar],note);
    }))return;
    if(append)select(pos,bar+1);
    if(!forward)return;
    if(next)navigate(1);
    else if(!tab){appendOnEntry=true;chord='';}
  }
  function place(name:string,forward=false){
    if(name.trim())enter(name.trim(),forward);
  }
  function chordKey(e:KeyboardEvent){
    if(e.key!=='Enter'||e.isComposing)return;
    e.preventDefault();
    if(audio&&!player.paused)tap();
    else if(chord.trim())place(chord,advance);
  }
  function rest(){
    enter(undefined,tab||advance);
  }
  function moveChord(from:number,to:number){
    if(from===to||!hits.some(h=>h.at===from))return;
    if(hits.some(h=>h.at===to)){error=ui('Choose an empty beat.','Wähle einen freien Schlag.');return;}
    modify(list=>{const [h]=list.splice(list.findIndex(h=>h.at===from),1);put(list,{...h,at:to});});
    select(pos,bar,to);
  }
  function resize(value:number){
    const end=at+Math.round(value*8);
    if(!Number.isFinite(end)||end<=at||end>size)return;
    const i=hits.findIndex(h=>h.at===at);
    if(end>=(hits[i+2]?.at??size+1)||(end===size&&hits[i+1]?.frets.some(n=>n>=0))){
      error=ui('Move the next chord first.','Verschiebe zuerst den nächsten Akkord.');return;
    }
    modify(list=>{
      if(end===size)list.splice(i+1,1);
      else if(list[i+1])list[i+1].at=end;
      else list.push({at:end,frets:emptyFrets()});
    });
  }
  function fret(t:number,string:number,value:string){
    if(at!==t)select(pos,bar,t);
    modify(list=>setFret(list,t,string,value));
  }
  function jump(offset:number,tick=0){
    let i=0;
    while(offset>=doc.parts[doc.order[i]].bars.length)offset-=doc.parts[doc.order[i++]].bars.length;
    select(i,offset,tick);
  }
  function tap(){
    if(!audio||!chord.trim())return;
    const tick=Math.round((player.currentTime-firstBeat)*doc.tempo*8/60/grid)*grid;
    if(tick<0||tick>=total*size){
      error=ui('Outside the arrangement. Add bars or set the first beat.','Außerhalb des Arrangements. Ergänze Takte oder setze den ersten Schlag.');return;
    }
    const name=chord;
    jump(Math.floor(tick/size),tick%size);place(name);
  }
  function keys(e:KeyboardEvent){
    if(!ready||busy||e.repeat)return;
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'&&
      (!(e.target instanceof HTMLInputElement)||e.target.hasAttribute('data-tick'))){
      e.preventDefault();history(!e.shiftKey);
    }
  }
  async function commit(){
    busy=true;error='';
    try{
      const data=await inspectSong(arrangementFile(doc),undefined,false);
      const {entry,file,sound}=await prepareSong({title:doc.title.trim(),artist:doc.artist.trim()},undefined,data.parsed,audio,link);
      const exists=findSource(await listSongs(),entry.key);
      if(!exists)await saveSong({...entry,workId:song?.workId??song?.scoreId??entry.scoreId,
        parentScoreId:song?.scoreId===entry.scoreId?song?.parentScoreId:song?.scoreId},file,sound);
      save(draftKey,null);
      await refresh();
      location.assign('practice.html?song='+entry.key);
    }catch(e){fail(e);}
    finally{busy=false;}
  }
</script>

<svelte:window onkeydown={keys}/>
<h1>{song?ui('Edit arrangement','Arrangement bearbeiten'):ui('Create song','Song erstellen')}</h1>
{#if song}
  <AddYouTube bind:this={video} {refresh}/>
  <div class="line original">
    <button onclick={()=>video.open(song!)}>{ui('Add YouTube link','YouTube-Link hinzufügen')}</button>
    <small>{ui('Uses the saved score, including all tracks and repeats.','Verwendet die gespeicherte Partitur mit allen Spuren und Wiederholungen.')}</small>
  </div>
{/if}
{#if error&&!ready}<p role="alert">{error}</p>{/if}
{#if ready}
  <div class="stack">
    {#if song}
      <small>{ui('Changes are saved as a new version. The original stays in your library.','Änderungen werden als neue Version gespeichert. Das Original bleibt in deiner Bibliothek.')}</small>
    {/if}
    {#if adapting}
      <p>{ui('This copy uses the written bars of one track, rounded to 32nd notes. Repeats, effects and tempo changes are not transferred.',
        'Diese Kopie übernimmt die notierten Takte einer Spur, gerundet auf 32stel. Wiederholungen, Effekte und Tempowechsel entfallen.')}</p>
    {/if}
    <div class="line toolbar">
      <button class="history" onclick={()=>history(true)} disabled={!undo.length} title={ui('Undo','Rückgängig')} aria-label={ui('Undo','Rückgängig')}>↶ <span>{ui('Undo','Rückgängig')}</span></button>
      <button class="history" onclick={()=>history(false)} disabled={!redo.length} title={ui('Redo','Wiederholen')} aria-label={ui('Redo','Wiederholen')}>↷ <span>{ui('Redo','Wiederholen')}</span></button>
      {#if error}<small role="alert">{error}</small>{:else}
      <small role="status">{restored?ui('Draft restored','Entwurf geladen'):status}</small>{/if}
      <button class="reset" disabled={!restored&&!undo.length} onclick={reset}>{ui('Reset draft','Entwurf zurücksetzen')}</button>
      <button class="primary" onclick={commit} disabled={!doc.title.trim()||!preview||busy||!!link&&!videoId(link)}>{song?ui('Save copy & open','Kopie speichern & öffnen'):tr('Save & open')}</button>
    </div>
    <details class="box songDetails" bind:open={details}>
      <summary>{doc.title||ui('Song details','Songdetails')} · {doc.tempo} BPM · {doc.meter}</summary>
      <div class="metadata">
        <label>{tr('Title')}<input maxlength="200" value={doc.title} oninput={e=>change(a=>a.title=e.currentTarget.value)}/></label>
        <label>{tr('Artist')}<input maxlength="200" value={doc.artist} oninput={e=>change(a=>a.artist=e.currentTarget.value)}/></label>
        <div class="meter">
          <label>BPM<input type="number" min="20" max="400" value={doc.tempo} onchange={e=>{
            change(a=>a.tempo=e.currentTarget.valueAsNumber);e.currentTarget.value=String(doc.tempo);
          }}/></label>
          <label>{ui('Meter','Taktart')}<select value={doc.meter} onchange={e=>{
            setMeter(e.currentTarget.value);e.currentTarget.value=doc.meter;
          }}>{#each meters as m}<option>{m}</option>{/each}</select></label>
          <label>Capo<input type="number" min="0" max="24" value={doc.capo} onchange={e=>{
            change(a=>a.capo=e.currentTarget.valueAsNumber);e.currentTarget.value=String(doc.capo);
          }}/></label>
        </div>
        <label class="tuning">{tr('Tuning')}<select value={tuning} onchange={e=>change(a=>a.tuning=tunings[Number(e.currentTarget.value)].notes.slice())}>
          {#if tuning===-1}<option value={-1}>{doc.tuning.map(n=>names[n%12]).join(' ')}</option>{/if}
          {#each tunings as t,i}<option value={i}>{t.name}</option>{/each}
        </select></label>
      </div>
      {#if tuning!==0}<small>{ui('Check chord shapes in alternate tunings.','Prüfe die Griffe bei abweichenden Stimmungen.')}</small>{/if}
    </details>
    <div class="columns">
      <details class="box" bind:open={structure}>
        <summary>{ui('Structure','Aufbau')} · {total} {total===1?ui('bar','Takt'):ui('bars','Takte')}</summary>
        <div class="stack order">
          {#each doc.order as id,i}
            <button draggable="true" aria-pressed={i===pos} onclick={()=>select(i)}
              ondragstart={e=>{drag=i;e.dataTransfer?.setData('text/plain',String(i))}}
              ondragend={()=>drag=-1} ondragover={e=>e.preventDefault()} ondrop={e=>{e.preventDefault();if(drag>=0)reorder(drag,i)}}>
              <span>⠿ {title(i)} {linked(i)?'↗':''}</span><b>{doc.parts[id].bars.length}</b>
            </button>
          {/each}
        </div>
        <label>{ui('Section name','Abschnittsname')}<input maxlength="80" value={part.name} oninput={e=>change(a=>a.parts[a.order[pos]].name=e.currentTarget.value)}/></label>
        <div class="line">
          <button aria-label={ui('Move up','Nach oben')} disabled={!pos} onclick={()=>reorder(pos,pos-1)}>↑</button>
          <button aria-label={ui('Move down','Nach unten')} disabled={pos===doc.order.length-1} onclick={()=>reorder(pos,pos+1)}>↓</button>
          <button disabled={doc.order.length===1} onclick={()=>change(a=>removePart(a,pos))}>{tr('Remove')}</button>
        </div>
        <button onclick={()=>addSection('new')}>+ {ui('Add section','Abschnitt anlegen')}</button>
        <button onclick={()=>addSection('link')}>↗ {ui('Linked repeat','Verknüpft wiederholen')}</button>
        <button onclick={()=>addSection('copy')}>{ui('Independent copy','Unabhängige Kopie')}</button>
        {#if linked(pos)}<small>{ui('All linked repeats update together.','Alle verknüpften Wiederholungen ändern sich gemeinsam.')}</small>{/if}
      </details>

      <section class="stack">
        <div class="box composer">
          <div class="barHead">
            <h3>{part.name}</h3>
            <select class="barPicker" aria-label={ui('Go to bar','Zum Takt')} value={bar}
              onchange={e=>select(pos,Number(e.currentTarget.value))}>
              {#each part.bars as beats,i}
                <option value={i} title={beats.map(summary).join(' · ')}>{tr('Bar ')}{number-bar+i} / {total}</option>
              {/each}
            </select>
            <div class="barActions">
              <button onclick={()=>addBar()}>+ {ui('Add bar','Takt einfügen')}</button>
              <button onclick={()=>addBar(true)}>{ui('Copy bar','Takt kopieren')}</button>
              <button disabled={part.bars.length===1} onclick={()=>change(a=>a.parts[a.order[pos]].bars.splice(bar,1))}>{ui('Delete bar','Takt löschen')}</button>
            </div>
          </div>
          <div class="row mode">
            <div class="switch">
              <button aria-pressed={!tab} onclick={()=>tab=false}>{tr('Chords')}</button>
              <button aria-pressed={tab} onclick={()=>{select(pos,bar,at);tab=true}}>Tabs</button>
            </div>
            <label>{ui('Step','Schritt')}<select value={grid} onchange={e=>{
              grid=Number(e.currentTarget.value);
              if(!hit)select(pos,bar,at-at%grid);
            }}>{#each [8,4,2,1] as n}<option value={n}>1/{32/n}</option>{/each}</select></label>
          </div>
          <p class="hint">{#if tab}
            {ui('Click a string and type a fret (0–24). Enter moves to the next note. ↑ ↓ changes strings.',
              'Klicke auf eine Saite und tippe den Bund ein (0–24). Enter geht zur nächsten Note, ↑ ↓ wechseln die Saite.')}
          {:else if appendOnEntry}
            {ui('The next chord starts a new bar. Click the last beat to replace it instead.',
              'Der nächste Akkord beginnt einen neuen Takt. Klicke zum Ersetzen auf den letzten Schlag.')}
          {:else}
            {advance?ui('Choose a chord to fill the highlighted beat and advance. Select any beat to edit it.',
              'Wähle einen Akkord für den markierten Schlag. Die Auswahl springt weiter. Zum Ändern einen Schlag anklicken.'):
              ui('Select a beat, then choose a chord. Use Next to move forward.',
              'Wähle einen Schlag und dann einen Akkord. Mit „Weiter“ wechselst du zum nächsten Schlag.')}
          {/if}</p>
          <div class="navigation">
            <button disabled={!previous} onclick={()=>editor.step(-1)}>← {ui('Previous','Zurück')}</button>
            <strong aria-live="polite">{tr('Bar ')}{number} · {ui('Beat ','Schlag ')}{beat(at)}</strong>
            <button class="primary next" onclick={()=>editor.step(1)}>
              {#if !next}+ {ui('New bar','Neuer Takt')}
              {:else if next.at===0}{ui('Next bar','Nächster Takt')} →
              {:else}{tab?ui('Next note','Nächste Note'):ui('Next','Weiter')} →{/if}
            </button>
          </div>
          <StepGrid bind:this={editor} {tab} {hits} {at} {size} {grid} tuning={doc.tuning} {beat} {summary}
            choose={t=>select(pos,bar,t)} {navigate} move={moveChord} {fret}/>
          {#if !tab}
            <div class="grips">
              {#each grips as name}<button aria-pressed={hit?.chord===name} onclick={()=>place(name,advance)}>{name}</button>{/each}
            </div>
            <div class="row chordEntry">
              <div class="custom">
                <input aria-label={tr('Chord')} maxlength="32" placeholder="F#m7" bind:value={chord} onkeydown={chordKey}/>
                <button disabled={!chord.trim()} onclick={()=>place(chord,advance)}>{ui('Set chord','Akkord setzen')}</button>
              </div>
              <label class="auto"><input type="checkbox" bind:checked={advance} onchange={()=>select(pos,bar,at)}/>{ui('Auto-advance','Automatisch weiter')}</label>
            </div>
          {/if}
          <div class="row tools">
            <button onclick={rest}>{ui('Rest','Pause')}</button>
            <button disabled={!hit} onclick={()=>modify(list=>list.splice(list.findIndex(h=>h.at===at),1))}>{ui('Clear beat','Schlag löschen')}</button>
            <label>{ui('Duration','Dauer')}<input type="number" disabled={!hit} min=".125" step="any" max={(size-at)/8} value={hit?length/8:undefined} placeholder="–"
              onchange={e=>{resize(e.currentTarget.valueAsNumber);e.currentTarget.value=String(length/8)}}/>
              {ui('beats','Schläge')}</label>
          </div>
          <details class="moreTools">
            <summary>{ui('Move notes, transpose & simplify','Noten verschieben, transponieren und vereinfachen')}</summary>
            <div class="row">
              <button disabled={!hit||!at} onclick={()=>moveChord(at,Math.max(0,at-grid))}>← {ui('Move earlier','Früher setzen')}</button>
              <button disabled={!hit||at+grid>=size} onclick={()=>moveChord(at,at+grid)}>{ui('Move later','Später setzen')} →</button>
              {#if hit?.chord}<small>{hit.frets.map(n=>n===-1?'×':n).join(' · ')}</small>{/if}
            </div>
            <div class="row">
              <span>{ui('Transpose','Transponieren')}</span>
              {#each [-1,1] as step}<button disabled={!valid} onclick={()=>change(a=>Object.assign(a,transpose(a,step)))}>{step===1?'+1':'−1'}</button>{/each}
              <button disabled={!valid} onclick={()=>change(simplify)}>{ui('Simplify chords','Akkorde vereinfachen')}</button>
            </div>
            <small>{ui('Notes last until the next note or rest. Duration is measured in quarter notes. Drag a beat to move all its strings.',
              'Töne klingen bis zum nächsten Anschlag oder zur Pause. Die Dauer zählt Viertelnoten. Ziehe einen Schlag, um alle Saiten gemeinsam zu verschieben.')}</small>
          </details>
        </div>
        {#if preview}
          <div class="box"><Preview score={preview} current={number-1} {jump}/></div>
        {:else}
          <p>{ui('Add a chord or a note to preview the score.','Füge für die Notenvorschau einen Akkord oder Ton hinzu.')}</p>
        {/if}
        <div class="box">
          <h2>{ui('Recording & timing','Aufnahme und Timing')}</h2>
          {#if audio}
            <div class="line"><small>{audio.name}</small><button onclick={()=>attach()}>{tr('Remove')}</button></div>
            <audio bind:this={player} src={url} controls preload="metadata"></audio>
            <div class="line">
              <button onclick={()=>firstBeat=player.currentTime}>{ui('Set first beat','Ersten Schlag setzen')} · {firstBeat.toFixed(2)} s</button>
              <button disabled={!chord.trim()} onclick={tap}>{ui('Place chord now','Akkord jetzt setzen')} ↵</button>
            </div>
            <small>{ui('Enter places the typed chord at the nearest grid point using the first beat and BPM. Fine-tune sync in the player.','Enter setzt den eingegebenen Akkord anhand von erstem Schlag und BPM ins Raster. Feinabgleich im Player.')}</small>
          {:else}
            <div class="sources">
              <label class="file">+ {tr('Recording')}<input type="file" accept="audio/*,.ogg,.flac" onchange={e=>attach(e.currentTarget.files?.[0])}/></label>
              <label>YouTube<input type="url" bind:value={link} placeholder="https://youtu.be/…"/></label>
            </div>
          {/if}
        </div>
      </section>
    </div>
  </div>
{/if}
<style>
  .original{margin-bottom:14px}
  .toolbar{position:sticky;top:var(--shell-height);z-index:2;background:var(--bg);padding:7px 0}
  .toolbar .primary{margin-left:auto}
  .toolbar small{flex:1}
  .toolbar small[role=alert]{color:var(--bad)}
  .toolbar .reset{border-color:transparent;background:transparent}
  .songDetails,.columns{min-width:0}
  .metadata,.meter{display:grid;align-items:end;gap:12px}
  .metadata{grid-template-columns:1fr 1fr minmax(254px,.95fr) minmax(125px,.6fr)}
  .meter{grid-template-columns:1fr 1fr 1fr;gap:8px}
  .metadata :is(input,select),.sources input[type=url]{width:100%;height:40px}
  details.box{display:block}
  summary{cursor:pointer;color:var(--accent);font-weight:650;overflow-wrap:anywhere}
  details[open]>*:not(summary){margin-top:12px}
  details>button{display:block;width:100%}
  .order{max-height:240px;overflow:auto}
  .order button{display:flex;justify-content:space-between;align-items:center;text-align:left;overflow-wrap:anywhere;gap:6px;cursor:grab}
  .row,.barHead,.barActions,.navigation,.switch,.custom,.row label{display:flex;align-items:center;gap:8px}
  .row,.barHead,.barActions{flex-wrap:wrap}
  .barHead h3{min-width:0}
  .barActions{margin-left:auto;gap:5px}
  .barActions button{font-size:13px;padding:6px 9px}
  .barHead .barPicker{font-weight:600;background:var(--panel);max-width:100%}
  .mode{justify-content:space-between;border-top:1px solid var(--line);padding-top:12px}
  .switch{gap:0}
  .switch button{min-width:74px;border-radius:5px 0 0 5px}
  .switch button+button{border-radius:0 5px 5px 0;margin-left:-1px}
  .switch button[aria-pressed=true]{position:relative;background:var(--text);color:var(--bg);border-color:var(--text)}
  .hint{min-height:2.9em;color:var(--muted);font-size:14px;line-height:1.45}
  .navigation{justify-content:space-between;gap:5px;font-size:14px}
  .navigation strong{text-align:center;font-variant-numeric:tabular-nums}
  .navigation .next{min-width:122px}
  .grips{display:grid;gap:6px;grid-template-columns:repeat(13,minmax(0,1fr))}
  .grips button{padding-inline:1px;min-width:0;font:600 16px var(--serif)}
  .custom input{width:109px}
  .chordEntry{justify-content:space-between}
  .row .auto{font-weight:500;cursor:pointer;color:var(--text)}
  .auto input{margin:0;width:17px;height:17px}
  .tools{border-top:1px solid var(--line);padding-top:12px}
  .tools label{margin-left:auto}
  .tools input[type=number]{width:80px}
  .moreTools{font-size:13px}
  .moreTools small{display:block}
  .sources{display:grid;grid-template-columns:auto minmax(100px,1fr);align-items:end;gap:12px}
  .sources .file{display:grid;align-items:center;min-height:40px}
  audio{width:100%;min-width:0}
  .composer{container-type:inline-size}
  @container (max-width:620px){
    .grips{grid-template-columns:repeat(7,minmax(0,1fr))}
    .barActions{margin-left:0;flex-basis:100%}
  }
  @container (max-width:430px){
    .tools label{margin-left:0}
    .barActions button{font-size:12px;padding-inline:5px}
    .barActions{gap:4px}
    .navigation{display:grid;grid-template-columns:1fr 1.3fr}
    .navigation strong{grid-area:1/1/2/3;text-align:left}
    .navigation .next{min-width:0}
    .grips{grid-template-columns:repeat(5,minmax(0,1fr))}
    .custom{flex:1}
    .custom input{flex:1}
    .switch button{min-width:56px}
  }
  @media(max-width:920px){
    .metadata{grid-template-columns:1fr 1fr}
    .metadata .meter{grid-template-columns:repeat(3,minmax(64px,1fr))}
  }
  @media(max-width:750px){
    .line.toolbar{display:grid;grid-template-columns:auto auto minmax(0,1fr) auto;gap:4px}
    .toolbar small{grid-area:2/1/3/4;font-size:12px}
    .toolbar .primary{grid-area:1/3/2/5}
    .toolbar button{font-size:12px;min-height:36px;padding:5px 7px}
    .toolbar .reset{grid-area:2/4;min-height:22px;padding-block:0}
  }
  @media(max-width:560px){
    .toolbar .history{font-size:20px;line-height:1;width:42px}
    .toolbar .history span{display:none}
    .metadata .meter,.metadata .tuning{grid-column:1/-1}
    .metadata{gap:8px}
    .sources{grid-template-columns:1fr}
  }
</style>
