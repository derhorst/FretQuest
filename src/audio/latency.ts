import {GuitarListener} from 'fretted';
import {writable} from 'svelte/store';
import {scheduleClick} from './count-in.ts';
import {
  CALIBRATION_BEAT, CALIBRATION_BEATS, CALIBRATION_LEAD_IN, SPEAKER_BEAT, SPEAKER_BEATS,
  SpeakerClicks, TapCollector, evaluateTaps, type CalibrationResult
} from './calibration.ts';

const key='guitar-detect.latency';
export function readLatency(){
  try{return Number(localStorage.getItem(key))||0;}catch{return 0;}
}
export const latencyMs=writable(readLatency());
export function saveLatency(ms:number){
  localStorage.setItem(key,String(ms));
  latencyMs.set(ms);
}

type Mode='speakers'|'guitar'|'preview';
type Run={
  mode:Mode; volume:number; device:string; threshold:number; input?:GuitarListener;
  progress:(beat:number,hits:number[])=>void;
  finish:(result?:CalibrationResult)=>void;
  failed:(cause:unknown,output:boolean)=>void;
  stopped:()=>void;
};
export let measurement:{stop:()=>void;start?:number}|undefined;

// Start/resume synchronously in the button gesture, before microphone permission.
// Keep the browser's audio clock authoritative even if a UI timer runs late.
export function calibrate(run:Run){
  measurement?.stop();
  const automatic=run.mode==='speakers',preview=run.mode==='preview';
  const beats=preview?2:automatic?SPEAKER_BEATS:CALIBRATION_BEATS;
  const interval=preview ? .42 : automatic ? SPEAKER_BEAT : CALIBRATION_BEAT;
  const tones:OscillatorNode[]=[];
  const unsubscribe:(()=>void)[]=[];
  let own: GuitarListener|undefined,output:AudioContext|undefined;
  let timer=0,timeout=0;
  const task:NonNullable<typeof measurement>={stop(){
    if(measurement!==task)return;
    measurement=undefined;
    clearTimeout(timeout);
    clearInterval(timer);
    unsubscribe.forEach(off=>off());
    tones.forEach(t=>t.stop());
    own?.stop();
    void output?.close();
    run.stopped();
  }};
  measurement=task;
  function failed(cause:unknown,audio=false){
    if(measurement!==task)return;
    task.stop();
    run.failed(cause,audio);
  }
  async function start(){
    const ctx=run.input?.audioContext??(output=new AudioContext({latencyHint:'interactive'}));
    const input=preview?undefined:run.input??
      (own=new GuitarListener({audioContext:ctx,deviceId:run.device,minLevelDb:run.threshold}));
    timeout=window.setTimeout(()=>failed(null,ctx.state!=='running'),preview?2500:15000);
    await Promise.all([ctx.resume(),own?.start()]);
    if(measurement!==task)return;
    clearTimeout(timeout);
    if(ctx.state!=='running')return failed(null,true);
    const start=ctx.currentTime+.12;
    task.start=start;
    const clicks=new SpeakerClicks(),taps=new TapCollector();
    if(input){
      unsubscribe.push(input.on('inputEnded',()=>failed(null)),input.on('error',failed));
      if(automatic){
        unsubscribe.push(input.on('samples',({samples,endTime})=>clicks.add(samples,endTime-start,ctx.sampleRate)));
      }else{
        unsubscribe.push(input.on('onset',frame=>taps.add(frame.time-start)));
      }
    }
    for(let i=0;i<beats;i++){
      const accent=automatic?i%2===0:i===0||i===CALIBRATION_LEAD_IN;
      tones.push(scheduleClick(ctx,start+i*interval,accent,run.volume));
    }
    timeout=window.setTimeout(()=>failed(null,true),1000*(beats*interval+2));
    timer=window.setInterval(()=>{
      const now=ctx.currentTime-start;
      if(now<0)return;
      if(now>=beats*interval){
        task.stop();
        run.finish(preview?undefined:evaluateTaps(automatic?clicks.taps.map(t=>t.offset):taps.offsets,automatic));
        return;
      }
      run.progress(Math.floor(now/interval),automatic?clicks.taps.map(t=>t.index):taps.clicks);
    },40);
  }
  void start().catch(error=>failed(error,preview));
  return task.stop;
}
