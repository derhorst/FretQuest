import {read,save} from './storage.ts';
import {dayKey} from './daily-goals.ts';
import {get,writable} from 'svelte/store';
import {currentSession,nextBlock,runSession,saveSession,sessionKey,planSteps,validBlock,validPlan,type Session,type Block,type Slot} from './training.ts';

const storageId='setlist';
export const checklistKey='fq.'+storageId;
const selectionKey='Fretted.selection';
type Done=(Block|null)[];
type Selection={day:string;pos:number;block:Block;blocks?:Block[]};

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
export function selectBlock(block?:Block,pos?:number,blocks?:Block[]){
  try {
    if(block)sessionStorage.setItem(selectionKey,JSON.stringify({day:dayKey(),block,pos,blocks}));
    else sessionStorage.removeItem(selectionKey);
  } catch {}
}

function selectionFor(href:string){
  try {
    const selected:Selection=JSON.parse(sessionStorage.getItem(selectionKey)??'null');
    if(selected?.day!==dayKey()||!validBlock(selected.block)||selected.block.href!==href)return;
    const {blocks,pos,block}=selected;
    if(!Number.isInteger(pos)||pos<0||pos>=slots.length)return;
    if(blocks&&(!validPlan(blocks)||blocks[pos]?.href!==href||blocks[pos].slot!==block.slot))return;
    return selected;
  } catch {}
}

// Keep the destination available on the result screen after consuming a single
// selection. A tapped row takes priority over a resumable timer for the same URL.
type Item={block:Block;session?:Session;selection?:Selection;nextOpen?:Selection;complete?:boolean};
export const activeSetlist=writable<Item|undefined>();
export const setlistHome='./#setlist';
export function enterSetlist(href:string){
  const selection=selectionFor(href);
  if(selection)return activeSetlist.set(singleItem(selection));
  const session=currentSession(href);
  activeSetlist.set(session?{block:session.blocks[session.pos],session}:undefined);
}

// Keep the original suggestions, but use the latest checks, including other tabs.
// Start after the selected row and wrap once, without offering the current row again.
function singleItem(selection:Selection):Item{
  const {block,blocks,pos,day}=selection;
  if(!blocks||day!==dayKey())return {block};
  const done=readChecklist();
  const checked=blocks.map(({slot,seconds},i)=>slot?checkedBlock(done,slot,seconds):done[i]);
  for(let offset=1;offset<blocks.length;offset++){
    const i=(pos+offset)%blocks.length;
    if(!checked[i])return {block,selection,nextOpen:{day,blocks,pos:i,block:blocks[i]}};
  }
  return {block,selection,complete:!!checked[pos]};
}

export function refreshSelection(){
  const item=get(activeSetlist);
  if(item?.selection)activeSetlist.set(singleItem(item.selection));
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
    refreshSelection();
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
  const open=item.nextOpen;
  if(open&&open.day===dayKey()){
    selectBlock(open.block,open.pos,open.blocks);
    location.assign(open.block.href);
    return;
  }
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
