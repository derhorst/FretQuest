import type * as AlphaTab from '@coderline/alphatab';

// Beat bounds span the strings, unlike the master bar which also includes
// chord names and headings. Leave just enough room for the outer fret digits.
export function tabCursorBounds({onNotesX,visualBounds:{y,w,h}}:AlphaTab.rendering.BeatBounds){
  const width=Math.max(w,14);
  const padding=Math.min(5,h/10);
  return {x:onNotesX-width/2,y:y-padding,w:width,h:h+2*padding};
}

export function chordLabels(at:typeof AlphaTab){
  return {
    effectBandPaddingBottom:9,
    resources:{elementFonts:new Map([[at.NotationElement.EffectChordNames,'bold 15px Arial, sans-serif']])}
  };
}

// Leave room for the beat cursor and the timing dots below the tab.
export function compactNotation(at:typeof AlphaTab,narrow=false){
  const element=at.NotationElement;
  return {
    display:{
      ...chordLabels(at),
      staveProfile:at.StaveProfile.Tab,scale:narrow ? .65 : .76,padding:[8,5,8,7],
      firstSystemPaddingTop:2,lastSystemPaddingBottom:12,
      systemPaddingTop:4,systemPaddingBottom:10,
      firstNotationStaffPaddingTop:3,lastNotationStaffPaddingBottom:3
    },
    notation:{
      rhythmMode:at.TabRhythmMode.ShowWithBars,
      elements:new Map([element.ScoreTitle,element.ScoreArtist,element.GuitarTuning,element.TrackNames,
        element.ChordDiagrams,element.EffectTempo].map(key=>[key,false] as const))
    }
  };
}

export function followStaff(view:HTMLElement,top:number,height:number){
  const bottom=top+height+14;
  if(top<view.scrollTop || bottom>view.scrollTop+view.clientHeight){
    view.scrollTop=Math.max(0,top-8);
  }
}

// Coordinates in the score start below the optional title and artist.
// Prefer a complete system, including chord names and rhythm notation. If
// the system is taller than the viewport, keep the active strings in view.
export function staffRange(bar:AlphaTab.rendering.MasterBarBounds,available:number){
  const row=bar.staffSystemBounds?.realBounds??bar.realBounds;
  const notes=bar.visualBounds;
  if(row.h<=available)return {top:row.y,bottom:row.y+row.h};
  return {top:notes.y,bottom:notes.y+Math.min(available,notes.h+14)};
}

export function sheetScrollTop(current:number,height:number,origin:number,range:{top:number;bottom:number}){
  const top=origin+range.top,bottom=origin+range.bottom;
  if(top>=current && bottom<=current+height)return current;
  // Leave room for the following line without repeatedly scrolling within a line.
  return Math.max(0,Math.floor(top)-8,Math.ceil(bottom-height));
}
