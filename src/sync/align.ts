import {tr} from '../i18n/i18n.ts';
import { checkPhrases } from '../course/phrases.ts';
import type { Anchor, Bar } from './sync.ts';

export interface EventNote { untimed?:boolean; time:number; duration:number; notes:number[]; attack:boolean }
export interface RequestData {
  estimated?:boolean;
  /** Explicit semitones relative to the written capo. Zero also disables inference. */
  manualTranspose?:number;
  bars:Bar[]; events:EventNote[]; duration:number; fixed:Anchor[]; id:string;
}
const hz = 20, stride = 13; // twelve pitch classes and one onset channel
const frame = (time:number) => Math.round(time * hz);

function normalize(data:Float32Array, i:number) {
  let sum = 0;
  for (let k=0;k<12;k++) sum += data[i+k] ** 2;
  if (sum) for (let k=0;k<12;k++) data[i+k] /= Math.sqrt(sum);
}

// Same Goertzel recurrence and precision as spectrum.wat. The import preview
// can run entirely in its JS worker, without fetching or compiling a module.
function spectralPower(samples:Float32Array,coefficient:number){
  let a=0,b=0;
  for(let i=0;i<samples.length;i++){
    const next=samples[i]+(coefficient*a-b);
    b=a;
    a=next;
  }
  return a*a+b*b-coefficient*(a*b);
}

// Input is decoded at 22050 Hz. Average four samples before the spectral analysis.
export function features(pcm:Float32Array, wasm?:WebAssembly.Exports,progress?:(percent:number)=>void) {
  const window = wasm ? new Float32Array((wasm.memory as WebAssembly.Memory).buffer,0,1024) : new Float32Array(1024);
  const power = wasm ? wasm.power as (c:number)=>number : (c:number)=>spectralPower(window,c);
  const rate = 22050/4;
  const signal = new Float32Array(Math.ceil(pcm.length/4));
  for (let i=0;i<pcm.length;i++) signal[i>>2] += pcm[i]*.25;
  const hann = Float32Array.from(window,(_,i)=>.5-.5*Math.cos(2*Math.PI*i/1024));
  const coeff = Array.from({length:60},(_,i)=>2*Math.cos(2*Math.PI*110*2**((i-12)/12)/rate));
  const count = Math.ceil(signal.length*hz/rate);
  const data = new Float32Array(count*stride);
  let prev = 0, peak = 0, nextPercent = 10;
  for (let t=0;t<count;t++) {
    if(progress && t*100>=nextPercent*count){
      progress(nextPercent);
      nextPercent+=10;
    }
    const start = Math.round(t*rate/hz);
    const i = t*stride;
    for (let j=0;j<1024;j++) window[j] = hann[j]*(signal[start+j-374] || 0);
    for (let j=0;j<coeff.length;j++) data[i+(j+9)%12] += Math.max(0,power(coeff[j]));
    for (let k=0;k<12;k++) data[i+k] = Math.sqrt(data[i+k]);
    normalize(data,i);
    // Keep the strongest positive energy change in five 10 ms slices.
    for (let b=-2;b<=2;b++) {
      let energy = 0;
      for (let j=Math.round((t*5+b)*rate/100);j<Math.round((t*5+b+1)*rate/100);j++)
        energy += (signal[j] || 0)**2;
      energy = Math.sqrt(energy);
      data[i+12] = Math.max(data[i+12],energy-prev);
      prev = energy;
    }
    peak = Math.max(peak,data[i+12]);
  }
  if (peak < .00001) throw Error(tr('No note attacks found.'));
  for (let i=12;i<data.length;i+=stride) data[i] = Math.min(1,Math.sqrt(data[i]/peak)*1.6);
  return data;
}

