<script lang="ts">
  import {ui} from '../progress/profile.ts';
  import {chordChanges} from './starter-parts.ts';
  import {songStats,updateSong} from './song-stats.ts';
  import {parts,partNames,starterLink,starterKey,starters} from './starter-songs.ts';

  const categories=[ui('All','Alle'),ui('Classics','Klassiker'),ui('Originals','Eigenkompositionen'),ui('Favorites','Favoriten')];
  const levels=[ui('Easy','Leicht'),ui('Medium','Mittel'),ui('Challenging','Anspruchsvoll')];
  let filter=$state(0);
  function collection(){
    return starters.map((song,index)=>{
      const versions=parts.map(part=>({part,key:starterKey(song,part),...songStats(starterKey(song,part))}));
      const chords=[...new Set(chordChanges(song.id).flat())].join(' · ');
      return {song,index,versions,chords,favorite:versions.some(v=>v.favorite)};
    });
  }
  let rows=$state.raw(collection());
  let visible=$derived(rows.filter(r=>[true,!!r.song.edition,!r.song.edition,r.favorite][filter]));
  function favorite(row:typeof rows[number]){
    for(const version of row.versions)updateSong(version.key,{favorite:!row.favorite});
    rows=collection();
  }
</script>

<svelte:window onpageshow={()=>rows=collection()}/>
<p class="intro">{ui('Choose your part and play with guitar, bass and drums. No files needed.',
  'Wähle deine Stimme und spiele mit Gitarre, Bass und Schlagzeug. Du brauchst keine Dateien.')}</p>
<div class="filters">
  {#each categories as category,i}
    <button aria-pressed={filter===i} onclick={()=>filter=i}>{category}</button>
  {/each}
</div>
<div class="collection">
  {#each visible as row (row.song.id)}
    {let song=$derived(row.song)}
    <article style:--hue={song.hue}>
      <div class="top">
        <div class="cover" aria-hidden="true">
          <span>№ {String(row.index+1).padStart(2,'0')}</span>
        </div>
        <div class="name">
          <small>{ui(...song.style)} · {levels[song.difficulty-1]}</small>
          <h2 translate="no">{song.title}</h2>
          <span>{song.artist==='Traditional'?ui('Traditional','Traditionell'):song.artist} · {song.tempo} BPM · {song.meter.join('/')}</span>
        </div>
        <button class="star" aria-label={ui('Favorite','Favorit')+' · '+song.title} aria-pressed={row.favorite} onclick={()=>favorite(row)}>{row.favorite?'★':'☆'}</button>
      </div>
      <p>{ui(...song.tip)}</p>
      <div class="chords">{ui('Chords','Akkorde')}<span>{row.chords}</span></div>
      <div class="versions">
        {#each row.versions as v}
          {let label=$derived(song.title+' · '+ui(...partNames[v.part]))}
          <div class="version">
            <a href={starterLink(song,v.part)} aria-label={label} title={ui('Song overview','Songübersicht')}>
              <strong>{v.part==='chords'?ui('Easy chords','Akkorde'):ui(...partNames[v.part])}</strong>
              <span>{v.part==='advanced'?ui(...song.advanced):v.part==='chords'?ui('Strum along','Einfach'):ui('Single notes','Einzeltöne')}</span>
              {#if v.last}<b>{v.progress}% {v.best?'· ★ '+v.best:''}</b>{/if}
            </a>
            <a class="play" href={starterLink(song,v.part)+'&play=1'} aria-label={ui('Play','Spielen')+' · '+label}>▶ {ui('Play','Spielen')}</a>
          </div>
        {/each}
      </div>
      {#if song.edition}
        <a class="source" href={song.edition.url} target="_blank" rel="noopener noreferrer">{ui('Score','Noten')} · {song.edition.name} ↗</a>
      {:else}
        <span class="source">{ui('Original Fretted study','Fretted-Eigenkomposition')}</span>
      {/if}
    </article>
  {:else}
    <p>{ui('Select the star on a song to save it here.','Markiere einen Song mit dem Stern, um ihn hier zu speichern.')}</p>
  {/each}
</div>

<style>
  .intro,p,.name span,.versions span,.source{color:var(--muted)}
  .filters{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:16px}
  .filters button{border-radius:4px;padding:6px 13px;font-size:13px}
  .filters button[aria-pressed=true]{color:var(--accent);border-color:var(--accent)}
  .collection{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,380px),1fr));gap:16px}
  article{display:flex;flex-direction:column;min-width:0;background:var(--panel);border:1px solid var(--line);border-radius:8px;padding:18px}
  .top{display:flex;align-items:center;gap:14px}
  .cover{position:relative;overflow:hidden;background:linear-gradient(142deg,hsl(var(--hue) 33% 48%),hsl(var(--hue) 24% 26%));width:78px;aspect-ratio:1;flex-shrink:0;border-radius:5px}
  .cover:after{content:'';position:absolute;inset:23% -24% -23% 24%;border-radius:50%;background:radial-gradient(circle,#101020 3%,hsl(var(--hue) 32% 61%) 4% 29%,transparent 30%),repeating-radial-gradient(circle,var(--black) 0 2px,#39352e 2.5px 3px)}
  .cover span{position:absolute;top:7px;left:8px;font:bold 10px monospace;letter-spacing:.07em;color:#fff;text-shadow:0 1px 3px #0008}
  .name{flex:1}
  .chords{font-size:12px;color:var(--muted);margin:0 0 10px}
  .chords span{color:var(--text);font-weight:600;margin-left:10px}
  h2{text-transform:none;color:var(--text);font:var(--section-title);font-size:clamp(20px,2.4vw,24px);margin:3px 0;letter-spacing:-.03em}
  .name span{font-size:12px}
  small{color:var(--accent);font-weight:650;font-size:12px}
  button.star{align-self:flex-start;border:0;font-size:25px;padding:0;min-width:36px;color:var(--muted)}
  button.star[aria-pressed=true],button.star:hover{color:var(--gold)}
  p{font-size:14px;margin:14px 0;flex:1}
  .versions{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}
  .versions a{display:flex;flex-direction:column;justify-content:center;text-align:center;align-items:center;padding:9px 3px;min-height:64px;color:var(--text);background:var(--bg);border-radius:5px;text-decoration:none;border:1px solid var(--line);font-size:13px}
  .version{display:flex;flex-direction:column}
  .version a:first-child{flex:1;border-radius:5px 5px 0 0}
  .version:first-child strong,.versions b,.versions a:hover,.source:hover{color:var(--accent)}
  .version .play{min-height:36px;border-radius:0 0 5px 5px;font-weight:650;background:var(--brass);color:var(--black);border-color:transparent}
  .version .play:hover{background:#f0d7a8;color:var(--black)}
  .versions a:hover{border-color:var(--accent)}
  .versions span,.versions b{font-size:12px;line-height:1.2;margin-top:3px}
  .source{font-size:11px;text-decoration:none;margin-top:12px;align-self:start}
  @media(max-width:500px){
    article{padding:13px}
    .cover{width:62px}
    .top{gap:9px}
    .versions a{font-size:12px;overflow-wrap:anywhere;hyphens:auto}
    .versions span{font-size:11px}
    .filters button{font-size:12px;padding:4px 8px}
  }
</style>
