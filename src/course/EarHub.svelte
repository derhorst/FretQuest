<script lang="ts">
  import PageHeader from '../shared/PageHeader.svelte';
  import {course,type Lesson,type Progress} from './course.ts';
  import {starDisplay} from './lesson-rating.ts';
  import {tr} from '../i18n/i18n.ts';
  import {ui,read,save,track,focusPlay} from '../progress/profile.ts';
  import Result from '../shared/Result.svelte';
  import {onDestroy} from 'svelte';
  let {start,progress}:{start:(lesson:Lesson)=>void;progress:Progress}=$props();
  const categories=[
    [tr('Notes'),[1,9,2]], [ui('Intervals','Intervalle'),[10,3,6]],
    [ui('Chords','Akkorde'),[4,14,7,12,13,15,16]], [ui('Melodies','Tonfolgen'),[11,5,8]]
  ] as const;
  const rhythms=[[0,2,4,6],[0,2,3,6],[0,1,4,6],[0,3,4,7],[0,1,3,4,6],[0,2,3,5,7]];
  let level=$state(read('rhythmLevel',0)),practiceLevel=$state(0),pattern=$state<number[]>([]),attempt=$state<number[]>([]);
  let hits=$state(0),result=$state(''),listening=$state(false),ready=$state(false),correct=$state(false);
  let context:AudioContext|undefined,timer:number|undefined;
  const half=$derived(400-practiceLevel*45);
  function close(){
    clearTimeout(timer);
    void context?.close();context=undefined;
    listening=ready=false;
    focusPlay.set(false);
  }
  onDestroy(close);
  async function play(repeat=false){
    close();
    if(!repeat)practiceLevel=level;
    if(!repeat||!pattern.length)pattern=rhythms[Math.floor(Math.random()*(2+level*2))];
    focusPlay.set(true);listening=true;correct=false;result='';attempt=[];
    try{
      const ctx=context=new AudioContext();
      await ctx.resume();
      if(ctx!==context)return;
      for(const beat of pattern){
        const at=ctx.currentTime+.12+beat*half/1000;
        const tone=ctx.createOscillator(),gain=ctx.createGain();
        tone.frequency.value=beat?680:930;
        gain.gain.setValueAtTime(.16,at);gain.gain.exponentialRampToValueAtTime(.0001,at+.08);
        tone.connect(gain).connect(ctx.destination);tone.start(at);tone.stop(at+.09);
      }
      timer=window.setTimeout(()=>{listening=false;ready=true;},200+pattern.at(-1)!*half);
    }catch{close();result=ui('Enable sound and retry.','Ton einschalten und erneut versuchen.');}
  }
  function tap(){
    if(!ready)return;
    attempt.push(performance.now());
    if(attempt.length<pattern.length)return;
    hits=pattern.slice(1).filter((beat,i)=>Math.abs(attempt[i+1]-attempt[0]-beat*half)<half*.43).length;
    correct=hits===pattern.length-1;
    const name=ui('Rhythm echo','Rhythmus-Echo');
    for(let i=1;i<pattern.length;i++)track(name,i<=hits?'hit':'miss','ear.html#rhythm');
    track(name,correct?'perfect':'finish','ear.html#rhythm');
    result=hits+' / '+(pattern.length-1)+' '+ui('on time','im Takt');
    level=Math.min(2,Math.max(0,level+(correct?1:-1)));save('rhythmLevel',level);
    close();
  }
</script>
<PageHeader title={tr('Ear training')} eyebrow={tr('Free practice')}/>
<div class="pageBody">
  <p class="pageLead">{ui('Listen, identify the sound and play it back. Clean rounds unlock harder questions automatically.','Höre zu, erkenne den Klang und spiele ihn nach. Nach fehlerfreien Runden steigen die Anforderungen.')}</p>
<div class="earGrid">
  {#each categories as [label,ids]}
    <section class="pagePanel">
      <h2>{label}</h2>
      {#each ids as id}
        {let task=$derived(course.find(l=>l.id==='ear'+id)!)}
        <button onclick={()=>{close();start(task)}}>{task.title}<span>{progress[task.id]?starDisplay(progress[task.id]):''} →</span></button>
      {/each}
    </section>
  {/each}
</div>
<section id="rhythm" class="pagePanel">
  <h2>{ui('Rhythm echo','Rhythmus-Echo')} · {tr('Level ')}{level+1}</h2>
  <p>{ui('Listen to the clicks, then tap the same rhythm. Your first tap starts the clock.','Höre die Klicks und tippe danach denselben Rhythmus. Der erste Tipp startet die Zeitmessung.')}</p>
  <button class="appAction" disabled={listening} onclick={()=>play(ready)}>{listening?tr('Listening…'):ready?tr('Listen again'):tr('Listen')}</button>
  {#if ready}<button class="tap" onpointerdown={tap} onclick={e=>{if(!e.detail)tap()}}>Tap · {attempt.length} / {pattern.length}</button>{/if}
  {#if result&&pattern.length&&attempt.length===pattern.length}
    <Result title={result} {hits} errors={pattern.length-1-hits}/>
    <button onclick={()=>play(true)}>{tr('Repeat')}</button>
  {:else if result}<p>{result}</p>{/if}
</section>
</div>
<style>
  .earGrid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:var(--space)}
  @media(max-width:720px){.earGrid{grid-template-columns:minmax(0,1fr)}}
  .earGrid button:last-child{border-bottom:0}
  .earGrid button:hover{color:var(--accent);border-color:var(--line)}
  .earGrid button{display:flex;justify-content:space-between;align-items:center;gap:8px;width:100%;border:0;border-bottom:1px solid var(--line);border-radius:0;padding:12px 4px;font:600 15px/1.45 var(--sans);text-align:left}
  span{white-space:nowrap;color:var(--gold)}
  #rhythm{margin-top:var(--space)}
  .tap{display:block;width:100%;margin:12px 0;padding:24px;touch-action:manipulation}
  .tap:active{background:var(--tint)}
</style>
