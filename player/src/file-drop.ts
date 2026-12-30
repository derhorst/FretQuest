import {tr} from './i18n.ts';
import {scoreExtensions} from './import-score.ts';
import { $ } from './dom.ts';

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

function assignFile(id:string,file:File){
  const transfer=new DataTransfer();
  transfer.items.add(file);
  $<HTMLInputElement>(id).files=transfer.files;
}

export function mountDrop(open:(score?:File,audio?:File)=>Promise<void>){
  const form=$<HTMLDialogElement>('songEditor'), library=$<HTMLDialogElement>('library');
  let highlight:HTMLElement|undefined;
  function reset(){
    highlight?.classList.remove('fileHover');
    highlight=undefined;
  }
  window.addEventListener('dragover',event=>{
    if(!event.dataTransfer?.types.includes('Files')) return;
    event.preventDefault();
    event.dataTransfer.dropEffect='copy';
    highlight=form.open?form:library.open?library:document.body;
    highlight.dataset.dropLabel=tr('Drop your score and recording here, together or separately');
    highlight.classList.add('fileHover');
  });
  window.addEventListener('dragleave',event=>{if(!event.relatedTarget) reset();});
  window.addEventListener('dragend',reset);
  window.addEventListener('drop',async event=>{
    reset();
    if(!event.dataTransfer?.types.includes('Files')) return;
    event.preventDefault();
    const status=form.open?$('songError'):library.open?$('dropError'):$('message');
    try {
      if(document.querySelector('dialog[open]:not(#library):not(#songEditor)')) return;
      const {score,audio}=splitFiles(event.dataTransfer.files);
      status.textContent='';
      if(!library.open && !form.open) return await open(score,audio);
      if(!form.open) $('addSong').click();
      if($('songFiles').hidden) throw Error(tr('To import, please select “Add song”.'));
      if(score) assignFile('newGP',score);
      if(audio) {
        assignFile('newAudio',audio);
        $<HTMLInputElement>('newVideo').value='';
      }
      $(score?'newGP':'newAudio').dispatchEvent(new Event('change',{bubbles:true}));
    } catch(error) {
      status.textContent=error instanceof Error?error.message:tr('Files could not be opened.');
    }
  });
}
