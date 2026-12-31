<script lang="ts">
  import type {AlphaTabApi,model} from '@coderline/alphatab';
  import {notationAsset} from '../notation/assets.ts';
  import {compactNotation} from '../playback/practice-notation.ts';
  import {tr} from '../i18n/i18n.ts';

  let {part,index,follow,failed}:{part:{tex:string;labels:string[]};index:number;follow:boolean;failed:()=>void}=$props();
  let host:HTMLDivElement;
  let ready=$state(false);
  let cursor=$state<{x:number;y:number;w:number;h:number}>();
  let api:AlphaTabApi|undefined;
  let beats:model.Beat[]=[];
  function highlight(i:number){
    const bounds=beats[i] && api?.boundsLookup?.findBeat(beats[i]);
    if(!bounds){cursor=undefined;return;}
    const bar=bounds.barBounds.masterBarBounds.visualBounds;
    const staff=bounds.barBounds.visualBounds;
    const {x,w}=bounds.visualBounds;
    // Include the chord name, leaving the round heading above it readable.
    const y=Math.max(bar.y,staff.y-14);
    cursor={x:x+w/2-Math.max(w,14)/2,y,w:Math.max(w,14),h:bar.y+bar.h-y};
    // Keep the following line in view for hands-free practice. Never scroll
    // away from the on-screen fretboard when the player is using it.
    if(follow&&i>0){
      const top=host.getBoundingClientRect().top+bar.y;
      const ahead=Math.min(host.clientHeight-bar.y,bar.h*2+55);
      if(top<60||top+ahead>window.innerHeight)window.scrollBy(0,top-Math.max(72,window.innerHeight*.22));
    }
  }
  $effect(()=>{if(ready)highlight(index);});
  $effect(()=>{
    const {tex,labels}=part;
    let closed=false;
    ready=false;
    cursor=undefined;
    void import('@coderline/alphatab').then(at=>{
      if(closed)return;
      const engine=api=new at.AlphaTabApi(host,{
        core:{fontDirectory:notationAsset('font/'),enableLazyLoading:false},
        ...compactNotation(at),
        player:{playerMode:at.PlayerMode.Disabled,enableUserInteraction:false}
      });
      const score=at.importer.ScoreLoader.loadAlphaTex(tex,engine.settings);
      const staff=score.tracks[0].staves[0];
      // Prefer whole rounds or an even subdivision when space permits.
      // Keep automatic wrapping for short screens and irregular measures.
      const roundBars=score.masterBars.findIndex((bar,i)=>i>0&&bar.section!==null);
      const perBar=staff.bars[0].voices[0].beats.length;
      function fit(width:number){
        const display=engine.settings.display;
        display.scale=compactNotation(at,width<520).display.scale;
        const capacity=Math.floor((width-50)/(Math.max(3,perBar)*36));
        display.barsPerRow=roundBars>0&&capacity>=2
          ? Math.floor(capacity/roundBars)*roundBars || (roundBars%2===0&&roundBars/2<=capacity?roundBars/2:-1)
          : -1;
      }
      fit(host.clientWidth);
      engine.resize.on(event=>fit(event.newWidth));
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
  {#if cursor}
    <div class="cue" aria-hidden="true" style:left={cursor.x+'px'} style:top={cursor.y+'px'}
      style:width={cursor.w+'px'} style:height={cursor.h+'px'}></div>
  {/if}
</div>

<style>
  .lessonScore{position:relative;background:white;color:var(--black);border-radius:5px;min-height:110px;
    overflow-x:auto;overflow-anchor:none}
  .cue{position:absolute;background:#ba82183b;outline:2px solid #8c570f;border-radius:4px;pointer-events:none}
</style>
