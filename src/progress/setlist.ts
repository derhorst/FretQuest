import {read,save} from './storage.ts';
import {dayKey} from './daily-goals.ts';
import {planSteps,validBlock,type Block,type Slot} from './training.ts';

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

export function finishSelection(href:string){
  try {
    const selected:Selection=JSON.parse(sessionStorage.getItem(selectionKey)??'null');
    if(selected?.day===dayKey() && selected.block.href===href){
      completeBlock(selected.block,selected.pos);
      selectBlock();
    }
  } catch {}
}
