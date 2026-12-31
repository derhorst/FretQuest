import {prefs} from '../progress/profile.ts';
import {tr,translateMarkup} from '../i18n/i18n.ts';
import {scaleFinger} from '../course/major-course.ts';
import {fingerNames} from '../shared/fingering.ts';
import {stringLabel} from '../shared/string-label.ts';
import {roots} from './scales.ts';

// Standard tuning, from the thickest to the thinnest string.
const open=[40,45,50,55,59,64];
const label=(pc:number)=>roots[pc].split(' ')[0];
export function pattern(steps:string[],tonic?:number){
  const points=steps.filter(s=>/^[1-6]\d{1,2}$/.test(s)).map(s=>{
    const string=6-Number(s[0]),fret=Number(s.slice(1));
    return {string,fret,pc:(open[string]+fret)%12};
  });
  const root=tonic??points[0].pc;
  const notes=new Set(points.map(p=>p.pc));
  const frets=points.map(p=>p.fret);
  const low=Math.min(...frets),high=Math.max(...frets);
  const pressed=frets.filter(f=>f>0);
  const cells=[];
  for(let string=5;string>=0;string--){
    for(let fret=low;fret<=high;fret++){
      const pc=(open[string]+fret)%12;
      const sameString=points.filter(p=>p.string===string && p.fret>0).map(p=>p.fret);
      // Large spans indicate a change of position. Use the local hand position.
      const local=high-low>4 && sameString.length?sameString:pressed;
      const finger=fret===0 ? 0 : scaleFinger(fret,local.length?local:[1],sameString.length?sameString:[fret]);
      cells.push({string,fret,pc,finger,root:pc===root,inScale:notes.has(pc),
        used:points.some(p=>p.string===string&&p.fret===fret)});
    }
  }
  return {low,high,root,cells};
}

export function drawPattern(host:HTMLElement,steps:string[],tonic?:number){
  const {low,high,root,cells}=pattern(steps,tonic);
  host.replaceChildren();
  const grid=document.createElement('div');
  grid.className='patternGrid';
  const first=Math.max(1,low);
  grid.style.gridTemplateColumns=(low===0?'5.8em':'3.2em')+
    (high>=first?' repeat('+(high-first+1)+',minmax(0,1fr))':'');
  function add(text:string,style:string){
    const el=document.createElement('span');
    el.className=style;el.textContent=text;grid.append(el);return el;
  }
  add(tr('Fret'),'');
  for(let f=first;f<=high;f++)add(String(f),'');
  let caption:HTMLElement;
  for(const c of cells){
    const string=6-c.string;
    if(c.fret===low)caption=add(string+' · '+stringLabel(open[c.string],c.string,open.length),low===0?'openLabel':'');
    const slot=c.fret===0?caption!:add('',c.fret===1?'wire nut':'wire');
    slot.style.setProperty('--weight',(.65+string*.32)+'px');
    if(!c.inScale)continue;
    const dot=document.createElement('b');
    dot.className=(c.root?'tonic ':'')+(c.used?'used':'');
    dot.dataset.position=c.string+'-'+c.fret;
    const name=c.fret?label(c.pc):stringLabel(open[c.string],c.string,open.length);
    dot.style.setProperty('--finger',c.finger?'var(--finger-'+c.finger+')':'#e0e7f2');
    dot.dataset.finger=String(c.finger);
    const interval=['1','♭2','2','♭3','3','4','♭5','5','♭6','6','♭7','7'][(c.pc-root+12)%12];
    const text=prefs.labels==='intervals'?interval:prefs.labels==='fingers'&&prefs.fingers?'':name;
    dot.textContent=c.fret?(text+(prefs.fingers?' '+c.finger:'')).trim():'○';
    dot.title=tr('string ')+string+(c.fret?tr(' · Fret ')+c.fret:'')+(c.root?tr(' · Root note'):'');
    dot.title+=' · '+name+' · '+(c.finger?fingerNames[c.finger]:tr('Open string'));
    dot.setAttribute('aria-label',dot.title);
    slot.append(dot);
  }
  const key=document.createElement('p');
  key.className='patternKey';
  const base=document.createElement('strong');
  base.textContent=tr('▣ Root note ')+label(root);
  key.append(base);
  if(cells.some(c=>c.inScale&&!c.used))key.append(tr('　Faded = other scale notes'));
  const legend=document.createElement('span');
  legend.className='patternLive';legend.hidden=true;
  legend.innerHTML='<b>● Now</b>　<b>● Next</b>　';
  translateMarkup(legend);
  key.prepend(legend);
  const fingers=document.createElement('div');
  fingers.className='patternFingers';
  for(let i=1;i<=4;i++){
    const item=document.createElement('span');
    item.className='fingerKey';
    const number=document.createElement('b');
    number.dataset.finger=number.textContent=String(i);
    item.append(number,fingerNames[i]);
    fingers.append(item);
  }
  if(!low)fingers.append(tr(' ○ Open string'));
  host.append(grid,key,fingers);
  return cells.filter(c=>c.used);
}

type Position={string:number;fret:number};
export function markPattern(host:HTMLElement,current:readonly Position[]=[],next:readonly Position[]=[]){
  const legend=host.querySelector<HTMLElement>('.patternLive');
  if(!legend)return;
  legend.hidden=!current.length;
  const keys=(positions:readonly Position[])=>new Set(positions.map(p=>p.string+'-'+p.fret));
  const now=keys(current),after=keys(next);
  for(const dot of host.querySelectorAll<HTMLElement>('[data-position]')){
    const key=dot.dataset.position!;
    const a=now.has(key),b=after.has(key);
    dot.classList.toggle('now',a);
    dot.classList.toggle('after',b);
    dot.setAttribute('aria-label',dot.title+(a?tr(' · Now'):'')+(b?tr(' · Next'):''));
  }
}
