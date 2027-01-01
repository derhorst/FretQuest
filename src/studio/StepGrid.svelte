<script lang="ts">
  import {tick} from 'svelte';
  import {ui} from '../progress/profile.ts';
  import {names,type Hit} from './arrangement.ts';
  import {steps} from './steps.ts';

  let {hits,at,size,grid,tab,tuning,beat,summary,choose,navigate,move,fret}:{
    hits:Hit[];at:number;size:number;grid:number;tab:boolean;tuning:number[];
    beat:(t:number)=>string;summary:(h:Hit)=>string;choose:(t:number)=>void;
    navigate:(direction:1|-1,extend:boolean)=>void;move:(from:number,to:number)=>void;
    fret:(t:number,s:number,value:string)=>void;
  }=$props();
  let view:HTMLDivElement;
  let currentString=$state(5);
  const slots=$derived.by(()=>{
    const ticks=steps(hits,size,grid);
    // Keep an off-grid cell in view after clearing its final string.
    if(!ticks.includes(at))ticks.push(at);
    return ticks.sort((a,b)=>a-b);
  });
  const events=$derived(new Map(hits.map(h=>[h.at,h])));
  const strings=[5,4,3,2,1,0];
  const name=(s:number)=>s===5&&tuning[s]===64?'e':names[tuning[s]%12];
  const display=(v:number|undefined)=>v===undefined||v<0?'':String(v);
  const time=(t:number)=>ui('Beat ','Schlag ')+beat(t);
  const cellLabel=(t:number,s:number)=>time(t)+' · '+ui('String ','Saite ')+(6-s)+' ('+name(s)+') · '+ui('Fret','Bund');

  function reveal(){
    const cell=view.querySelector<HTMLElement>('[aria-current=true]');
    if(!cell)return;
    const rect=cell.getBoundingClientRect(),box=view.getBoundingClientRect();
    const left=box.left+(tab?34:0)+4;
    if(rect.left<left)view.scrollLeft-=left-rect.left;
    else if(rect.right>box.right-4)view.scrollLeft+=rect.right-box.right+4;
  }
  $effect(()=>{
    at;slots;tab;
    const request=requestAnimationFrame(reveal);
    return ()=>cancelAnimationFrame(request);
  });
  function activate(t:number,s:number){
    currentString=s;
    if(at!==t)choose(t);
  }
  async function focus(s:number){
    currentString=s;
    await tick();
    const field=view.querySelector<HTMLInputElement>('[data-tick="'+at+'"][data-string="'+s+'"]');
    field?.focus({preventScroll:true});
    field?.select();
    reveal();
  }
  export function step(direction:1|-1,extend=true){
    navigate(direction,extend);
    if(tab)void focus(currentString);
  }
  function key(e:KeyboardEvent,t:number,s:number){
    activate(t,s);
    if(e.ctrlKey||e.metaKey||e.altKey||e.isComposing)return;
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){
      e.preventDefault();
      void focus(Math.min(5,Math.max(0,s+(e.key==='ArrowUp'?1:-1))));
    }else if(['Enter','ArrowLeft','ArrowRight'].includes(e.key)){
      e.preventDefault();
      if(e.key==='Enter'&&e.repeat)return;
      step(e.key==='ArrowLeft'||e.shiftKey?-1:1,e.key==='Enter');
    }
  }
  function edit(field:HTMLInputElement,t:number,s:number){
    activate(t,s);
    const previous=display(events.get(t)?.frets[s]);
    if(field.value!==''&&(!/^\d{1,2}$/.test(field.value)||Number(field.value)>24)){
      field.value=previous;field.select();return;
    }
    if(field.value!==previous)fret(t,s,field.value);
  }
</script>

