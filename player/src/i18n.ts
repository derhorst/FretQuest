import {german} from './german.ts';

export const languageKey = 'guitar-detect.language';
export function readLanguage(storage: Pick<Storage,'getItem'>): 'de'|'en' {
  return storage.getItem(languageKey)==='de' ? 'de' : 'en';
}
function currentLanguage() {
  // Keep source messages in workers and Node. Translate worker messages in the UI.
  if(typeof document==="undefined") return 'en';
  try { return readLanguage(localStorage); } catch { return 'en'; }
}
export const language=currentLanguage();

export function tr(source:string, locale:'en'|'de'=language):string {
  if(locale==='en') return source;
  const key=source.trim();
  if(!Object.hasOwn(german,key)) return source;
  return source.replace(key,()=>german[key]);
}

// Run once on authored templates, before song titles or user input are inserted.
export function translateMarkup(root:Element) {
  if(language==='en') return;
  const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
  while(walker.nextNode()){
    const node=walker.currentNode as Text;
    if(!node.parentElement?.closest('style,script,textarea,[translate="no"]')) node.data=tr(node.data);
  }
  for(const attr of ['title','placeholder','aria-label','alt']){
    root.querySelectorAll('['+attr+']').forEach(el=>el.setAttribute(attr,tr(el.getAttribute(attr)!)));
  }
}
