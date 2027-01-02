<script lang="ts">
  import type {rendering} from '@coderline/alphatab';
  import {notationAsset} from '../notation/assets.ts';
  import {markHint,markPosition,type TimingMark} from '../notation/score-overlay.ts';
  import {compactNotation,tabCursorBounds} from '../playback/practice-notation.ts';
  import {prefs,ui} from '../progress/profile.ts';
  import {lessonScroll,type lessonScore} from './lesson-score.ts';
  import {rhythmPosition,type RhythmPlayback} from './rhythm-clock.ts';

  let {part,index,marks,playback,follow,failed,seek,ready=$bindable(false)}:{
    part:NonNullable<ReturnType<typeof lessonScore>>;index:number;marks:ReadonlyMap<number,TimingMark>;
    playback?:RhythmPlayback;follow:boolean;failed:()=>void;seek?:(step:number)=>void;ready?:boolean
  }=$props();
  let host:HTMLDivElement;
  let cursor=$state.raw<ReturnType<typeof marker>>();
  let positions=$state.raw<(ReturnType<typeof marker>|undefined)[]>([]);
  let shift=$state(0),pulse=$state(0);
  function marker(bounds:rendering.BeatBounds,width:number){
    const bar=bounds.barBounds.masterBarBounds;
    const row=bar.staffSystemBounds?.realBounds??bar.realBounds;
    return {...tabCursorBounds(bounds),top:row.y,bottom:row.y+row.h,center:bounds.onNotesX,left:bar.visualBounds.x,
      right:bar.visualBounds.x+bar.visualBounds.w,dot:markPosition(bounds,width)};
  }
  // Divide each staff at the midpoints between attacks so the whole string
  // column is a touch target, even on a narrow display or after reflow.
  const targets=$derived(positions.map((note,i)=>{
    if(!note)return;
    const before=positions[i-1],after=positions[i+1];
    const left=before?.top===note.top?(before.center+note.center)/2:note.left;
    const right=after?.top===note.top?(after.center+note.center)/2:note.right;
    const top=Math.max(note.top,note.y-18);
    return {left,top,width:right-left,height:note.dot.top-top};
  }));
  function navigate(event:KeyboardEvent & {currentTarget:HTMLButtonElement}){
    const button=event.currentTarget;
    const next=event.key==='ArrowRight'?button.nextElementSibling:event.key==='ArrowLeft'?button.previousElementSibling:null;
    if(next instanceof HTMLButtonElement){
      event.preventDefault();
      next.focus();
    }
  }
  function highlight(i:number){
    const current=positions[i];
    cursor=current;
    // Look ahead only for scrolling. Leave the on-screen fretboard in view.
    if(follow&&current&&(i>0||part.continuation)){
      const bottom=positions[i+1]?.bottom??current.bottom;
      const y=host.getBoundingClientRect().top;
      const clock=document.querySelector('#play .rhythm');
      const sticky=clock&&getComputedStyle(clock).position==='sticky'?clock.getBoundingClientRect().height:0;
      const header=(document.querySelector('.exerciseNav')?.getBoundingClientRect().bottom??0)+sticky;
      const top=lessonScroll(y+current.top,y+bottom,header,window.innerHeight);
      if(top){
        const smooth=prefs.motion&&!matchMedia('(prefers-reduced-motion: reduce)').matches;
        window.scrollBy({top,behavior:smooth?'smooth':'instant'});
      }
    }
  }
  $effect(()=>{
    if(!ready)return;
    const clock=playback;
    const layout=positions;
    shift=pulse=0;
    if(!clock){highlight(index);return;}
    // The score follows the audio timeline. A verdict only changes the dot.
    const smooth=prefs.motion&&!matchMedia('(prefers-reduced-motion: reduce)').matches;
    let frame=0,last=-1,travel=0;
    const animate=()=>{
      const point=rhythmPosition(clock);
      if(point.index!==last){
        last=point.index;
        highlight(last);
        const here=layout[last],next=layout[last+1];
        // Finish at the right bar line before wrapping to the next staff.
        if(here)travel=next&&next.top===here.top
          ? next.x+next.w/2-(here.x+here.w/2)
          : Math.max(0,here.right-here.x-here.w);
      }
      if(smooth){
        shift=travel*point.fraction;
        pulse=point.pulse;
      }
      frame=requestAnimationFrame(animate);
    };
    animate();
    return ()=>cancelAnimationFrame(frame);
  });
  $effect(()=>{
    const {tex,labels,hand,free,continuation}=part;
    let closed=false,destroy:(()=>void)|undefined;
    ready=false;
    cursor=undefined;
    positions=[];
    void import('@coderline/alphatab').then(at=>{
      if(closed)return;
      const layout=compactNotation(at);
      if(hand.includes('↑')&&labels.every(label=>!label)){
        layout.display.resources.elementFonts.set(at.NotationElement.EffectChordNames,'bold 22px Arial, sans-serif');
      }
      // The 10px feedback dots stay the same size even on a scaled-down staff.
      layout.display.systemPaddingBottom=20;
      layout.display.lastSystemPaddingBottom=20;
      if(free)layout.notation.rhythmMode=at.TabRhythmMode.Hidden;
      const engine=new at.AlphaTabApi(host,{
        core:{fontDirectory:notationAsset('font/'),enableLazyLoading:false},
        ...layout,
        player:{playerMode:at.PlayerMode.Disabled,enableUserInteraction:false}
      });
      destroy=()=>engine.destroy();
      const score=at.importer.ScoreLoader.loadAlphaTex(tex,engine.settings);
      if(free||continuation)score.stylesheet.tabConfig.timeSignature={isVisible:false};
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
        // Keep a full bar of eighth notes legible at intermediate widths.
        // A short final row otherwise reverts to alphaTab's minimum spacing.
        const dense=roundBars>0&&perBar>=6;
        display.barsPerRow=dense&&roundBars===1?Math.max(1,capacity):roundBars>0&&capacity>=2
          ? Math.floor(capacity/roundBars)*roundBars || (roundBars%2===0&&roundBars/2<=capacity?roundBars/2:-1)
          : -1;
        display.lastSystemFillThreshold=dense||(display.barsPerRow>0&&staff.bars.length%display.barsPerRow===0)?0:1;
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
      const beats=staff.bars.flatMap(b=>b.voices[0].beats).filter(b=>!b.isRest);
      if(beats.length!==labels.length)throw Error('Lesson score length mismatch');
      labels.forEach((label,i)=>{
        const name=[label,hand[i]].filter(Boolean).join(' ');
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
        // Only a new layout moves the dots. Judging an attack never rebuilds the score.
        const width=host.clientWidth;
        positions=beats.map(beat=>{
          const bounds=engine.boundsLookup?.findBeat(beat);
          return bounds?marker(bounds,width):undefined;
        });
        ready=true;
      });
      engine.renderScore(score);
    }).catch(()=>{if(!closed)failed();});
    return ()=>{closed=true;destroy?.();};
  });
