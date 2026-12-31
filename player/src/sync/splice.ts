import {tr} from '../i18n/i18n.ts';
import type { Replay } from './repeat.ts';

type AudioData=Pick<AudioBuffer,'sampleRate'|'numberOfChannels'|'length'|'getChannelData'>;

/** Render a temporary PCM source so an HTMLAudioElement can play across the
 * joins without seeking, and retain pitch-preserving speed control. */
export function practiceWave(buffer:AudioData,replays:Replay[]):Blob {
  const {sampleRate,numberOfChannels:channels,length}=buffer;
  if(channels<1 || channels>2) throw Error(tr('Please select a mono or stereo recording.'));
  const cuts=replays.map(r=>({from:Math.round(r.from*sampleRate),to:Math.round(r.to*sampleRate)}));
  const frames=cuts.reduce((n,r)=>n+r.to-r.from,length);
  const bytes=frames*channels*2;
  if(bytes>512*1024*1024) throw Error(tr('The exercise version is too large.'));
  const header=new DataView(new ArrayBuffer(44));
  const ascii=(offset:number,s:string)=>{for(let i=0;i<s.length;i++) header.setUint8(offset+i,s.charCodeAt(i));};
  ascii(0,'RIFF'); header.setUint32(4,bytes+36,true); ascii(8,'WAVEfmt ');
  header.setUint32(16,16,true); header.setUint16(20,1,true);
  header.setUint16(22,channels,true); header.setUint32(24,sampleRate,true);
  header.setUint32(28,sampleRate*2*channels,true); header.setUint16(32,2*channels,true);
  header.setUint16(34,16,true); ascii(36,'data'); header.setUint32(40,bytes,true);
  const parts:BlobPart[]=[header];
  const pcm=Array.from({length:channels},(_,i)=>buffer.getChannelData(i));
  let start=0;
  for(const cut of [...cuts,{from:length,to:length}]){
    if(cut.to>length || start>=cut.to || cut.from<0 || cut.from>cut.to) throw Error(tr('Invalid cutting position.'));
    // A pick or strum can precede the beat. Finish fading before the attack
    // without advancing the beat or changing the number of inserted frames.
    const available=Math.min(cut.to-start,cut.to-cut.from);
    const lead=Math.min(Math.round(sampleRate*.025),Math.floor(Math.min(available,cut.from)/2));
    const fade=Math.min(Math.round(sampleRate*.015),available-lead);

    for(let i=start;i<cut.to;){
      const size=Math.min(65536,cut.to-i);
      const chunk=new DataView(new ArrayBuffer(2*channels*size));
      for(let j=0;j<size;j++,i++){
        const left=cut.to-i;
        for(let c=0;c<channels;c++){
          let sample=pcm[c][i];
          if(left<=lead+fade){
            const phase=Math.max(0,left-lead)/fade;
            const mix=phase*phase*(3-2*phase);
            sample=sample*mix+(pcm[c][cut.from-left]??0)*(1-mix);
          }
          chunk.setInt16((j*channels+c)*2,Math.round(Math.max(-1,Math.min(1,sample))*32767),true);
        }
      }
      parts.push(new Blob([chunk]));
    }
    start=cut.from;
  }
  return new Blob(parts,{type:'audio/wav'});
}
