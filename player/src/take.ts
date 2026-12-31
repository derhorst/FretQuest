import {writable} from 'svelte/store';

// Record only the player's input. The original local backing stays separate.
export const takeState=writable<'idle'|'recording'|'ready'|'playing'|'error'>('idle');
export class Take {
  private capture?:MediaRecorder;
  private url='';
  private accompaniment?:HTMLAudioElement;
  private voice?:HTMLAudioElement;
  private generation=0;
  private speed=1;
  private start=0;
  clear(){
    this.generation++;
    this.stop();
    if(this.url)URL.revokeObjectURL(this.url);
    this.url='';this.accompaniment=undefined;this.voice=undefined;
    this.capture=undefined;
    takeState.set('idle');
  }
  stop(){
    if(this.capture?.state==='recording')this.capture.stop();
    this.accompaniment?.pause();this.voice?.pause();
    if(this.url)takeState.set('ready');
  }
  record(input:MediaStream,backing:HTMLAudioElement,latency:number){
    this.clear();
    const generation=this.generation;
    try{
      const data:Blob[]=[];
      const recorder=this.capture=new MediaRecorder(input);
      this.speed=backing.playbackRate;
      this.start=Math.max(0,backing.currentTime-latency*this.speed);
      this.accompaniment=new Audio(backing.src);
      recorder.ondataavailable=e=>{if(e.data.size)data.push(e.data)};
      recorder.onstop=()=>{
        if(generation!==this.generation)return;
        if(!data.length)return takeState.set('error');
        this.url=URL.createObjectURL(new Blob(data,{type:recorder.mimeType}));
        this.voice=new Audio(this.url);
        this.voice.onended=()=>this.stop();
        takeState.set('ready');
      };
      recorder.start();
      takeState.set('recording');
    }catch{takeState.set('error');}
  }
  async replay(){
    const music=this.accompaniment,mic=this.voice;
    if(!music||!mic)return;
    const generation=this.generation;
    try{
      music.playbackRate=this.speed;music.volume=.45;
      music.currentTime=this.start;mic.currentTime=0;
      takeState.set('playing');
      await Promise.all([music.play(),mic.play()]);
    }catch{if(generation===this.generation){this.stop();takeState.set('error');}}
  }
}
