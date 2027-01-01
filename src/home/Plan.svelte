<script lang="ts">
 import {onMount} from 'svelte';
 import {checklistKey,checkedBlock,readChecklist,updateChecklist,selectBlock} from '../progress/setlist.ts';
 import {ui,read,save,profile,dayKey} from '../progress/profile.ts';
 import {language} from '../i18n/i18n.ts';
 import {listSongs,type Song} from '../library/song-store.ts';
 import {songStats} from '../library/song-stats.ts';
 import {songReview} from '../progress/song-review.ts';
 import {encore,parts,starters,starterKey,starterLink,partNames} from '../library/starter-songs.ts';
 import {lessonLocation,ordered} from '../course/lesson-map.ts';

 import {dueLesson,planLengths,planSteps,runSession,readSession,type Review} from '../progress/training.ts';
 import {setlistLessons} from './setlist-lessons.ts';
 import type {Lesson,Progress} from '../course/course.ts';
 import {chordPairs,type Change} from '../drills/chord-round.ts';
 let {next,changes,progress,revision}:{next:Lesson;changes:Change[];progress:Progress;revision:number}=$props();
 const stats=$derived.by(()=>{void revision;return profile()});
 function weekday(offset:number){
   const date=new Date();
   date.setDate(date.getDate()+offset-6);
   return date.toLocaleDateString(language,{weekday:'short'}).replace('.','');
 }
 const savedMinutes=read('minutes',15);
 let minutes=$state(planLengths.includes(savedMinutes)?savedMinutes:15),songs=$state.raw<Song[]>([]),error=$state(false);
 let prior=$state(readSession());
 let today=dayKey(), done=$state.raw(readChecklist(today)),unsaved=$state(false);
 const steps=$derived(planSteps(minutes));
 const completed=$derived(steps.map(b=>checkedBlock(done,b.slot,b.seconds)));
 const count=$derived(completed.filter(Boolean).length);
 const all=$derived(count===steps.length);
 function refreshChecklist(){
   today=dayKey();
   done=readChecklist(today);
   unsaved=false;
 }
 function check(checked:boolean,pos?:number){
   if(today!==dayKey())refreshChecklist();
   const result=updateChecklist(unsaved?done:readChecklist(today),blocks,checked,pos);
   done=result.done;
   unsaved=!result.saved;
 }
 let due=$state.raw<Lesson>();
 function refresh(){
   prior=readSession();
   refreshChecklist();
   selectBlock();
   const id=dueLesson(read<Record<string,Review>>('reviews',{}));
   due=ordered.find(l=>l.id===id);
 }
 const link=(l:Lesson)=>[l.title,'learn.html?lesson='+l.id];
 const lessons=$derived(setlistLessons(next,progress,due));
 async function reload(){
   refresh();
   try{songs=await listSongs();}catch{songs=[];}
 }
 onMount(()=>{
   void reload();
   if(location.hash==='#setlist')document.getElementById('setlist')?.scrollIntoView();
   const timer=setInterval(()=>{if(today!==dayKey())refresh();},15000);
   return ()=>clearInterval(timer);
 });
 function starter(song:typeof starters[number],part:typeof parts[number]){
   return {title:song.title,detail:ui(...partNames[part])+' · '+song.tempo+' BPM',
     href:starterLink(song,part),...songStats(starterKey(song,part))};
 }
 const choices=$derived.by(()=>{
   const uploaded=songs.map(song=>({title:song.title,detail:song.artist||song.trackName,
     href:'practice.html?song='+encodeURIComponent(song.key),...songStats(song.key)}));
   const builtIn=starters.flatMap(song=>parts.map(part=>starter(song,part))).filter(s=>s.favorite||s.last);
   return [...uploaded,...builtIn].sort((a,b)=>b.last-a.last);
 });
 const pick=$derived(encore(lessonLocation(next)?.level??1));
 const selected=$derived(choices.find(s=>s.favorite)??choices[0]??starter(pick.song,pick.part));
 const recent=$derived(choices[0]??selected);
 const weak=$derived(songReview(choices));
 const pairs=$derived(chordPairs(changes,steps.find(s=>s.slot==='chords')!.seconds/60,weak?.pair));
 const chordLink=$derived('chords.html?'+new URLSearchParams({rounds:pairs.map(p=>p.join(',')).join('|')}));
 const suggestions=$derived({
   warmup:[lessons.review?ui('Review','Wiederholung'):ui('Warm up','Aufwärmen'),...link(lessons.warmup)],
   chords:[ui('Chord changes','Akkordwechsel'),pairs.map(p=>p.join('\u00a0↔\u00a0')).join(' · '),chordLink],
   course:[ui('Course','Kurs'),...link(next)],
   technique:[ui('Technique','Technik'),...link(lessons.technique)],
   rhythm:[ui('Rhythm','Rhythmus'),...link(lessons.rhythm)],
   ear:[ui('Ear training','Gehörbildung'),lessons.ear.title,'ear.html?lesson='+lessons.ear.id],
   song:weak?[ui('Song practice','Song üben'),weak.title+(weak.bars.includes('–')?ui(' · Bars ',' · Takte '):ui(' · Bar ',' · Takt '))+weak.bars,weak.href]:
     [ui('Play along','Mitspielen'),selected.title,selected.href]
 });
 const blocks=$derived(steps.map(({slot,seconds},i)=>{
   const [name,label,href]=suggestions[slot];
   const prior=completed[i];
   if(prior && (slot!=='chords'||prior.seconds===seconds))return {...prior,slot,seconds};
   return {name,label,href,seconds,slot};
 }));
 function launch(resume=false){
   selectBlock();
   save('minutes',minutes);
   try{runSession(resume&&prior?{...prior,paused:false}:{blocks,pos:0,left:blocks[0].seconds,paused:false,finished:0});}catch{error=true;}
 }
