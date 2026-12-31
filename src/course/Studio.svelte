<script lang="ts">
 import {onDestroy} from 'svelte';
 import {ui,prefs,track} from '../progress/profile.ts';
 import {tr} from '../i18n/i18n.ts';
 import {GuitarListener,Fretboard} from 'fretted';
 import {playExample} from './listening.ts';
 import {courseTarget} from './course-target.ts';
 import {Contour,type Move} from './technique.ts';
 let {visible}:{visible:boolean}=$props();
 const board=new Fretboard();
 const lessons=[
   [ui('Major and minor','Dur und Moll'),'E','Em',ui('Listen to the G string. Lifting your index finger lowers the third from G♯ to G.','Höre auf die G-Saite. Beim Lösen des Zeigefingers sinkt die Terz von Gis auf G.')],
   [ui('A suspended note','Vorhalt'),'Dsus4','D',ui('The fourth falls to the third. Listen for G resolving to F♯ on the high e string.','Die Quarte fällt zur Terz. Höre auf die Auflösung von G nach Fis auf der hohen e-Saite.')],
   [ui('The seventh','Die Septime'),'C','Cmaj7',ui('The open B string adds the major seventh. Sing that note over the bass C.','Die leere H-Saite liefert die große Septime. Singe diesen Ton zum Bass C.')]
 ];
 const instructions={
   hammer:ui('Pick B string fret 1. Hammer onto fret 3.','H-Saite in Bund 1 anschlagen, auf Bund 3 hämmern.'),
   pull:ui('Hold frets 1 and 3 on B. Pick once and pull off to fret 1.','Auf H Bund 1 und 3 greifen. Anschlagen und zu Bund 1 abziehen.'),
   slide:ui('Slide from fret 1 to 5 on B in one motion.','Gleite auf H in einem Zug von Bund 1 nach 5.'),
   bend:ui('On B, bend fret 3 up a semitone. Compare with fret 4.','Ziehe auf H den Ton in Bund 3 um einen Halbton hoch. Vergleiche mit Bund 4.')
 };
 let index=$state(0),mode=$state<Move>('hammer'),status=$state(''),hits=$state(0);
 let listening=$state(false),open=$state(location.hash==='#studio'),answer=$state(''),challenge=$state(-1);
 let listener:GuitarListener|undefined,controller:AbortController|undefined;
 const judge=new Contour();
 function restart(){
   judge.reset();
   status='';hits=0;
 }
 function stop(){
   listener?.stop();listener=undefined;listening=false;
   controller?.abort();controller=undefined;
 }
 onDestroy(stop);
 $effect(()=>{if(!visible||!open)stop();});
 async function sound(i:number,quiz=false){
   stop();
   const abort=controller=new AbortController();
   answer='';challenge=quiz?i:-1;
   try{await playExample([courseTarget(lessons[index][i],board).notes],false,abort.signal);}
   catch{answer=ui('Audio unavailable','Audio nicht verfügbar');}
 }
 async function listen(){
   stop();
   restart();
   const input=listener=new GuitarListener({deviceId:prefs.device,minLevelDb:prefs.threshold});
   listening=true;
   input.on('frame',f=>{
     if(listener!==input)return;
     const result=judge.process(f,mode);
     if(result==='hit'){hits++;track(mode,'hit','learn.html#studio');status='✓ '+ui('Target reached','Ziel erreicht');}
     if(result==='retry')status=ui('Connect the two notes','Verbinde beide Töne');
     if(result==='move')status=ui('Move now','Jetzt wechseln')+' →';
   });
   input.on('inputEnded',()=>{if(listener===input)stop()});
   try{await input.start();if(listener!==input)input.stop();}
   catch{if(listener===input){stop();status=ui('Microphone unavailable','Mikrofon nicht verfügbar');}}
 }
</script>
<details id="studio" bind:open>
 <summary>{ui('Theory & playing techniques','Theorie & Spieltechniken')} · Hammer-on, Pull-off, Slide, Bend</summary>
 <div class="studio">
  <article>
    <select aria-label={ui('Concept','Thema')} bind:value={index} onchange={()=>{stop();answer='';challenge=-1}}>
      {#each lessons as l,i}<option value={i}>{l[0]}</option>{/each}
    </select>
    <p>{lessons[index][3]}</p>
    {#each [1,2] as i}
     <button onclick={()=>{
       if(challenge<0)void sound(i);
       else if(challenge===i){answer='✓ '+lessons[index][i];challenge=-1;}
       else answer=ui('Listen again','Noch einmal hören');
     }}>{challenge<0?'▶ ':''}{lessons[index][i]}</button>
    {/each}
    <button onclick={()=>sound(challenge>0?challenge:Math.random()<.5?1:2,true)}>{ui('Which chord?','Welcher Akkord?')}</button>
    <p role="status">{answer}</p>
  </article>
  <article>
   <select aria-label={ui('Technique','Technik')} bind:value={mode} onchange={()=>{stop();restart()}}>
    <option value="hammer">Hammer-on</option><option value="pull">Pull-off</option><option value="slide">Slide</option><option value="bend">Bend</option>
   </select>
   <p>{instructions[mode]}</p>
   <button onclick={()=>listening?stop():listen()}>{listening?ui('Stop','Stopp'):ui('Start microphone','Mikrofon starten')}</button> {hits} ✓
   {#if listening}<button type="button" onclick={restart}>{tr('Restart')}</button>{/if}
   <p role="status">{status}</p>
   <small>{ui('Checks the pitch movement on one string in standard tuning. Finger motion cannot be verified.','Prüft den Tonhöhenverlauf in Standardstimmung. Die Fingerbewegung ist nicht messbar.')}</small>
  </article>
 </div>
</details>
<style>
 #studio{padding:14px 16px;margin:12px 0;background:var(--panel);border-radius:8px;border:1px solid var(--line)}
 summary{color:var(--accent);cursor:pointer}
 .studio{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,290px),1fr));gap:18px;margin-top:16px}
 .studio article{padding:16px;border:0;background:var(--bg);margin:0}
 small{color:var(--muted)}
 button,select{margin:3px;padding:8px;font:inherit;border:1px solid var(--line);border-radius:5px;background:var(--panel);color:var(--text)}
</style>
