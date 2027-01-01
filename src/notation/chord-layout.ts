// Both alphaTab's worker and main thread import this adapter as their core.
// Only the visual labels change. Chord IDs still belong to every written beat.
import {Environment,NotationElement,type model} from '@coderline/alphatab';
export * from '@coderline/alphatab';

// alphaTab 1.10 exposes effect bands on its renderer factories at runtime.
// Keep the internal interface here and exercise it against the built renderer.
type Label={x:number;y:number;width:number;font?:{size:number};beat:model.Beat};
type Band={glyphs:Label[];height:number;originalHeight:number};
type Effect={
  notationElement:NotationElement;
  shouldCreateGlyph:(renderer:unknown,beat:model.Beat)=>boolean;
  finalizeBand?:(band:Band)=>void;
};

function stackNames(band:Band){
  const {glyphs,originalHeight}=band;
  const first=glyphs[0];
  if(!first?.font||first.beat.voice.bar.staff.track.score.stylesheet.globalDisplayChordDiagramsInScore)return;
  // Use the final note positions, including any compression on a small screen.
  // Row zero is closest to the strings. Recompute from scratch on each resize.
  const ends:number[]=[];
  // The font's measured cap height excludes descenders and the SVG line box.
  const step=Math.ceil(Math.max(originalHeight,first.font.size)*1.35);
  for(const label of glyphs){
    const left=label.x-label.width/2;
    let row=0;
    while(row<ends.length&&left<ends[row]+5)row++;
    ends[row]=label.x+label.width/2;
    label.y=-row*step;
  }
  const extra=(ends.length-1)*step;
  for(const label of glyphs)label.y+=extra;
  band.height=originalHeight+extra;
}

const {defaultRenderers}=Environment as unknown as {defaultRenderers:{effectBands:{effect:Effect}[]}[]};
const chords=defaultRenderers.flatMap(r=>r.effectBands).find(b=>b.effect.notationElement===NotationElement.EffectChordNames)?.effect;
if(chords){
  const visible=chords.shouldCreateGlyph;
  chords.shouldCreateGlyph=(renderer,beat)=>{
    if(!visible(renderer,beat))return false;
    // Keep repeated cues in guided exercises and all inline chord diagrams.
    if(beat.chordId?.startsWith('lesson:')||beat.voice.bar.staff.track.score.stylesheet.globalDisplayChordDiagramsInScore)return true;
    const previous=beat.voice.beats[beat.index-1];
    return !previous||previous.isRest||previous.chord?.name!==beat.chord?.name;
  };
  chords.finalizeBand=stackNames;
}
