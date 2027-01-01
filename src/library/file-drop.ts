import {tr} from '../i18n/i18n.ts';
import {scoreExtensions} from '../notation/import-score.ts';
import { $ } from '../shared/dom.ts';

export function splitFiles(files: FileList | File[]) {
  let score: File | undefined, audio: File | undefined;
  for (const file of Array.from(files)) {
    if (scoreExtensions.split(',').some(ext=>file.name.toLowerCase().endsWith(ext))) {
      if (score) throw Error(tr('Drop only one score at a time.'));
      score=file;
    } else if (/\.(mp3|ogg|oga|flac|wav|opus|m4a|aac|webm)$/i.test(file.name) || file.type.startsWith('audio/')) {
      if (audio) throw Error(tr('Drop only one recording at a time.'));
      audio=file;
    } else throw Error(tr('Unknown file format · ')+file.name);
  }
  if (!score && !audio) throw Error(tr('Please place a file instead of a folder.'));
  return {score,audio};
}

export function mountDrop(open?:(score?:File,audio?:File)=>Promise<void>,batch?:(files:File[])=>void){
  const events=new AbortController();
  const options={signal:events.signal};
  function reset(){document.body.classList.remove('fileHover');}
  window.addEventListener('dragover',event=>{
    if(!event.dataTransfer?.types.includes('Files'))return;
    event.preventDefault();
    event.dataTransfer.dropEffect='copy';
    document.body.dataset.dropLabel=tr('Drop your score and recording here, together or separately');
    document.body.classList.add('fileHover');
  },options);
  window.addEventListener('dragleave',event=>{if(!event.relatedTarget)reset();},options);
  window.addEventListener('dragend',reset,options);
  window.addEventListener('drop',async event=>{
    reset();
    if(!event.dataTransfer?.types.includes('Files'))return;
    event.preventDefault();
    if(document.querySelector('dialog[open]'))return;
    if(batch)return batch(Array.from(event.dataTransfer.files));
    const status=$('message');
    try{
      const {score,audio}=splitFiles(event.dataTransfer.files);
      status.textContent='';
      await open?.(score,audio);
    }catch(error){status.textContent=error instanceof Error?error.message:tr('Files could not be opened.');}
  },options);
  return ()=>events.abort();
}
