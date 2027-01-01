import {prefs} from '../progress/profile.ts';
import {tr} from '../i18n/i18n.ts';
import {stringLabel} from './string-label.ts';
import { fingering, fingerNames, fingerSymbol, handPosition, type GripNote } from './fingering.ts';
import { noteName, type Fretboard } from 'fretted';
import type { ScoreTarget } from '../notation/score.ts';
import { $ } from './dom.ts';

/** The treble string is at the top, as in tablature. */

export function drawGrip(svg:Element, positions:readonly GripNote[], board:Fretboard, nearby:number[] = [], flagged:readonly number[]=[], activeString?:number) {
  const fingers=fingering(positions,positions.length===1 ? handPosition(positions[0].fret,nearby) : undefined);
  const pressed=positions.map(p=>p.fret).filter(f=>f>0);
  const first=Math.max(...pressed)>4?Math.min(...pressed):1;
  const columns=Math.max(4,Math.max(first,...pressed)-first+1);
  const step=Math.min(82,280/columns);
  const left=65, right=left+columns*step, top=43, bottom=top+(board.strings-1)*34;
  const width=right+46, height=bottom+24;
  const xFor=(fret:number)=>fret===0?left-19:left+(fret-first+.5)*step;
  const yFor=(string:number)=>bottom-34*string;
  svg.replaceChildren();
  svg.setAttribute('viewBox','0 0 '+width+' '+height);
  function draw(tag:string,attrs:Record<string,string|number>,text='') {
    const node=document.createElementNS('http://www.w3.org/2000/svg',tag);
    for(const [key,value] of Object.entries(attrs)) node.setAttribute(key,String(value));
    node.textContent=text;
    svg.append(node);
  }
  const legend:string[]=[];
  draw('rect',{x:left,y:top-13,width:right-left,height:bottom-top+26,rx:5,fill:'#30251e'});
  for(let col=0;col<=columns;col++){
    const x=left+col*step;
    draw('line',{x1:x,y1:top-13,x2:x,y2:bottom+13,stroke:'#988978','stroke-width':!col && first===1?5:1.6});
    if(col<columns)draw('text',{x:xFor(first+col),y:15,fill:'var(--muted)'},String(first+col));
  }
  board.openNotes().forEach((open,i)=>{
    const y=yFor(i);
    const pos=positions.find(p=>p.string===i);
    if(activeString===i)draw('rect',{x:2,y:y-15,width:width-4,height:30,rx:6,fill:'#428cf533',stroke:'var(--blue)','stroke-width':2});
    draw('text',{x:17,y},stringLabel(open,i,board.strings));
    draw('line',{x1:left,y1:y,x2:right,y2:y,stroke:'#d4c6b7','stroke-width':1+2*(board.strings-1-i)/board.strings});
    if(!pos)draw('text',{x:xFor(0),y,fill:'var(--muted)','font-size':21},'×');
    if(!pos)return;
    const finger=fingers.get(i);
    const cx=xFor(pos.fret);
    if(flagged.includes(i))draw('circle',{cx,cy:y,r:16,fill:'none',stroke:'#ff617d','stroke-width':3});
    if(!pos.fret)draw('text',{x:cx,y,fill:'var(--good)','font-size':23},'○');
    else {
      const fill=finger===undefined?'var(--muted)':'var(--finger-'+finger+', var(--muted))';
      draw('circle',{cx,cy:y,r:13,fill});
      if(prefs.fingers)draw('text',{x:cx,y,fill:'#0c1020','font-weight':800},finger===undefined?'?':fingerSymbol(finger));
    }
    const name=stringLabel(open+pos.fret,i,board.strings,pos.fret);
    draw('text',{x:right+23,y,fill:'var(--good)'},name);
    const detail=pos.fret===0?tr('open'):tr('Fret ')+pos.fret+' · '+(finger===undefined?tr('Finger unspecified'):
      fingerNames[finger]+(pos.finger===undefined?tr(' (suggested)'):' (GP)'));
    legend.push(tr('string ')+(board.strings-i)+' · '+name+' · '+detail);
  });
  return {legend, pressed, barre:new Set(fingers.values()).size<fingers.size};
}

export function showGrip(target:ScoreTarget, board:Fretboard, nearby:number[]) {
  const {legend,pressed,barre}=drawGrip($('gripDiagram'),target.grip ?? target.positions ?? [],board,nearby);
  $('gripTitle').textContent=target.chord ?? target.notes.map((n,i)=>{
    const pos=target.positions?.[i];
    return pos?stringLabel(n,pos.string,board.strings,pos.fret):noteName(n,{octave:false});
  }).join(' ');
  $('gripNotes').textContent=legend.join('\n');
  $('fingerLegend').hidden=!pressed.length;
  $('gripInfo').textContent=[
    barre ? tr('Same finger on several strings means a barre.') : '',
    board.uniformCapo ? tr('Capo at fret ')+board.uniformCapo+tr('. Count frets from the capo.') : '',
    target.legato ? tr('Tied note. Let it ring without picking again.') : ''
  ].filter(Boolean).join(' ');
  $<HTMLDialogElement>('grip').showModal();
}
