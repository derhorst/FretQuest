import {read,save} from './storage.ts';
import {dayKey} from './daily-goals.ts';
import {blockCount,type Block} from './training.ts';

const storageId='setlist';
export const checklistKey='fq.'+storageId;
const selectionKey='Fretted.selection';
type Done=(Block|null)[];
type Selection={day:string;pos:number;block:Block};

function valid(block:Block){
  return block && typeof block.name==='string' && typeof block.label==='string' &&
    typeof block.href==='string' && /^(learn|ear|practice|chords)\.html\?/.test(block.href) &&
    Number.isFinite(block.seconds) && block.seconds>0;
}

// Keep the actual exercise checked, even if finishing it changes the recommendation.
// This checklist is independent of performance, measured minutes and XP.
export function readChecklist(today=dayKey()):Done{
  const saved=read<{day:string;done:Done}|null>(storageId,null);
  if(saved?.day===today && Array.isArray(saved.done) && saved.done.length===blockCount){
    return saved.done.map(b=>b&&valid(b)?b:null);
  }
  return Array(blockCount).fill(null);
}

export function updateChecklist(done:Done,blocks:Block[],checked:boolean,pos?:number){
  const next=done.map((prior,i)=>pos!==undefined&&pos!==i ? prior : checked ? prior??blocks[i] : null);
  return {done:next,saved:save(storageId,{day:dayKey(),done:next})};
}

export function completeBlock(block:Block,pos:number){
  const done=readChecklist();
  if(!valid(block)||!Number.isInteger(pos)||pos<0||pos>=blockCount)return;
  done[pos]=block;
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