</script>
<svelte:window onstorage={e=>{if(!e.key||e.key===checklistKey)refreshChecklist()}} onpageshow={e=>{if(e.persisted)void reload()}}/>
<div class="desk">
 <section class="plan" id="setlist">
   <div class="row"><h2>{ui('Today’s setlist','Heutige Setlist')}</h2>
   <div class="times" role="group" aria-label={ui('Duration in minutes','Dauer in Minuten')}>{#each planLengths as m}<button aria-pressed={minutes===m} onclick={()=>{minutes=m;save('minutes',m)}}>{m}</button>{/each} min</div></div>
   <ol>{#each blocks as entry,i (entry.slot)}
     <li class={{done:!!completed[i]}}>
       <label class="tick">
         <input type="checkbox" checked={!!completed[i]} aria-label={entry.name+' · '+entry.label}
           onchange={e=>check(e.currentTarget.checked,i)}/>
       </label>
       <a href={entry.href} onclick={e=>{if(!e.ctrlKey&&!e.metaKey&&!e.shiftKey)selectBlock(entry,i,blocks)}}>
       <em>{String(i+1).padStart(2,'0')}</em>
       <strong>{entry.name}</strong><span>{entry.label}</span>
       <small>{entry.slot==='chords'&&entry.seconds>60?entry.seconds/60+' × 1:00':Math.floor(entry.seconds/60)+':'+String(entry.seconds%60).padStart(2,'0')}</small>
     </a></li>
   {/each}</ol>
   <div class="checkTools">
     <label><input type="checkbox" checked={all} indeterminate={count>0&&!all}
       onchange={e=>check(e.currentTarget.checked)}/>
       {all?ui('Uncheck all','Alle abwählen'):ui('Check all','Alle abhaken')}
     </label>
     <span role="status">{count} / {blocks.length} {ui('done','erledigt')}</span>
   </div>
   {#if unsaved}<small role="alert">{ui('Checklist could not be saved.','Häkchen konnten nicht gespeichert werden.')}</small>{/if}
   <div class="row"><button class="start" onclick={()=>launch()}>{ui('Start setlist','Setlist starten')} ↗</button>
     {#if prior}<button onclick={()=>launch(true)}>{ui('Resume','Fortsetzen')} · {prior.pos+1}/{prior.blocks.length}</button>{/if}
   </div>
   {#if error}<p>{ui('Enable session storage for timed practice.','Aktiviere den Sitzungsspeicher für das Training.')}</p>{/if}
 </section>
 <aside>
   <a class="history" href="progress.html">
     <div class="label">{ui('Last 7 days','Letzte 7 Tage')}<strong>{Math.round(stats.week.reduce((sum,d)=>sum+d.ms,0)/6000)/10} min</strong></div>
     <div class="week">{#each stats.week as d,i}
       <b class={{on:d.hits>0||d.ms>0}} title={Math.round(d.ms/1000)+' s · '+d.hits+' '+ui('hits','Treffer')}>{weekday(i)}</b>
     {/each}</div>
   </a>
   <a class="cab" href={recent.href}>
     <div class="cabtop">
       <div class="label"><i></i>{recent.last?ui('Last played','Zuletzt gespielt'):ui('Song suggestion','Songvorschlag')}</div>
       <div class="recent"><div><strong>{recent.title}</strong><small>{recent.detail}</small></div><b aria-hidden="true"></b></div>
     </div>
     <div class="grille" aria-hidden="true"></div>
   </a>
 </aside>
</div>
<style>
 .plan{scroll-margin-top:18px}
 .desk{display:grid;grid-template-columns:59% 34%;justify-content:space-between;padding:clamp(25px,4vw,47px) 0}
 .row,.label,.recent,.week{display:flex;align-items:center;justify-content:space-between;gap:8px}
 .row{flex-wrap:wrap}
 .row:first-child{padding-bottom:12px;border-bottom:1px solid var(--line)}
 h2{color:var(--text);font:500 clamp(25px,3.55vw,39px)/1.1 var(--serif);letter-spacing:-.04em;padding-top:6px;margin:0}
 button,a{font:inherit;color:inherit;text-decoration:none}
 button{background:none;border:none;padding:0;cursor:pointer}
 .times{display:flex;align-items:center;gap:3px;font-size:13px;font-weight:550;color:var(--muted)}
 .times button{min-width:32px;min-height:35px;border-radius:3px}
 .times button:hover{background:var(--line)}
 .times button[aria-pressed=true]{color:var(--bg);background:var(--text)}
 ol{margin:0;padding:0;list-style:none}
 li,.checkTools,.checkTools label,.tick{display:flex;align-items:center}
 li{border-bottom:1px solid var(--line)}
 .tick,.checkTools label{min-height:44px;cursor:pointer;gap:12px}
 .tick{width:34px;flex-shrink:0;align-self:stretch}
 .checkTools{justify-content:space-between;color:var(--muted);font-size:14px}
 .checkTools label:hover{color:var(--accent)}
 input{margin:0;width:18px;height:18px;cursor:pointer}
 li.done strong{color:var(--muted);text-decoration:line-through}
 li a{flex:1;min-width:0;display:grid;grid-template-columns:23px minmax(0,1.05fr) minmax(0,1.48fr) 70px;gap:10px;align-items:center;min-height:clamp(47px,5.25vw,57px);padding:6px 0;font-size:clamp(13px,1.54vw,16px);box-sizing:border-box;overflow-wrap:anywhere}
 li:hover{color:var(--accent);background:var(--tint)}
 li em{font:400 12px var(--mono);color:var(--accent)}
 li strong{font-weight:650;letter-spacing:-.02em}
 li span{font-size:.92em;color:var(--muted)}
 li small{font:400 12px var(--mono);white-space:nowrap;text-align:right}
 .row:last-of-type{margin-top:5px;color:var(--accent);font-weight:650}
 .row:last-of-type button:hover{text-decoration:underline}
 aside{display:flex;flex-direction:column;gap:clamp(23px,3vw,34px);min-width:0}
 .history{padding-top:7px}
 .label{font-size:12px;font-weight:650;letter-spacing:.13em;text-transform:uppercase;color:var(--muted)}
 .label strong{font-size:16px;font-weight:600;color:var(--text);letter-spacing:0;text-transform:none}
 .week{gap:6px;margin-top:19px}
 .week b{display:grid;text-align:center;flex:1;gap:7px;font:450 12px var(--sans);color:var(--muted)}
 .week b:before{content:'';height:5px;background:var(--line);border-radius:1px}
 .week b.on:before{background:var(--accent)}
 .week b.on{font-weight:700;color:var(--text)}
 .cab{border-radius:7px;overflow:hidden;flex:1;display:flex;flex-direction:column;background:#191816;color:var(--cream);box-shadow:0 3px 8px #170e021a}
 .cabtop{padding:clamp(17px,2.3vw,26px) 7.5%;background:radial-gradient(#fff1 .4px,transparent 1px) 0 0/3px 3px,linear-gradient(135deg,#242220,#141412)}
 .cab .label{color:#ddd5c7;font-size:11px;gap:9px;margin-bottom:12px;justify-content:flex-start}
 .label i{width:7px;height:7px;background:radial-gradient(ellipse at 38% 30%,#ffd1a0,#ed3920 46%,#98140b);border-radius:50%;box-shadow:0 0 0 1px #462820,0 0 0 2px #b5925e,0 0 7px #f2652990}
 .recent{overflow-wrap:anywhere}
 .recent strong{font-size:clamp(16px,2.1vw,24px);font-weight:600;letter-spacing:-.035em}
 .recent small{display:block;font:450 14px var(--sans);color:#c4c0b9;margin-top:3px}
 .recent b{display:grid;place-items:center;flex:0 0 42px;height:42px;border-radius:50%;background:var(--brass)}
 .recent b:before{content:'';margin-left:3px;border-block:6px solid transparent;border-left:10px solid var(--black)}
 .cab:hover b{background:#ffdfab}
 .grille{flex:1;min-height:93px}
 @media(max-width:850px){
   .desk{grid-template-columns:60% 35%}
   .times button{min-width:27px}
   li a{grid-template-columns:18px minmax(0,1fr) minmax(0,1.1fr) 69px;gap:5px}
 }
 @media(max-width:720px){
   .desk{display:block}
   aside{display:grid;grid-template-columns:1fr 1.15fr;align-items:start;gap:22px;margin-top:23px}
   .grille{min-height:72px}
   .times button{min-width:36px;min-height:40px}
 }
 @media(max-width:540px){
   h2{font-size:26px}
   .tick{width:30px}
   li a{grid-template-columns:21px minmax(0,1fr) auto;gap:1px 7px;padding:9px 0}
   li strong{grid-column:2;font-size:15px}
   li span{grid-row:2;grid-column:2}
   li em{grid-row:1/3}
   li small{grid-row:1/3;grid-column:3}
   aside{display:flex;align-items:stretch}
 }
</style>
