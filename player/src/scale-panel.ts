import {tr} from './i18n.ts';
import {drawPattern} from './pattern.ts';
import { $ } from './dom.ts';
import { renderGrid, type Variant } from './scale-grid.ts';
import { roots, scales, scalePattern, scaleId, scaleTex } from './scales.ts';

export const bpmInput = (id:string) => $<HTMLInputElement>(id);
export const startBpm = () => bpmInput('scaleBpm').valueAsNumber;
export const goalBpm = () => bpmInput('scaleGoal').valueAsNumber;

interface Selection {
  exercise: string;
  tex: string;
  fromGrid: boolean;
}

export function mountScales(load:(selection:Selection)=>void, pause:()=>void) {
  document.title=tr('FretQuest – Tonleitern');
  document.body.classList.add('scales');
  const controls=$('scaleOptions');
  controls.hidden=false;
  const select=(id:string)=>$<HTMLSelectElement>(id);
  roots.forEach((root,i)=>select('rootNote').add(new Option(root,String(i))));
  for(const name of scales.keys()) select('scaleName').add(new Option(tr(name),name));
  const part=$<HTMLInputElement>('partEnabled');
  let fullDirection=select('direction').value;
  const first=select('partFirst'), last=select('partLast');
  const records=$<HTMLDialogElement>('records');
  const exact=$<HTMLInputElement>('exactVariant');
  $('parts').hidden=false;
  function variant():Variant {
    return {octaves:Number(select('octaves').value),direction:select('direction').value,
      segment:part.checked ? {first:Number(first.value),last:Number(last.value),passes:Number(select('passes').value)} : undefined};
  }
  function updateRange(){
    const count=scales.get(select('scaleName').value)!.length*Number(select('octaves').value)+1;
    const low=Math.min(Number(first.value)||1,count-1);
    const high=Math.min(Math.max(low+1,Number(last.value)||4),count);
    first.replaceChildren(...Array.from({length:count-1},(_,i)=>new Option(String(i+1))));
    last.replaceChildren(...Array.from({length:count-low},(_,i)=>new Option(String(low+i+1))));
    first.value=String(low);
    last.value=String(high);
    $('partFields').hidden=!part.checked;
  }
  const refresh=(fromGrid=false)=>{

    updateRange();
    for(const input of controls.querySelectorAll('input')){
      const value = Number.isFinite(input.valueAsNumber) ? Math.round(input.valueAsNumber) : Number(input.defaultValue);
      input.value = String(Math.max(Number(input.min), Math.min(Number(input.max),value)));
    }
    if(goalBpm()<startBpm()) bpmInput('scaleGoal').value=String(startBpm());
    const [root,name,octaves,direction,bpm]=['rootNote','scaleName','octaves','direction','scaleBpm'].map(id=>select(id).value);
    const segment=variant().segment;
    drawPattern($('scalePattern'),scalePattern(Number(root),name,Number(octaves)));
    $<HTMLDetailsElement>('patternPanel').open=true;
    const exercise=scaleId(Number(root),name,Number(octaves),direction,segment);
    const tex=scaleTex(Number(root),name,Number(octaves),direction,Number(bpm),segment);
    const degrees=segment ? ' · '+segment.first+'–'+segment.last+' × '+segment.passes : '';
    $('exerciseName').textContent=roots[Number(root)]+' · '+tr(name)+' · '+octaves+tr(' Okt. ')+select('direction').selectedOptions[0].text+degrees;
    load({exercise,tex,fromGrid});
  };
  function drawGrid(){
    try {
      $('recordsHint').textContent=renderGrid($('matrix'),variant(),exact.checked,(root,name,v)=>{
        records.close();
        select('rootNote').value=String(root);
        select('scaleName').value=name;
        select('octaves').value=String(v.octaves);
        select('direction').value=v.direction;
        part.checked=!!v.segment;
        refresh(true);
      });
    } catch {
      $('matrix').textContent=tr('Bestwerte sind in diesem Browser nicht verfügbar.');
    }
  }
  $('openRecords').onclick=()=>{
    pause();
    exact.checked=part.checked;
    drawGrid();
    records.showModal();
  };
  exact.onchange=drawGrid;
  controls.addEventListener('change',()=>refresh());
  $('parts').addEventListener('change',event=>{
    if(event.target===part){
      if(part.checked) fullDirection=select('direction').value;
      select('direction').value=part.checked ? 'both' : fullDirection;
    }
    refresh();
  });
  refresh();
  if(location.hash==="#records") $("openRecords").click();
}
