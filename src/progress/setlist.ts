import {read,save} from './storage.ts';
import {dayKey} from './daily-goals.ts';
import {get,writable} from 'svelte/store';
import {currentSession,nextBlock,runSession,saveSession,sessionKey,planSteps,validBlock,type Session,type Block,type Slot} from './training.ts';

const storageId='setlist';
export const checklistKey='fq.'+storageId;
const selectionKey='Fretted.selection';
type Done=(Block|null)[];
type Selection={day:string;pos:number;block:Block};

// Preserve the original five storage positions. Extra activities have their
// own slots, independent of which row is currently displayed or timed.
const original=planSteps(15).map(step=>step.slot);
const slots:Slot[]=[...original,'technique','rhythm'];
const slotIndex=(block:Block,pos:number)=>block.slot===undefined?pos:slots.indexOf(block.slot);

export function checkedBlock(done:Done,slot:Slot,seconds:number){
  const prior=done[slots.indexOf(slot)];
  // One finished chord pair does not complete a longer series.
  return slot==='chords'&&prior&&prior.seconds<seconds?null:prior;
}

// Keep the actual exercise checked, even if finishing it changes the recommendation.
// This checklist is independent of performance, measured minutes and XP.
export function readChecklist(today=dayKey()):Done{
  const saved=read<{day:string;done:Done}|null>(storageId,null);
  if(saved?.day===today && Array.isArray(saved.done) && saved.done.length>=original.length && saved.done.length<=slots.length){
    return saved.done.map((b,i)=>b&&validBlock(b)&&slotIndex(b,i)===i?b:null);
  }
  return Array(original.length).fill(null);
}

export function updateChecklist(done:Done,blocks:Block[],checked:boolean,pos?:number){
  const next=done.slice();
  blocks.forEach((block,i)=>{
    if(pos!==undefined&&pos!==i)return;
    const key=slotIndex(block,i);
    if(key<0||key>=slots.length)return;
    const prior=block.slot?checkedBlock(done,block.slot,block.seconds):done[key];
    next[key]=checked ? prior??block : null;
  });
  return {done:next,saved:save(storageId,{day:dayKey(),done:next})};
}

export function completeBlock(block:Block,pos:number){
  const done=readChecklist();
  if(!validBlock(block)||!Number.isInteger(pos)||pos<0||pos>=slots.length)return;
  const key=slotIndex(block,pos);
  if(key<0)return;
  if(block.slot==='chords'&&checkedBlock(done,block.slot,block.seconds))return;
  done[key]=block;
  save(storageId,{day:dayKey(),done});
}

// A single launch is local to this tab. The same lesson may be offered in two
// slots, so a URL alone cannot tell which one the player chose.
export function selectBlock(block?:Block,pos?:number){
  try {
    if(block)sessionStorage.setItem(selectionKey,JSON.stringify({day:dayKey(),block,pos}));
    else sessionStorage.removeItem(selectionKey);
  } catch {}
}

function selectionFor(href:string){
  try {
    const selected:Selection=JSON.parse(sessionStorage.getItem(selectionKey)??'null');
    if(selected?.day===dayKey() && selected.block.href===href && validBlock(selected.block))return selected;
  } catch {}
}

// Keep the destination available on the result screen after consuming a single
// selection. A tapped row takes priority over a resumable timer for the same URL.
type Item={block:Block;session?:Session};
export const activeSetlist=writable<Item|undefined>();
export const setlistHome='./#setlist';
export function enterSetlist(href:string){
  const selection=selectionFor(href);
  const session=selection?undefined:currentSession(href);
  activeSetlist.set(selection?{block:selection.block}:session?{block:session.blocks[session.pos],session}:undefined);
}

export function updateSession(session:Session){
  saveSession(session);
  activeSetlist.set({block:session.blocks[session.pos],session});
}

function completeTimedBlock(session:Session){
  completeBlock(session.blocks[session.pos],session.pos);
  updateSession({...session,completed:true});
  if(session.finished+1===session.blocks.length)save('sessions',read('sessions',0)+1);
}

export function finishSelection(href:string){
  const session=get(activeSetlist)?.session;
  if(session){
    if(session.blocks[session.pos].href===href&&!session.completed)completeTimedBlock(session);
    return;
  }
  const selected=selectionFor(href);
  if(selected){
    completeBlock(selected.block,selected.pos);
    selectBlock();
  }
}

export function tickSession(){
  const session=get(activeSetlist)?.session;
  if(!session||session.paused||!session.left)return;
  const next={...session,left:Math.max(0,session.left-1)};
  if(!next.left&&!next.completed)completeTimedBlock(next);
  else updateSession(next);
}

export function endSetlist(){
  if(get(activeSetlist)?.session)sessionStorage.removeItem(sessionKey);
  selectBlock();
  activeSetlist.set(undefined);
}

// Only a deliberate action (button or strum) changes the page.
export function advanceSetlist(){
  const item=get(activeSetlist);
  if(!item)return;
  const session=item.session;
  const next=session&&nextBlock(session,!!session.completed);
  if(next){
    // Stop the old clock before a slow page load can overwrite the next block.
    activeSetlist.set(undefined);
    runSession(next);
  }else {
    endSetlist();
    location.assign(setlistHome);
  }
}
