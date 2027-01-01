import type {AlphaTabApi,model} from '@coderline/alphatab';
import type {TempoResult} from 'fretted';
import type {ScoreTarget} from './score.ts';
import {tr} from '../i18n/i18n.ts';
import {$} from '../shared/dom.ts';
import {followStaff,sheetScrollTop,staffRange,tabCursorBounds} from '../playback/practice-notation.ts';

type Beat=model.Beat;
export type TimingMark={result:TempoResult;offset?:number};

export function placeCursor(api:AlphaTabApi,beat:Beat|null|undefined,scroll:boolean,scalePage:boolean,video:boolean){
  const cursor = $('cursor');
  const bounds = beat ? api.boundsLookup?.findBeat(beat) : null;
  if (!bounds) {
    cursor.hidden = true;
    return;
  }
  const {x,y,w,h} = tabCursorBounds(bounds);
  cursor.hidden = false;
  cursor.style.left = `${x}px`;
  cursor.style.top = `${y}px`;
  cursor.style.width = `${w}px`;
  cursor.style.height = `${h}px`;
  if(scroll && scalePage){
    const bar = bounds.barBounds.masterBarBounds.visualBounds;
    followStaff($('wrap').parentElement!,bar.y,bar.h);
  }else if (scroll && video) {
    const wrap=$('wrap'),sheet=wrap.parentElement!;
    if(!sheet.clientHeight)return;
    const range=staffRange(bounds.barBounds.masterBarBounds,sheet.clientHeight);
    const top=sheetScrollTop(sheet.scrollTop,sheet.clientHeight,wrap.offsetTop,range);
    if(top!==sheet.scrollTop)sheet.scrollTop=top;
    // On short screens the controls can leave less than a full line of paper.
    // Scroll the page only when the line itself is still outside the window.
    if(document.body.classList.contains('compactVideo')){
      const bottom=wrap.getBoundingClientRect().top+range.bottom;
      if(bottom>window.innerHeight)window.scrollBy(0,Math.ceil(bottom-window.innerHeight));
    }
  } else if (scroll) {
    const box = cursor.getBoundingClientRect();
    if (box.top < 260 || box.bottom > window.innerHeight - 80) cursor.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }
}

/** A coloured dot under every note that has been judged in the tempo mode. */
const dots = new Map<Beat,HTMLButtonElement>();
export function drawMarks(api:AlphaTabApi,played:ScoreTarget[],marks:ReadonlyMap<number,TimingMark>,changed?:number){
  const layer = $('marks');
  if (changed === undefined) {
    dots.clear();
    layer.replaceChildren();
  }
  // With repeats a beat is played more than once; the latest pass is shown.
  const byBeat = new Map<Beat, TimingMark>();
  if (changed !== undefined) byBeat.set(played[changed].data, marks.get(changed)!);
  else for (const [index, result] of marks) byBeat.set(played[index].data, result);
  const width = $('wrap').clientWidth;
  for (const [beat, {result,offset}] of byBeat) {
    const bounds = api.boundsLookup?.findBeat(beat);
    if (!bounds) continue;
    const bar = bounds.barBounds.masterBarBounds.visualBounds;
    const dot = document.createElement('button');
    dot.type='button';
    const ms=offset===undefined?null:Math.round(offset*1000);
    const timing=ms===null?tr('Skipped'):ms===0?tr('0 ms · exactly on time'):
      Math.abs(ms)+' ms '+(ms<0?tr('early'):tr('late'));
    dot.dataset.hint=(result==='wrong'?tr('Wrong · '):'')+timing;
    dot.setAttribute('aria-label',dot.dataset.hint);
    dot.className = `mark ${result}`;
    const x=bounds.visualBounds.x+bounds.visualBounds.w/2;
    if(x<100) dot.style.setProperty('--shift','0%');
    else if(x>width-100) dot.style.setProperty('--shift','-100%');
    dot.style.left = `${x - 5}px`;
    dot.style.top = `${bar.y + bar.h + 2}px`;
    dots.get(beat)?.remove();
    dots.set(beat,dot);
    layer.append(dot);
  }
}