<div class="timeline" bind:this={view}>
  <div class={['matrix',{tab}]} style:--count={slots.length}>
    {#if tab}<span class="stringName" aria-hidden="true"></span>{/if}
    {#each slots as t (t)}
      {let h=$derived(events.get(t))}
      <button class="beat" aria-current={at===t?'true':undefined}
        aria-label={time(t)+(h?' · '+summary(h):'')} draggable={!!h}
        onclick={()=>{choose(t);if(tab)void focus(currentString)}}
        ondragstart={e=>e.dataTransfer?.setData('application/x-fretted-tick',String(t))}
        ondragover={e=>e.preventDefault()} ondrop={e=>{
          e.preventDefault();const source=e.dataTransfer?.getData('application/x-fretted-tick');if(source)move(Number(source),t);
        }}>
        <span>{beat(t)}</span>
        {#if !tab}<strong title={h?summary(h):''}>{h?summary(h):'+'}</strong>
        {:else if h?.frets.every(n=>n<0)}<span>𝄽</span>{/if}
      </button>
    {/each}
    {#if tab}
      {#each strings as s}
        <span class="stringName">{name(s)}</span>
        {#each slots as t (t)}
          <label class={['cell',{active:at===t,selected:at===t&&s===currentString,filled:(events.get(t)?.frets[s]??-1)>=0}]}>
            <input type="text" inputmode="numeric" enterkeyhint="next" autocomplete="off" maxlength="2"
              aria-label={cellLabel(t,s)} data-tick={t} data-string={s}
              placeholder="·" value={display(events.get(t)?.frets[s])}
              onfocus={e=>{activate(t,s);e.currentTarget.select()}}
              onclick={e=>{activate(t,s);e.currentTarget.select()}}
              oninput={e=>edit(e.currentTarget,t,s)} onkeydown={e=>key(e,t,s)}/>
          </label>
        {/each}
      {/each}
    {/if}
  </div>
</div>

<style>
  .timeline{overflow-x:auto;min-width:0;padding:2px 0 5px}
  .matrix{display:grid;grid-template-columns:repeat(var(--count),minmax(58px,1fr));gap:5px}
  .matrix.tab{grid-template-columns:32px repeat(var(--count),minmax(44px,1fr));gap:0;isolation:isolate}
  .beat{min-width:0;display:grid;place-items:center;gap:3px;padding:6px 2px;color:var(--muted);font:600 13px var(--sans)}
  .beat strong{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font:600 19px var(--serif)}
  .beat[draggable=true]{cursor:grab;color:var(--text)}
  .beat[aria-current],.beat:hover{color:var(--accent);border-color:var(--accent);background:var(--tint)}
  .beat[aria-current]{box-shadow:inset 0 -3px var(--accent)}
  .tab .beat{min-height:34px;border-radius:4px 4px 0 0;padding:2px;display:flex;justify-content:center}
  .tab .beat[aria-current]{background:var(--brass);color:var(--black);box-shadow:none}
  .stringName{display:grid;place-items:center;position:sticky;left:0;z-index:1;background:var(--panel);color:var(--text);font:650 15px var(--mono)}
  .matrix .cell{display:grid;cursor:text;place-items:center;grid-template-columns:minmax(0,1fr);padding:2px;min-width:0;background:linear-gradient(var(--line),var(--line)) center/100% 1px no-repeat}
  .matrix .cell.active{background-color:var(--tint);box-shadow:inset 1px 0 var(--brass),inset -1px 0 var(--brass)}
  .matrix.tab .cell input[type=text]{min-width:0;width:min(42px,100%);height:34px;padding:0;text-align:center;border:1px solid transparent;
    border-radius:4px;background:transparent;color:var(--text);font:650 17px var(--mono);cursor:text;scroll-margin-top:calc(var(--shell-height) + 115px)}
  .cell input::placeholder{color:var(--muted)}
  .cell input:focus::placeholder{color:transparent}
  .matrix.tab .cell:is(.active,.filled) input[type=text]{background:var(--panel);border-color:var(--line)}
  .matrix.tab .cell:is(.selected,:focus-within,:hover) input[type=text]{background:var(--panel);border-color:var(--accent);outline:1px solid var(--accent)}
  @media(pointer:coarse){.matrix.tab .cell input[type=text],.tab .beat{height:40px}}
</style>
