import {fingerprint} from './fingerprint.ts';
import {peaks} from './sync.ts';

type Samples = Pick<AudioBuffer,'sampleRate'|'length'|'numberOfChannels'|'getChannelData'|'duration'>;

async function decode(file:File){
  return new OfflineAudioContext(1,1,22050).decodeAudioData(await file.arrayBuffer());
}

function mixMono(buffer:Samples){
  const mono=new Float32Array(buffer.length);
  for(let c=0;c<buffer.numberOfChannels;c++){
    const channel=buffer.getChannelData(c);
    for(let i=0;i<mono.length;i++) mono[i]+=channel[i]/buffer.numberOfChannels;
  }
  return mono;
}

// Import checks only run once. Transfer this buffer to the worker instead of
// retaining a Blob for repeat analyses or computing an unused fingerprint.
export async function importSamples(file:File,signal:AbortSignal){
  signal.throwIfAborted();
  const buffer=await decode(file);
  signal.throwIfAborted();
  return {samples:mixMono(buffer),duration:buffer.duration};
}

function analysisData(buffer:Samples){
  const mono=mixMono(buffer);
  return {pcm:new Blob([mono]),sound:fingerprint(mono)};
}

/** Playback uses the media element. Only the editor and sync analysis need decoded audio. */
export class RecordingAudio {
  readonly file:File;
  readonly estimated:boolean;
  private readonly read:(file:File)=>Promise<Samples>;
  private pending?:Promise<Samples>;
  private data?:ReturnType<typeof analysisData>;
  private samples?:Float32Array;

  constructor(file:File,estimated:boolean,read:(file:File)=>Promise<Samples>=decode){
    this.file=file;
    this.estimated=estimated;
    this.read=read;
  }

  private buffer(){
    // Share an in-flight decode, then release the full multichannel buffer.
    return this.pending??=this.read(this.file).finally(()=>{this.pending=undefined;});
  }

  async duration(metadata:number){
    return Number.isFinite(metadata) && metadata>0 ? metadata : (await this.buffer()).duration;
  }

  async analysis(){
    if(!this.data){
      const buffer=await this.buffer();
      this.data??=analysisData(buffer);
    }
    return this.data;
  }

  async waveform(visible:()=>boolean){
    if(!visible())return;
    if(!this.samples){
      const buffer=await this.buffer();
      if(!visible())return;
      this.samples??=peaks(buffer);
    }
    return this.samples;
  }
}