function reference(events:EventNote[], length:number, ringing:boolean) {
  const data = new Float32Array(length*stride);
  for (const e of events) {
    const start = Math.max(0,frame(e.time));
    if (e.attack) data[start*stride+12] = 1;
    const end = Math.min(length,Math.max(start+1,frame(e.time+e.duration)));
    for(let i=start;i<end;i++) for(const n of e.notes) data[i*stride+n%12] = 1;
    // In a picked accompaniment, the previous strings often keep sounding
    // past their written duration. A fresh attack always takes precedence.
    if(ringing) for(let i=end;i<Math.min(length,end+hz);i++) {
      const tail=.65*Math.exp((end-i)/(.5*hz));
      for(const n of e.notes) {
        const k=i*stride+n%12;
        data[k]=Math.max(data[k],tail);
      }
    }
  }
  for(let i=0;i<data.length;i+=stride) normalize(data,i);
  return data;
}

export function align(req:RequestData, audio:Float32Array, ringing=false):Anchor[] {
  const {bars,fixed,duration,events} = req;
  const n = frame(bars[bars.length-1].time), m = audio.length/stride;
  if (!events.length || !n || !m) throw Error(tr('No usable data.'));
  const score = reference(events,n,ringing);
  const path = new Float64Array(n+1);
  function similarity(i:number,j:number) {
    const a=i*stride,b=j*stride;
    let dot=0, active=0, sound=0;
    for(let k=0;k<12;k++) {
      dot+=score[a+k]*audio[b+k];
      active+=score[a+k]; sound+=audio[b+k];
    }
    return active ? dot : sound ? .22 : .8;
  }
  function cost(i:number,j:number) {
    const onset=audio[j*stride+12];
    return 1-similarity(i,j)+(score[i*stride+12] ? 1.8*(1-onset) : .22*onset);
  }
  // Banded DTW with a free intro/outro and hard boundaries at user edits.
  function segment(x:number,y:number,end:number,stop:number,freeStart:boolean,freeEnd:boolean) {
    const rows=end-x, cols=stop-y;
    if (!rows) return;
    if (cols<rows/2 || rows*2<cols && !freeStart && !freeEnd)
      throw Error(tr('Check the spacing between markers.'));
    const radius=Math.min(cols,Math.max(300,Math.min(1400,Math.ceil(cols*.15))));
    const width=radius*2+1;
    if (rows*width>65000000) throw Error(tr('Section too long. Pin more markers.'));
    const steps=new Uint8Array(rows*width);
    const center=(r:number)=>Math.round(r*cols/rows);
    let older=new Float64Array(cols+1).fill(Infinity);
    let prev=older.slice(), next=older.slice();
    prev[0]=0;
    if(freeStart) for(let j=1;j<=radius;j++) prev[j]=j*.016;
    for(let r=1;r<=rows;r++) {
      const offset=center(r)-radius;
      const lo=Math.max(1,offset), hi=Math.min(cols,offset+width-1);
      next.fill(Infinity);
      for(let j=lo;j<=hi;j++) {
        const a=x+r-1,b=y+j-1;
        let v=prev[j-1], step=1;
        if(j>=2 && prev[j-2]+.32<v) {
          const alt=prev[j-2]+.32+.35*cost(a,b-1);
          if(alt<v){v=alt;step=2;}
        }
        if(r>=2 && older[j-1]+.32<v) {
          const alt=older[j-1]+.32+cost(a-1,b);
          if(alt<v){v=alt;step=3;}
        }
        next[j]=v+cost(a,b);
        steps[(r-1)*width+j-offset]=step;
      }
      [older,prev,next]=[prev,next,older];
    }
    let j=cols;
    if(freeEnd) for(let k=cols-radius;k<cols;k++)
      if(prev[k]+(cols-k)*.016<prev[j]+(cols-j)*.016) j=k;
    if(!Number.isFinite(prev[j])) throw Error(tr('No matching path. Pin the start or end.'));
    path[end]=y+j;
    for(let r=rows;r>0;) {
      const step=steps[(r-1)*width+j-center(r)+radius];
      if(step===3) path[x+--r]=y+j-.5;
      j-=step===2 ? 2 : 1;
      path[x+--r]=y+j;
    }
  }
  let x=0,y=0;
  for(const [index,a] of fixed.entries()) {
    const end=frame(bars[a.bar].time), stop=Math.min(m,frame(a.seconds));
    // No internal marker to discover between adjacent pinned free chords.
    if(req.estimated && fixed[index-1]?.bar===a.bar-1 &&
      events.some(e=>e.untimed && frame(e.time)===x)){
      for(let k=x;k<end;k++)path[k]=y+(stop-y)*(k-x)/(end-x);
      path[end]=stop;
    }else segment(x,y,end,stop,x===0 && fixed[0]?.bar!==0,false);
    x=end; y=stop;
  }
  segment(x,y,n,m,!fixed.length,true);
  const result:Anchor[]=[];
  for(let b=0;b<bars.length;b++) {
    const manual=fixed.find(a=>a.bar===b);
    if(manual){result.push(manual);continue;}
    const start=frame(bars[b].time);
    const seconds=Math.min(duration,path[start]/hz);
    const next=fixed.find(a=>a.bar>b);
    if(seconds <= (result.at(-1)?.seconds ?? -1) || seconds >= (next?.seconds ?? Infinity)) continue;
    let quality=0, count=0;
    // Estimate the end boundary from the preceding audio, since nothing follows it.
    const from = start === n ? Math.max(0,n-40) : start;
    for(let i=from;i<Math.min(n,start+40);i++) {
      const j=Math.min(m-1,Math.round(path[i]));
      quality+=similarity(i,j); count++;
      if(score[i*stride+12]) {quality+=3*audio[j*stride+12];count+=3;}
    }
    result.push({bar:b,seconds,confidence:count ? Math.min(1,quality/count) : .5});
  }
  checkPhrases(bars,events,result,audio,hz,stride,duration);
  return result;
}

