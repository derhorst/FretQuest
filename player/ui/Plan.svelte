<script lang="ts">
 import {onMount} from 'svelte';
 import {ui,read,save} from '../src/profile.ts';
 import {listSongs,type Song} from '../src/song-store.ts';
 import {songStats} from '../src/song-stats.ts';
 import {encore,parts,starters,starterKey,starterLink,partNames} from '../src/starter-songs.ts';
 import {lessonLocation,ordered} from '../src/lesson-map.ts';

 import {dueLesson,planSeconds,runSession,readSession,type Review} from '../src/training.ts';
 import type {Lesson,Progress} from '../src/course.ts';
 import {chordPairs,type Change} from '../src/chord-round.ts';
 let {next,changes,progress}:{next:Lesson;changes:Change[];progress:Progress}=$props();
 let minutes=$state(read('minutes',15)),songs=$state.raw<Song[]>([]),error=$state(false);
 let prior=$state(readSession());
 let due=$state.raw<Lesson>();
 function refresh(){
   prior=readSession();
   const id=dueLesson(read<Record<string,Review>>('reviews',{}));
   due=ordered.find(l=>l.id===id);
 }
 const lesson=(id:string)=>ordered.find(l=>l.id===id)!;
 const link=(l:Lesson)=>[l.title,'learn.html?lesson='+l.id];
 let ear=$derived(ordered.find(l=>l.id.startsWith('ear')&&!progress[l.id])??lesson('ear1'));
 onMount(()=>{refresh();void listSongs().then(items=>songs=items).catch(()=>{});});
 const playAlong=$derived.by(()=>{
   const uploaded=songs.map(song=>({title:song.title,href:'practice.html?song='+encodeURIComponent(song.key),...songStats(song.key)}));
   const builtIn=starters.flatMap(song=>parts.map(part=>({
     title:song.title+' · '+ui(...partNames[part]),href:starterLink(song,part),...songStats(starterKey(song,part))
   }))).filter(s=>s.favorite||s.last);
   const best=[...uploaded,...builtIn].sort((a,b)=>Number(b.favorite)-Number(a.favorite)||b.last-a.last)[0];
   if(best)return [best.title,best.href];
   const {song,part}=encore(lessonLocation(next)?.level??1);
   return [song.title,starterLink(song,part)];
 });
 const durations=$derived(planSeconds(minutes));
 const pairs=$derived(chordPairs(changes,durations[1]/60));
 const chordLink=$derived('chords.html?'+new URLSearchParams({rounds:pairs.map(p=>p.join(',')).join('|')}));
 let blocks=$derived([
   [due?ui('Review','Wiederholung'):ui('Warm up','Aufwärmen'),...link(due??lesson('basics1'))],
   [ui('Chord changes','Akkordwechsel'),pairs.map(p=>p.join('\u00a0↔\u00a0')).join(' · '),chordLink],
   [ui('Course','Kurs'),...link(next)],
   [ui('Ear training','Gehörbildung'),ear.title,'ear.html?lesson='+ear.id],
   [ui('Play along','Mitspielen'),...playAlong]
 ].map(([name,label,href],i)=>({name,label,href,seconds:durations[i]})));
 function launch(resume=false){
   save('minutes',minutes);
   try{runSession(resume&&prior?{...prior,paused:false}:{blocks,pos:0,left:blocks[0].seconds,paused:false,finished:0});}catch{error=true;}
 }
</script>
<svelte:window onpageshow={refresh}/>
<section class="plan">
 <div class="row"><strong>{ui('Today’s practice','Dein Training heute')}</strong>
 <div>{#each [5,10,15,30] as m}<button aria-pressed={minutes===m} onclick={()=>minutes=m}>{m}</button>{/each} min</div></div>
 <ol>{#each blocks as b,i}
   <li class={{chords:i===1}}>
     <small>{b.name} · {i===1?pairs.length+' × 1 min':Math.floor(b.seconds/60)+':'+String(b.seconds%60).padStart(2,'0')}</small>
     <a href={b.href}>{b.label}</a>
   </li>
 {/each}</ol>
 <div class="row"><button class="start" onclick={()=>launch()}>▶ {ui('Start session','Training starten')}</button>
 {#if prior}<button onclick={()=>launch(true)}>{ui('Resume','Fortsetzen')} · {prior.pos+1}/5</button>{/if}
 <a href="progress.html">{ui('Progress & badges','Fortschritt & Abzeichen')} →</a></div>
 {#if error}<p>{ui('Enable session storage for timed practice.','Aktiviere den Sitzungsspeicher für das Training.')}</p>{/if}
</section>
<style>
 .plan{margin-top:20px;padding:18px;border:1px solid var(--line);border-radius:18px;background:var(--panel)}
 .row{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}
 button{background:var(--bg);border:1px solid var(--line);border-radius:10px;color:var(--text);min-height:38px;min-width:40px;margin:2px;cursor:pointer;font:inherit}
 button[aria-pressed=true]{border-color:var(--accent);color:var(--accent)}
 .start{padding:9px 18px;font-weight:bold;background:var(--good);color:#08241f}
 a{color:var(--good);text-decoration:none;font-weight:600}
 ol{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:10px;list-style:none;padding:0}
 li{border-inline-start:2px solid var(--accent);padding-left:10px;min-width:0}
 small,li a{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
 li a{color:var(--text);font-size:14px}
 .chords :is(small,a){white-space:normal;text-overflow:clip}
 .chords a{line-height:1.55;text-wrap:balance}
 small{color:var(--muted)}
 @media(max-width:840px){ol{grid-template-columns:1fr}li{display:flex;gap:8px;justify-content:space-between}small{flex-shrink:0}.chords a{text-align:right}}
</style>
