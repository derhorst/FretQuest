import type {Bar} from './sync.ts';
import type {EventNote} from './align.ts';

// One energy and five spectral change measurements per 100 ms of 22.05 kHz mono.
// Variance normalization removes level and steady EQ differences between encoders.
const frame=2205, channels=6;
export function fingerprint(pcm:Float32Array){
  const count=Math.floor(pcm.length/frame);
  if(count<100) return new Int8Array();
  const data=new Float32Array(count*channels);
  const out=new Int8Array(data.length);
  for(let i=0;i<count;i++){
    let power=0,a=0,b=0,c=0,d=0,e=0;
    for(let j=i*frame+64;j<(i+1)*frame;j+=3){
      const x=pcm[j];
      power+=x*x;
      a+=(x-pcm[j-1])**2;
      b+=(x-pcm[j-4])**2;
      c+=(x-pcm[j-11])**2;
      d+=(x-pcm[j-27])**2;
      e+=(x-pcm[j-63])**2;
    }
    const offset=i*channels;
    for(const [k,value] of [power,a,b,c,d,e].entries())
      data[offset+k]=Math.log(1e-8+value)-(k?Math.log(1e-8+power):0);
  }
  let active=0;
  for(let k=0;k<channels;k++){
    let variance=0;
    for(let i=k;i<data.length;i+=channels){
      const delta=Math.max(-3,Math.min(3,data[i]-data[i+channels]||0));
      data[i]=delta;
      variance+=delta*delta;
    }
    const deviation=Math.sqrt(variance/count);
    if(deviation<.08) continue;
    active++;
    for(let i=k;i<data.length;i+=channels)
      out[i]=Math.round(40*Math.max(-3,Math.min(3,data[i]/deviation)));
  }
  return active>=4?out:new Int8Array();
}

// A shift refers to the source timeline plus offset = target timeline.
// Require agreement throughout the recording, including the final third.
export function compareAudio(source:Int8Array,target:Int8Array){
  let similarity=0,offset=0;
  if(!source.length || !target.length || Math.abs(target.length-source.length)>channels*22) return {similarity,offset};
  for(let shift=-20;shift<=20;shift++){
    const delta=shift*channels;
    const start=Math.max(0,-delta),end=Math.min(source.length,target.length-delta);
    let min=1;
    for(let part=0;part<3;part++){
      let xx=0,yy=0,xy=0;
      const limit=start+Math.floor((end-start)*(part+1)/3);
      for(let j=start+Math.floor((end-start)*part/3);j<limit;j++){
        const x=source[j],y=target[j+delta];
        xx+=x*x; yy+=y*y; xy+=x*y;
      }
      min=Math.min(min,xy/Math.sqrt(xx*yy)||0);
    }
    if(min>similarity){similarity=min;offset=shift/10;}
  }
  return {similarity,offset};
}

// Pitch classes and rhythmic attacks in each half bar, in playback order.
export function scorePrint(bars:Bar[],events:EventNote[]){
  const result=new Uint16Array(Math.max(0,bars.length-1)*2);
  for(const event of events){
    let lo=0,hi=bars.length-1;
    while(lo+1<hi){
      const mid=(lo+hi)>>1;
      if(bars[mid].time<=event.time) lo=mid;
      else hi=mid;
    }
    if(lo===hi || event.time>=bars[hi].time) continue;
    const slot=Math.max(0,Math.floor(8*(event.time-bars[lo].time)/(bars[hi].time-bars[lo].time)+.0001));
    const i=2*lo+Number(slot>=4);
    if(event.attack) result[i]|=1<<(12+slot%4);
    for(const note of event.notes) result[i]|=1<<(note%12);
  }
  return result;
}
function bits(value:number){
  let n=0;
  while(value){value&=value-1;n++;}
  return n;
}
export function compareScore(a:Uint16Array,b:Uint16Array){
  if(a.length!==b.length || a.length<8) return 0;
  let common=0,total=0;
  const patterns=new Set<number>();
  for(let i=0;i<a.length;i++){
    common+=bits(a[i]&b[i]);
    total+=bits(a[i]|b[i]);
    if(a[i]&4095) patterns.add(a[i]&4095);
  }
  return patterns.size>=3 && total?common/total:0;
}
