<script lang="ts">
  import type {AlphaTabApi,model} from '@coderline/alphatab';
  import {notationAsset} from '../notation/assets.ts';
  import {compactNotation} from '../playback/practice-notation.ts';
  import {tr} from '../i18n/i18n.ts';

  let {part,index,follow,failed}:{part:{tex:string;labels:string[];free:boolean};index:number;follow:boolean;failed:()=>void}=$props();
  let host:HTMLDivElement;
  let ready=$state(false);
  let cursor=$state<ReturnType<typeof marker>>();
  let upcoming=$state<ReturnType<typeof marker>>();
  let api:AlphaTabApi|undefined;
  let beats:model.Beat[]=[];
  function marker(i:number){
    const bounds=beats[i] && api?.boundsLookup?.findBeat(beats[i]);
    if(!bounds)return;
    const bar=bounds.barBounds.masterBarBounds.visualBounds;
    const staff=bounds.barBounds.visualBounds;
    const {x,w}=bounds.visualBounds;
    // Include the chord name, leaving the round heading above it readable.
    const y=Math.max(bar.y,staff.y-14);
    return {x:x+w/2-Math.max(w,14)/2,y,w:Math.max(w,14),h:bar.y+bar.h-y};
  }
  function highlight(i:number){
    const current=marker(i);
    cursor=current;
    upcoming=marker(i+1);
    // Keep the following line in view for hands-free practice. Never scroll
    // away from the on-screen fretboard when the player is using it.
    if(follow&&i>0&&current){
      const top=host.getBoundingClientRect().top+current.y;
      const ahead=Math.min(host.clientHeight-current.y,current.h*2+55);
      if(top<60||top+ahead>window.innerHeight)window.scrollBy(0,top-Math.max(72,window.innerHeight*.22));
    }
  }
  $effect(()=>{if(ready)highlight(index);});
  $effect(()=>{
    const {tex,labels,free}=part;
    let closed=false;
    ready=false;
    cursor=upcoming=undefined;
    void import('@coderline/alphatab').then(at=>{
      if(closed)return;
      const layout=compactNotation(at);
      if(free)layout.notation.rhythmMode=at.TabRhythmMode.Hidden;
      const engine=api=new at.AlphaTabApi(host,{
        core:{fontDirectory:notationAsset('font/'),enableLazyLoading:false},
        ...layout,
        player:{playerMode:at.PlayerMode.Disabled,enableUserInteraction:false}
      });
      const score=at.importer.ScoreLoader.loadAlphaTex(tex,engine.settings);
      if(free)score.stylesheet.tabConfig.timeSignature={isVisible:false};
      const staff=score.tracks[0].staves[0];
      // Prefer whole rounds or an even subdivision when space permits.
      // Keep automatic wrapping for short screens and irregular measures.
      const roundBars=score.masterBars.findIndex((bar,i)=>i>0&&bar.section!==null);
      const perBar=staff.bars[0].voices[0].beats.length;
      function fit(width:number){
        const display=engine.settings.display;
        display.scale=compactNotation(at,width<520).display.scale;
        const barWidth=free ? Math.max(2,perBar)*40 : Math.max(3,perBar)*36;
        const capacity=Math.floor((width-50)/barWidth);
        display.barsPerRow=roundBars>0&&capacity>=2
          ? Math.floor(capacity/roundBars)*roundBars || (roundBars%2===0&&roundBars/2<=capacity?roundBars/2:-1)
          : -1;
        display.lastSystemFillThreshold=display.barsPerRow>0&&staff.bars.length%display.barsPerRow===0?0:1;
      }
      fit(host.clientWidth);
      engine.resize.on(event=>{
        const previous=engine.settings.display.barsPerRow;
        fit(event.newWidth);
        // alphaTab's fast resize keeps the existing line breaks. Reflow once
        // the new width is applied when a different number of bars fits.
        if(previous!==engine.settings.display.barsPerRow){
          queueMicrotask(()=>{if(!closed)engine.render();});
        }
      });
      beats=staff.bars.flatMap(b=>b.voices[0].beats).filter(b=>!b.isRest);
      if(beats.length!==labels.length)throw Error('Lesson score length mismatch');
      labels.forEach((name,i)=>{
        if(!name)return;
        const chord=new at.model.Chord();
        chord.name=name;
        chord.showDiagram=false;
        chord.showFingering=false;
        const key='lesson:'+name;
        if(!staff.chords?.has(key))staff.addChord(key,chord);
        beats[i].chordId=key;
      });
      engine.error.on(()=>{if(!closed)failed();});
      engine.postRenderFinished.on(()=>{
        if(closed)return;
        ready=true;
        highlight(index);
      });
      engine.renderScore(score);
    }).catch(()=>{if(!closed)failed();});
    return ()=>{closed=true;api?.destroy();api=undefined;beats=[];};
  });
</script>

<div class="lessonScore" role="group" aria-label={tr('Exercise sequence')}>
  <div bind:this={host}></div>
  {#each [cursor,upcoming] as cue,i}
    {#if cue}
      <div class={['cue',{upcoming:i===1}]} aria-hidden="true" style:left={cue.x+'px'} style:top={cue.y+'px'}
        style:width={cue.w+'px'} style:height={cue.h+'px'}></div>
    {/if}
  {/each}
</div>

<style>
  .lessonScore{position:relative;background:white;color:var(--black);border-radius:5px;min-height:110px;
    overflow-x:auto;overflow-anchor:none}
  .cue{position:absolute;background:#ba82183b;outline:2px solid #8c570f;border-radius:4px;pointer-events:none}
  .cue.upcoming{background:#206ca610;outline:1px dashed #206ca6}
</style>
