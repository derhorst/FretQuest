<script lang="ts">
  import * as at from '@coderline/alphatab';
  import {onMount} from 'svelte';
  import {notationAsset} from '../notation/assets.ts';
  import {annotateChords,targetsFor} from '../notation/score.ts';
  import {compactNotation} from '../playback/practice-notation.ts';
  import {playExample} from '../course/listening.ts';
  import {ui} from '../progress/profile.ts';
  let {score,track=0,transpose=0,current,jump}:{score:at.model.Score;track?:number;transpose?:number;current?:number;jump?:(i:number)=>void}=$props();
  let view:HTMLDivElement;
  let boxes=$state.raw<{x:number;y:number;w:number;h:number;index:number}[]>([]);
  $effect(()=>{
    if(current===undefined||!boxes.length)return;
    const rect=boxes.find(b=>b.index===current);
    if(rect&&(rect.y<view.scrollTop||rect.y+rect.h>view.scrollTop+view.clientHeight))
      view.scrollTop=Math.max(0,rect.y-8);
  });
  let host:HTMLDivElement;
  let api=$state.raw<at.AlphaTabApi>();
  let playing=$state.raw<AbortController>();
  let error=$state('');
  onMount(()=>{
    const engine=api=new at.AlphaTabApi(host,{
      core:{fontDirectory:notationAsset('font/'),enableLazyLoading:false,useWorkers:false},
      ...compactNotation(at,host.clientWidth<520),
      player:{playerMode:at.PlayerMode.Disabled,enableUserInteraction:false}
    });
    engine.postRenderFinished.on(()=>{
      if(!jump)return;
      boxes=score.masterBars.flatMap(({index})=>{
        const bounds=engine.boundsLookup?.findMasterBarByIndex(index)?.realBounds;
        if(!bounds)return [];
        const {x,y,w,h}=bounds;
        return [{x,y,w,h,index}];
      });
    });
    engine.error.on(()=>error=ui('Preview unavailable','Vorschau nicht verfügbar'));
    return ()=>engine.destroy();
  });
  $effect(()=>{
    const engine=api,s=score,index=track;
    if(!engine)return;
    const timeout=setTimeout(()=>{
      error='';
      try{
        if(!jump)annotateChords(s);
        engine.renderScore(s,[index]);
      }catch{error=ui('Preview unavailable','Vorschau nicht verfügbar');}
    },100);
    return ()=>{clearTimeout(timeout);playing?.abort();playing=undefined;};
  });
  async function listen(){
    if(playing){playing.abort();playing=undefined;return;}
    const source=playing=new AbortController();
    try{
      const events=targetsFor(score,track,0,transpose).filter(t=>t.notes.length&&t.data.voice.bar.index>=(current??0));
      const notes=events.filter(t=>(t.time??0)-(events[0]?.time??0)<12).slice(0,64);
      await playExample(notes.map(t=>[...t.notes]),false,source.signal,0,notes.map((n,i)=>({
        spacing:Math.max(.14,Math.min(4,notes[i+1]?(notes[i+1].time??0)-(n.time??0):n.duration??1)),up:false
      })));
    }catch{error=ui('Audio unavailable','Audio nicht verfügbar');}
    finally{if(source===playing)playing=undefined;}
  }
</script>

<div class="line">
  <h2>{ui('Score preview','Notenvorschau')}</h2>
  <button onclick={listen}>{playing?ui('■ Stop','■ Stopp'):current===undefined?ui('▶ Listen to track','▶ Spur anhören'):ui('▶ Listen from bar ','▶ Anhören ab Takt ')+(current+1)}</button>
  {#if error}<span role="alert">{error}</span>{/if}
</div>
<div class="sheet" bind:this={view}>
  <div bind:this={host}></div>
  {#each boxes as b}
    <button class="measure" aria-label={ui('Edit bar ','Takt bearbeiten ')+(b.index+1)}
      aria-current={current===b.index?'true':undefined} onclick={()=>jump?.(b.index)}
      style:left={b.x+'px'} style:top={b.y+'px'} style:width={b.w+'px'} style:height={b.h+'px'}></button>
  {/each}
</div>

<style>
  .sheet{background:white;color:#171614;border-radius:6px;max-height:clamp(170px,35vh,440px);min-height:115px;overflow:auto;position:relative}
  .measure{position:absolute;background:transparent;border:2px solid transparent;border-radius:4px;padding:0;min-height:0}
  .measure:hover,.measure[aria-current]{background:#2469ac0b;border:2px dashed #2469ac}
  .line{justify-content:space-between}
</style>