</script>

<div class="lessonScore" aria-busy={!ready}>
  <div bind:this={host}></div>
  {#if seek&&ready}
    <div class="seekTargets">
      {#each targets as target,i}
        {#if target}
          <button type="button" class="seekNote" tabindex={i===Math.max(0,index)?0:-1}
            aria-label={ui('Jump to note ','Zu Note ')+(i+1)+(part.labels[i]?' · '+part.labels[i]:'')}
            style:left={target.left+'px'} style:top={target.top+'px'}
            style:width={target.width+'px'} style:height={target.height+'px'}
            onkeydown={navigate} onclick={()=>seek?.(i)}></button>
        {/if}
      {/each}
    </div>
  {/if}
  {#if cursor}
    <div class="cue scoreCursor" aria-hidden="true" style:left={cursor.x+'px'} style:top={cursor.y+'px'}
      style:transform={'translate3d('+shift+'px,0,0)'} style:--pulse={pulse}
      style:width={cursor.w+'px'} style:height={cursor.h+'px'}></div>
  {/if}
  <div class="scoreMarks">
    {#each marks as [step,mark] (step)}
      {let pos=$derived(positions[step]?.dot)}
      {let hint=$derived(markHint(mark))}
      {#if pos}
        <button type="button" class={['mark',mark.result]} data-hint={hint} aria-label={hint}
          onclick={()=>seek?.(step)} style:cursor={seek?'pointer':undefined}
          style:left={pos.left+'px'} style:top={pos.top+'px'} style:--shift={pos.shift}></button>
      {/if}
    {/each}
  </div>
</div>

<style>
  .lessonScore{position:relative;background:white;color:var(--black);border-radius:5px;min-height:110px;
    overflow-x:auto;overflow-anchor:none}
  .lessonScore[aria-busy=true]>div{opacity:0}
  .seekTargets button.seekNote{
    position:absolute;z-index:1;padding:0;min-width:0;min-height:0;border:0;background:transparent;
    border-radius:3px;touch-action:manipulation;cursor:pointer;
  }
  .seekTargets button.seekNote:focus-visible{outline:2px solid #206ca6;outline-offset:-2px}
  @media(hover:hover){
    .seekTargets button.seekNote:hover{background:#206ca612}
  }
  .cue.scoreCursor{
    background:rgb(32 108 166 / calc(.065 + .28 * var(--pulse)));
    box-shadow:0 0 0 3px rgb(32 108 166 / calc(.15 * var(--pulse)));
  }
</style>
