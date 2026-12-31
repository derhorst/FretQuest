import {noteName} from 'fretted';
import {tr} from '../i18n/i18n.ts';

/** Lower-case e identifies the open treble string. Fretted notes keep their pitch name. */
export function stringLabel(midi:number,string:number,strings:number,fret=0){
  const name=noteName(midi,{octave:false});
  return !fret && string===strings-1 && name==='E'?'e':name;
}

/** Use the open string's name even when the finger changes the sounding pitch. */
export function stringName(openMidi:number,string:number,strings:number){
  return tr(stringLabel(openMidi,string,strings))+tr(' string');
}
