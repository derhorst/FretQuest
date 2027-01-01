import {tr} from '../i18n/i18n.ts';
import {guitarSamples} from '../audio/guitar-samples.ts';
import type {Lesson} from './course.ts';

export function variation(l:Lesson){
  if(!l.id.startsWith('ear'))return l;
  const steps=l.steps.slice();
  for(let i=steps.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1));
    [steps[i],steps[j]]=[steps[j],steps[i]];
  }
  return {...l,steps};
}

export function isLegato(l:Lesson,index:number){
  return l.id.startsWith('gym')&&index%2===1;
}

// Leave time to damp the guitar before the next listening challenge.
export function listeningPause(automatic:boolean,previousNotes:number){
  if(!automatic||!previousNotes)return 0;
  return previousNotes>1?1.5:.45;
}

// Plucked string with a pick point near the bridge. Higher partials lose
// energy faster, and the soundboard reinforces the low mids.
export function guitarTone(midi:number,rate:number,duration:number){
  const samples=new Float32Array(Math.round(rate*duration));
  const hz=440*2**((midi-69)/12);
  for(let n=1;n<=32 && n*hz<Math.min(8500,rate*.45);n++){
    const f=n*hz*Math.sqrt(1+.000018*(n*n-1));
    const resonance=(center:number,width:number)=>1/(1+((f-center)/width)**2);
    const body=1+.55*resonance(105,20)+.75*resonance(205,42)+.35*resonance(390,70);
    const amplitude=body*Math.sin(n*Math.PI*.16)/n**1.48;
    const decay=Math.exp(-(2.5+.002*f+.042*n*n)/rate);
    const angle=2*Math.PI*f/rate;
    const a=2*decay*Math.cos(angle),b=decay*decay;
    let prev=-amplitude*Math.sin(angle)/decay,current=0;
    for(let i=0;i<samples.length;i++){
      samples[i]+=current;
      const next=a*current-b*prev;
      prev=current;current=next;
    }
  }
  // Short, repeatable pick transient and a soft mute before the next note.
  let seed=midi,peak=0;
  for(let i=0;i<samples.length;i++){
    const t=i/rate;
    if(t<.03){
      seed=Math.imul(seed,1664525)+1013904223|0;
      samples[i]+=.085*(seed/2147483648)*Math.exp(-t*190);
    }
    samples[i]*=Math.min(1,t/.002,(samples.length-1-i)/(.065*rate));
    peak=Math.max(peak,Math.abs(samples[i]));
  }
  for(let i=0;i<samples.length;i++)samples[i]/=peak||1;
  return samples;
}

// Wait for audio playback to end before re-arming the mic.
let context:AudioContext|undefined;
export function playPitch(midi:number){return playExample([[midi]]);}
export async function playExample(groups:number[][],slow=false,signal?:AbortSignal,pause=0,
  rhythm?:{spacing:number;up:boolean}[],onStep?:(index:number)=>void){
  const ctx=context??=new AudioContext();
  if(ctx.state!=='running'){
    const resumed=ctx.resume();
    await Promise.race([resumed,new Promise<void>((_,reject)=>setTimeout(()=>reject(new Error('Audio unavailable')),1500))]);
  }
  if(signal?.aborted)return;
  const samples=await guitarSamples(ctx,groups.flat()).catch(()=>undefined);
  if(signal?.aborted)return;
  const buffers=new Map<string,AudioBuffer>();
  let elapsed=0;
  const sources=groups.flatMap((notes,i)=>{
    const spacing=rhythm?.[i].spacing??(slow?.95:.63);
    const start=elapsed;
    elapsed+=spacing;
    const strings=[...notes].sort((a,b)=>a-b);
    if(rhythm?.[i].up)strings.reverse();
    return strings.map((midi,string)=>{
      const offset=string*.014;
      const duration=i===groups.length-1?Math.max(1.45,spacing):spacing-offset;
      const key=midi+'/'+duration;
      const sample=samples?.get(midi);
      let buffer=sample?.buffer??buffers.get(key);
      if(!buffer){
        const samples=guitarTone(midi,ctx.sampleRate,duration);
        buffer=ctx.createBuffer(1,samples.length,ctx.sampleRate);
        buffer.getChannelData(0).set(samples);
        buffers.set(key,buffer);
      }
      const source=ctx.createBufferSource(),gain=ctx.createGain();
      source.buffer=buffer;
      if(sample){
        source.playbackRate.value=sample.rate;
        source.loop=true;
        source.loopStart=sample.loopStart;
        source.loopEnd=sample.loopEnd;
      }
      source.connect(gain).connect(ctx.destination);
      // The first string stops exactly when the next beat starts.
      const next=string===0 && i+1<groups.length?i+1:undefined;
      return {source,gain,next,delay:start+offset,duration,volume:.34/Math.sqrt(notes.length)};
    });
  });
  const start=ctx.currentTime+.03+pause;
  const stop=()=>sources.forEach(({source})=>source.stop());
  signal?.addEventListener('abort',stop,{once:true});
  onStep?.(0);
  await Promise.all(sources.map(({source,gain,next,delay,duration,volume})=>new Promise<void>(resolve=>{
    source.onended=()=>{
      gain.disconnect();
      resolve();
      if(next!==undefined&&!signal?.aborted)onStep?.(next);
    };
    const when=start+delay;
    gain.gain.setValueAtTime(volume,when);
    gain.gain.exponentialRampToValueAtTime(volume*.52,when+duration*.72);
    gain.gain.exponentialRampToValueAtTime(.0001,when+duration);
    source.start(when);
    source.stop(when+duration);
  })));
  signal?.removeEventListener('abort',stop);
  return samples?tr('Acoustic guitar · steel strings'):tr('Replacement sound · Guitar samples not available');
}

// Both hints retain at least two possible answers, including at the edges.
export function listeningHints(id:string,string:number,fret:number){
  if(id==='ear1'){
    const pairs=[tr('E and A'),tr('D and G'),tr('B and e')];
    return [
      tr('Hum the note. Compare it with the lower and higher strings.'),
      tr('Compare the two open strings ')+pairs[Math.floor(string/2)]+tr('. Which one matches the note?')
    ];
  }
  if(id==='ear2'){
    const range=fret<2?tr('the open string and fret 1'):tr('frets 2 to 4');
    return [
      tr('Play the high e string open, then move up one fret at a time and compare the pitch.'),
      tr('Compare ')+range+tr('. Which note matches?')
    ];
  }
  return [];
}
