import {noteName} from 'fretquest';

/** Lower-case e identifies the open treble string. Fretted notes keep their pitch name. */
export function stringLabel(midi:number,string:number,strings:number,fret=0){
  const name=noteName(midi,{octave:false});
  return !fret && string===strings-1 && name==='E'?'e':name;
}