/** High-frequency attacks on a 5 ms grid, independent of chroma frame rate.
 * Compare to the previous 25 ms rather than the loudest event in the song. */
export function transients(pcm:Float32Array){
  const frames=new Float32Array(Math.ceil(pcm.length*200/22050));
  const history=new Float64Array(5);
  let sum=0;
  for(let i=0;i<frames.length;i++){
    const end=Math.min(pcm.length,Math.round((i+1)*22050/200));
    let power=0;
    for(let j=Math.max(1,Math.round(i*22050/200));j<end;j++)
      power+=(pcm[j]-pcm[j-1])**2;
    const level=Math.sqrt(power/110);
    frames[i]=Math.log((level+.001)/(sum/5+.001));
    sum+=level-history[i%5];
    history[i%5]=level;
  }
  return frames;
}

/** Only shift automatic points for an actual scored attack close to a transient.
 * Rests, ties, user pins and the end marker stay where the alignment put them. */
export function refineAttacks(req:RequestData,anchors:Anchor[],flux:Float32Array){
  const attacks=new Set(req.events.filter(e=>e.attack).map(e=>Math.round(e.time*1000)));
  for(let i=0;i<anchors.length;i++){
    const a=anchors[i];
    if(a.confidence===undefined || a.bar===req.bars.length-1 ||
       !attacks.has(Math.round(req.bars[a.bar].time*1000))) continue;
    const center=Math.round(a.seconds*200);
    let best=.38, time=a.seconds;
    for(let j=Math.max(0,center-9);j<=Math.min(flux.length-1,center+9);j++){
      const value=flux[j]-.04*Math.abs(j-center);
      if(value>best){best=value;time=j/200;}
    }
    if(time>(anchors[i-1]?.seconds??-1) && time<(anchors[i+1]?.seconds??req.duration)) a.seconds=time;
  }
}


// Plain text has no reliable clock. Use the recording length as a first
// estimate before comparing the actual chord changes and transients.
export function estimateTimeline(req:RequestData):RequestData{
  if(!req.estimated) return req;
  const length=req.bars.at(-1)!.time;
  const ratio=req.duration/length;
  if(!Number.isFinite(ratio) || ratio<=0 || req.duration/req.bars.length<.05)
    throw Error(tr('Check the recording and bar count.'));
  return {...req,bars:req.bars.map(b=>({...b,time:b.time*ratio})),
    events:req.events.map(e=>({...e,time:e.time*ratio,duration:e.duration*ratio}))};
}
