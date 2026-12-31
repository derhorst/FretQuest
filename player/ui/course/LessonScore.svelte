<script lang="ts">
  import type {AlphaTabApi,model} from '@coderline/alphatab';
  import {compactNotation,followStaff} from '../../src/playback/practice-notation.ts';
  import {tr} from '../../src/i18n/i18n.ts';

  let {part,index,failed}:{part:{tex:string;labels:string[]};index:number;failed:()=>void}=$props();
  let view:HTMLDivElement,host:HTMLDivElement;
  let ready=$state(false);
  let cursor=$state<{x:number;y:number;w:number;h:number}>();
  let api:AlphaTabApi|undefined;
  let beats:model.Beat[]=[];
  function highlight(i:number){
    const bounds=beats[i] && api?.boundsLookup?.findBeat(beats[i]);
    if(!bounds){cursor=undefined;return;}
    const bar=bounds.barBounds.masterBarBounds.visualBounds;
    const {x,w}=bounds.visualBounds;
    cursor={x:x+w/2-Math.max(w,14)/2,y:bar.y,w:Math.max(w,14),h:bar.h};
    followStaff(view,bar.y,bar.h);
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
        core:{fontDirectory:new URL('../node_modules/@coderline/alphatab/dist/font/',document.baseURI).href,enableLazyLoading:false},
        ...compactNotation(at),
        player:{playerMode:at.PlayerMode.Disabled,enableUserInteraction:false}
      });
      const score=at.importer.ScoreLoader.loadAlphaTex(tex,engine.settings);
      const staff=score.tracks[0].staves[0];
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

<div class="lessonScore" bind:this={view} role="group" aria-label={tr('Exercise sequence')}>
  <div bind:this={host}></div>
  {#if cursor}
    <div class="cue" aria-hidden="true" style:left={cursor.x+'px'} style:top={cursor.y+'px'}
      style:width={cursor.w+'px'} style:height={cursor.h+'px'}></div>
  {/if}
</div>

<style>
  .lessonScore{position:relative;background:white;color:var(--black);border-radius:5px;min-height:110px;
    max-height:clamp(145px,26dvh,290px);overflow:auto;overflow-anchor:none}
  .cue{position:absolute;background:#ba82183b;outline:2px solid #8c570f;border-radius:4px;pointer-events:none}
</style>
