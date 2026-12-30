import {tr} from './i18n.ts';
import * as at from '@coderline/alphatab';
import {arrangements} from './psarc.ts';

const value=(node:Element,key:string,fallback=-1)=>{
  const raw=node.getAttribute(key);
  return raw!==null && Number.isFinite(Number(raw))?Number(raw):fallback;
};
const pitch=(n:number)=>['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'][n%12]+(Math.floor(n/12)-1);
type Hit={time:number;end:number;shape:Map<number,number>};
function read(text:string){
  if(/<!DOCTYPE/i.test(text)) throw Error(tr('Rocksmith: Unerwarteter XML-Dokumenttyp.'));
  const root=new DOMParser().parseFromString(text,'application/xml').documentElement;
  const field=(name:string)=>root.querySelector(name)?.textContent?.trim()??'';
  const name=field('arrangement');
  const tuning=root.querySelector('tuning');
  if(root.localName!=='song' || !tuning || /vocal/i.test(name)) return;
  const open=(/bass/i.test(name)?[28,33,38,43]:[40,45,50,55,59,64]).map((v,i)=>v+value(tuning,'string'+i,0));
  const capo=Math.max(0,Number(field('capo')));
  if(!Number.isInteger(capo)||capo>24||open.some(n=>!Number.isInteger(n)||n<12||n>96)) throw Error(tr('Rocksmith: Ungültige Stimmung.'));
  const beats=Array.from(root.querySelectorAll('ebeats > ebeat'),e=>({time:value(e,'time'),measure:value(e,'measure')}));
  const chords=root.querySelectorAll('chordTemplates > chordTemplate');
  const phrases=root.querySelectorAll('phrases > phrase');
  const iterations=Array.from(root.querySelectorAll('phraseIterations > phraseIteration'),e=>({
    time:value(e,'time'),max:phrases[value(e,'phraseId')]?.getAttribute('maxDifficulty')
  }));
  const levels=Array.from(root.querySelectorAll('levels > level')).sort((a,b)=>value(b,'difficulty')-value(a,'difficulty'));
  const hits:Hit[]=[];
  for(const level of levels){
    const difficulty=value(level,'difficulty');
    let index=-1;
    const notes=Array.from(level.querySelectorAll('notes > note, chords > chord')).sort((a,b)=>value(a,'time')-value(b,'time'));
    for(const node of notes){
      const time=value(node,'time');
      while(index+1<iterations.length && iterations[index+1].time<=time+.0001) index++;
      const max=iterations[index]?.max;
      if(max!=null?difficulty!==Number(max):level!==levels[0]) continue;
      const shape=new Map<number,number>();
      let sustain=value(node,'sustain',0);
      function add(s:number,f:number){
        if(!Number.isInteger(s)||s<0||s>=open.length||!Number.isInteger(f)||f<0) return;
        const fret=f?f-capo:0;
        if(fret>=0 && fret<=24) shape.set(s,fret);
      }
      if(node.localName==='note') add(value(node,'string'),value(node,'fret'));
      else {
        const template=chords[value(node,'chordId')];
        if(template) open.forEach((_,i)=>add(i,value(template,'fret'+i)));
        for(const child of node.querySelectorAll('chordNote')){
          add(value(child,'string'),value(child,'fret'));
          sustain=Math.max(sustain,value(child,'sustain',0));
        }
      }
      if(shape.size && time>=0) hits.push({time,end:time+sustain,shape});
    }
  }
  if(!hits.length) return;
  return {title:field('title'),artist:field('artistName'),name,open,capo,beats,hits};
}

export async function rocksmith(bytes:Uint8Array,settings:at.Settings,archive:boolean){
  const files=archive?await arrangements(bytes):[new TextDecoder().decode(bytes)];
  const tracks=files.map(read).filter(t=>t!==undefined);
  if(!tracks.length) throw Error(tr('Rocksmith: Keine spielbare Gitarren- oder Bassspur gefunden.'));
  const {beats,title,artist}=tracks[0];
  if(beats.length<2 || beats.length>20000 || beats.some((b,i)=>i && b.time<=beats[i-1].time))
    throw Error(tr('Rocksmith: Ungültiges Taktraster.'));
  const step=beats.at(-1)!.time-beats.at(-2)!.time;
  const finish=Math.max(...tracks.map(t=>t.hits.reduce((m,h)=>Math.max(m,h.time),0)));
  while(beats.at(-1)!.time<=finish){
    if(beats.length>=20000) throw Error(tr('Rocksmith: Aufnahme zu lang.'));
    beats.push({time:beats.at(-1)!.time+step,measure:-1});
  }
  const unit=(time:number)=>{
    let lo=0,hi=beats.length;
    while(lo+1<hi){
      const mid=(lo+hi)>>1;
      if(beats[mid].time<=time) lo=mid; else hi=mid;
    }
    const span=lo+1<beats.length?beats[lo+1].time-beats[lo].time:step;
    return Math.max(0,Math.round((lo+(time-beats[lo].time)/span)*8));
  };
  const bars=[0];
  for(let i=1;i<beats.length;i++) if(beats[i].measure>=0 || i-bars.at(-1)!>=16) bars.push(i);
  if(bars.at(-1)!<beats.length-1) bars.push(beats.length-1);
  const parts=tracks.map((track,index)=>{
    const grid=new Map<number,Hit>();
    for(const hit of track.hits){
      const slot=Math.min(unit(hit.time),8*bars.at(-1)!-1);
      const prior=grid.get(slot);
      if(!prior) grid.set(slot,hit);
      else {
        for(const [s,f] of hit.shape) prior.shape.set(s,f);
        prior.end=Math.max(prior.end,hit.end);
      }
    }
    const tokens=['\\track "Part '+(index+1)+'" \\staff{tabs} \\tuning ('+track.open.map(pitch).reverse().join(' ')+')'];
    if(track.capo) tokens.push('\\capo '+track.capo);
    let tempo=0,held='',until=0;
    for(let i=1;i<bars.length;i++){
      const start=bars[i-1],stop=bars[i],length=stop-start;
      if(start) tokens.push('|');
      tokens.push('\\ts '+length+' 4');
      const bpm=Math.round(60*length/(beats[stop].time-beats[start].time));
      if(bpm<20 || bpm>400) throw Error(tr('Rocksmith: Tempo außerhalb des unterstützten Bereichs.'));
      if(!index && bpm!==tempo) tokens.push('\\tempo '+bpm);
      tempo=bpm;
      for(let j=start*8;j<stop*8;){
        const hit=grid.get(j);
        let token='r';
        if(hit){
          const tab=Array.from(hit.shape,([s,f])=>f+'.'+(track.open.length-s));
          token=tab.length>1?'('+tab.join(' ')+')':tab[0];
          held=token.replace(/\d+\./g,'-.');
          until=Math.max(j+1,unit(hit.end));
        }else if(j<until) token=held;
        let end=j<until?Math.min(until,stop*8):stop*8;
        for(let k=j+1;k<end;k++) if(grid.has(k)){end=k;break;}
        const units=2**Math.floor(Math.log2(Math.min(32,end-j)));
        tokens.push(token+'.'+32/units);
        j+=units;
      }
    }
    return tokens.join(' ');
  });
  const score=at.importer.ScoreLoader.loadScoreFromBytes(new TextEncoder().encode(parts.join('\n')),settings);
  score.title=title;
  score.artist=artist;
  tracks.forEach((t,i)=>score.tracks[i].name=t.name||'Rocksmith '+(i+1));
  return score;
}
