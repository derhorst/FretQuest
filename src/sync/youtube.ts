import {tr} from '../i18n/i18n.ts';
import { offsetAt, type Replay } from './repeat.ts';
import {videoId} from './video-id.ts';
export {videoId};

interface Player {
  cueVideoById(id:string):void;
  mute():void;
  unMute():void;
  isMuted():boolean;
  playVideo():void;
  pauseVideo():void;
  getPlayerState():number;
  seekTo(seconds:number,allowSeekAhead:boolean):void;
  getCurrentTime():number;
  getDuration():number;
  getPlaybackRate():number;
  getAvailablePlaybackRates():number[];
  setPlaybackRate(rate:number):void;
  getVideoUrl():string;
  destroy():void;
}
interface Api { Player:new (element:HTMLElement,options:object)=>Player }
type Host=Window & {YT?:Api;onYouTubeIframeAPIReady?:()=>void};
let loading:Promise<Api> | undefined;
function loadApi() {
  const host=window as Host;
  if (host.YT?.Player) return Promise.resolve(host.YT);
  if (!loading) loading=new Promise<Api>((resolve,reject)=>{
    const script=document.createElement('script');
    const timeout=setTimeout(()=>failed(),15000);
    function failed(){
      clearTimeout(timeout);
      script.remove();
      loading=undefined;
      reject(new Error(tr('YouTube unavailable. Check network and content blockers.')));
    }
    host.onYouTubeIframeAPIReady=()=>{
      clearTimeout(timeout);
      if (host.YT?.Player) resolve(host.YT); else failed();
    };
    script.onerror=failed;
    script.src='https://www.youtube.com/iframe_api';
    document.head.append(script);
  });
  return loading;
}

interface Callbacks {
  ready(duration:number):void;
  state(active:boolean,ended:boolean):void;
  seek(seconds:number):void;
  rate(speed:number):void;
  error(message:string):void;
  countStopped?():void;
}

interface CountIn {
  target:number;
  restoreSound:boolean;
  running:boolean;
  step:(state?:number)=>void;
  abort:()=>void;
  detach:()=>void;
}

/** The iframe owns both audio and video. Poll only its public playback clock. */
export class Youtube {
  private player?:Player;
  private disposed=false;
  private timer?:number;
  private last=0;
  private at=0;
  buffering=false;
  private cued=false;
  private warmed=false;
  private preparing?:CountIn;
  private startRequest?:{at:number;retried:boolean;roll?:CountIn;resolve:()=>void;reject:(error:Error)=>void};
  private retry=false;
  get starting(){return !!this.startRequest;}
  get needsGesture(){return this.retry;}
  private pending?:number;
  private rate=1;
  private replays:Replay[]=[];
  private offset=0;
  private next=0;
  setReplays(replays:Replay[]){
    this.replays=replays;
    this.offset=this.next=0;
    this.currentTime=0;
  }
  private callbacks:Callbacks;
  readyState=0;
  paused=true;
  ended=false;
  seeking=false;
  constructor(callbacks:Callbacks){this.callbacks=callbacks;}

  async open(element:HTMLElement,id:string) {
    try {
      const api=await loadApi();
      if(this.disposed) return;
      const start=performance.now();
      let initialized=false;
      this.player=new api.Player(element,{
        width:'100%',height:'100%',
        playerVars:{origin:location.origin,autoplay:0,playsinline:1,rel:0},
        events:{
          onReady:({target}:{target:Player})=>{
            if(this.disposed)return;
            initialized=true;
            target.cueVideoById(id);
          },
          onError:({data}:{data:number})=>this.fail(
            data===101 || data===150 ? tr('For this video, embedding is locked.') :
            data===100 ? tr('Video not available or private.') : tr('YouTube errors ')+data+tr('. Try another video.')),
          onPlaybackRateChange:({data}:{data:number})=>this.setRate(data),
          onAutoplayBlocked:()=>{
            if(this.disposed)return;
            if(this.preparing)return this.preparing.abort();
            if(this.startRequest)return this.startFailed(true);
            this.buffering=false;
            this.paused=true;
            this.callbacks.state(false,false);
          },
          onStateChange:({data}:{data:number})=>{
            if(this.disposed || !initialized) return;
            this.handleState(data);
          }
        }
      });
      this.timer=window.setInterval(()=>{
        if(!this.readyState && performance.now()-start>20000)
          return this.fail(tr('No video duration available. Please choose an embeddable video with a fixed length.'));
        if(!initialized || !this.player) return;
        if(!this.readyState) {
          if(!this.cued&&this.paused)return;
          const duration=this.player.getDuration();
          if(!Number.isFinite(duration) || duration<=0) return;
          if(videoId(this.player.getVideoUrl())!==id)return;
          this.readyState=4;
          this.callbacks.ready(duration);
          if(this.disposed)return;
          this.setRate(this.player.getPlaybackRate());
          if(!this.preparing)this.callbacks.state(!this.paused,this.ended);
        }
        const current=videoId(this.player.getVideoUrl());
        if(current && current!==id) return this.fail(tr('Video changed. Please add the new link.'));
        if(this.preparing)this.preparing.step();
        else if(this.startRequest)this.checkStart();
        else this.poll();
      },40);
    } catch {this.fail(tr('YouTube couldn\'t load. Check network and content blockers.'));}
  }

  private handleState(data:number){
    this.buffering=data===3;
    if(this.preparing)return this.preparing.step(data);
    if(this.startRequest){
      const {roll}=this.startRequest;
      if(roll && (data===3 || data===1)){
        if(!this.atTarget(roll))return;
        // The iframe can report the new position while buffering, hundreds
        // of milliseconds before PLAYING. Restore sound for the first attack.
        if(roll.restoreSound){
          roll.restoreSound=false;
          this.player!.unMute();
          if(!this.startRequest)return;
        }
      }
      if(data!==1 && data!==0)return;
      if(roll && data===1){
        this.last=this.player!.getCurrentTime();
        this.pending=undefined;
        this.seeking=false;
      }
      if(data===1)this.startRequest.resolve();
      else this.startRequest.reject(new DOMException('Playback ended','AbortError'));
      this.startRequest=undefined;
      if(roll?.restoreSound)this.player!.unMute();
      this.at=performance.now();
    }
    if(data===-1)this.cued=false;
    if(data===5){this.cued=true;this.warmed=false;}
    if(data===1){this.warmed=true;this.cued=false;this.retry=false;}
    this.paused=data!==1;
    this.ended=data===0;
    if(this.readyState){
      this.poll();
      if(!this.disposed)this.callbacks.state(!this.paused,this.ended);
    }
  }

  get needsBuffer(){return !this.warmed||this.seeking||this.buffering;}

  /** Start inside the click. Keep the iframe running silently through the
   * clicks so the handoff does not need a second, timer-initiated playVideo.
   * The exercise clock stays at the requested position until the seek lands. */
  prepare(signal:AbortSignal,countSeconds:number):Promise<void>{
    const player=this.player;
    if(!player||!this.readyState||signal.aborted||this.preparing||this.startRequest)return Promise.reject(new Error('Not ready'));
    const target=this.pending??player.getCurrentTime();
    const muted=player.isMuted();
    const duration=player.getDuration();
    const from=Math.min(target,Math.max(0,duration-countSeconds*this.rate-1));
    this.pending=target;
    return new Promise((resolve,reject)=>{
      const detach=()=>{
        clearTimeout(timeout);
        signal.removeEventListener('abort',abort);
        this.preparing=undefined;
      };
      const abort=()=>{
        if(this.preparing!==roll)return;
        detach();
        this.stopRoll(roll);
        reject(new Error(tr('YouTube is not ready. Press Play to try again.')));
        if(roll.running&&!signal.aborted&&!this.disposed)this.callbacks.countStopped?.();
      };
      const step=(state?:number)=>{
        if(state===0 || (roll.running && state===2))return abort();
        if(!roll.running && state===1){
          clearTimeout(timeout);
          roll.running=true;
          this.cued=false;
          this.warmed=true;
          this.seeking=false;
          resolve();
        }
        // A very short clip can end before a slow count-in finishes.
        if(roll.running && state===undefined && !this.buffering && player.getCurrentTime()>=duration-.35){
          player.seekTo(0,true);
        }
      };
      const timeout=setTimeout(abort,15000);
      const roll:CountIn={target,restoreSound:!muted,running:false,step,abort,detach};
      this.preparing=roll;
      signal.addEventListener('abort',abort,{once:true});
      try{
        if(!muted)player.mute();
        if(from!==target || (this.cued&&target>0))player.seekTo(from,true);
        if(this.preparing===roll)player.playVideo();
      }catch{abort();}
    });
  }

  private stopRoll(roll:CountIn){
    this.warmed=this.buffering=this.ended=false;
    this.paused=true;
    this.at=performance.now();
    this.last=this.pending=roll.target;
    this.seeking=true;
    const player=this.player!;
    player.pauseVideo();
    if(!this.cued&&!this.disposed)player.seekTo(roll.target,true);
    if(roll.restoreSound)player.unMute();
  }

  private atTarget(roll:CountIn){
    const delta=this.player!.getCurrentTime()-roll.target;
    // PLAYING can arrive late. Allow real elapsed playback, but never
    // confuse a clock still running through the count-in with a completed seek.
    const elapsed=(performance.now()-this.startRequest!.at)/1000;
    return delta>=-.1 && delta<=Math.min(1.5,Math.max(.4,elapsed))*this.rate+.1;
  }

  private poll() {
    if(this.cued&&this.pending!==undefined)return;
    const now=performance.now(), time=this.player!.getCurrentTime();
    if(!Number.isFinite(time)) return;
    // Buffering can leave the old timestamp visible for several seconds.
    // A confirmed seek starts a fresh clock, regardless of network delay.
    const confirmed=this.pending!==undefined && Math.abs(time-this.pending)<=.35;
    if(this.pending!==undefined && !confirmed && (this.buffering || now-this.at<1500)) return;
    const expected=this.paused ? 0 : (now-this.at)*this.rate/1000;
    const jumped=!confirmed && Math.abs(time-this.last-expected)>(this.paused ? .3 : .85);
    // A native scrub bypasses the exercise timeline. Resume at the
    // corresponding first pass or after any earlier completed sections.
    if(jumped && !this.ended){
      this.next=0;
      this.offset=0;
      for(const r of this.replays){
        if(time<r.to) break;
        this.offset+=r.to-r.from;
        this.next++;
      }
    }
    const repeat=this.replays[this.next];
    if(repeat && !jumped && !this.paused && time>=repeat.to){
      this.offset+=repeat.to-repeat.from;
      this.next++;
      this.seekSource(repeat.from);
      return;
    }
    this.last=time;
    this.at=now;
    this.pending=undefined;
    this.seeking=false;
    if(jumped && !this.ended) this.callbacks.seek(time+this.offset);
  }
  get currentTime(){
    const source=this.pending ?? (this.readyState ? this.player!.getCurrentTime() : 0);
    return this.offset+Math.min(source,this.replays[this.next]?.to??Infinity);
  }
  set currentTime(time:number){
    if(!this.readyState) return;
    this.offset=offsetAt(time,this.replays);
    this.next=0;
    let elapsed=0;
    for(const r of this.replays){
      if(time<r.to+elapsed) break;
      elapsed+=r.to-r.from;
      this.next++;
    }
    this.seekSource(time-this.offset);
  }
  private seekSource(time:number){
    this.preparing?.abort();
    this.cancelStart();
    if(this.paused)this.warmed=false;
    this.ended=false;
    this.last=this.pending=time;
    this.at=performance.now();
    this.seeking=true;
    // Seeking a cued video implicitly starts playback. Queue the seek until Play.
    if(this.cued)return;
    this.player!.seekTo(time,true);
    if(this.paused) this.player!.pauseVideo();
  }
  private setRate(value:number){
    if(this.disposed || !this.readyState) return;
    this.rate=value;
    this.callbacks.rate(value);
  }
  set playbackRate(value:number){
    if(!this.readyState || value===this.rate) return;
    if(!this.rates.includes(value)){
      this.setRate(this.player!.getPlaybackRate());
      return;
    }
    // The iframe can still report the old rate until onPlaybackRateChange.
    // Remember the request so a quick return to full speed is sent too.
    this.rate=value;
    this.player!.setPlaybackRate(value);
  }
  get rates(){return this.player?.getAvailablePlaybackRates() ?? [1];}
  // playVideo() returns immediately, even when the iframe stays paused.
  // Keep the transport pending until YouTube confirms actual playback.
  async play(){
    const player=this.player;
    const roll=this.preparing;
    if(!player||!this.readyState||(roll&&!roll.running)||this.startRequest)throw new DOMException('Not ready','AbortError');
    if(!this.paused)return;
    roll?.detach();
    this.retry=false;
    return new Promise<void>((resolve,reject)=>{
      this.startRequest={at:performance.now(),retried:false,roll,resolve,reject};
      this.callbacks.state(false,false);
      try{
        if(roll){
          this.seeking=true;
          player.seekTo(roll.target,true);
          return;
        }
        if(this.cued&&this.pending!==undefined&&this.pending>0)player.seekTo(this.pending,true);
        if(this.startRequest)player.playVideo();
      }catch{this.startFailed();}
    });
  }
  private checkStart(){
    const request=this.startRequest!;
    const elapsed=performance.now()-request.at;
    if(!request.roll && elapsed<600)return;
    const state=this.player!.getPlayerState();
    if(state===1 && (!request.roll || this.atTarget(request.roll)))return this.handleState(state);
    if(state===3 && request.roll?.restoreSound && this.atTarget(request.roll)){
      this.handleState(state);
      if(!this.startRequest)return;
    }
    const idle=state===2||state===5||state===-1;
    if(elapsed>=12000 || (idle && request.retried && elapsed>=2000)){
      this.startFailed();
      this.player!.pauseVideo();
      return;
    }
    // Retry an ignored command once. Never restart buffering or retry a
    // browser-blocked start without another user gesture.
    if(!request.retried && idle && elapsed>=600){
      request.retried=true;
      try{this.player!.playVideo();}catch{this.startFailed();}
    }
  }
  private startFailed(blocked=false){
    if(!this.startRequest)return;
    const request=this.startRequest;
    this.startRequest=undefined;
    if(request.roll)this.stopRoll(request.roll);
    this.retry=true;
    this.buffering=false;
    this.paused=true;
    request.reject(new Error(blocked
      ?tr('Your browser blocked YouTube playback. Press Play to continue without another count-in.')
      :tr('YouTube did not start in time. Press Play to continue without another count-in.')));
    this.callbacks.state(false,false);
  }
  private cancelStart(){
    this.retry=false;
    if(!this.startRequest)return;
    const request=this.startRequest;
    this.startRequest=undefined;
    if(request.roll)this.stopRoll(request.roll);
    request.reject(new DOMException('Playback cancelled','AbortError'));
    this.buffering=false;
    // A Play sent straight from CUED may still be in the iframe's queue.
    if(this.cued&&!this.disposed)this.player?.pauseVideo();
    if(!this.disposed)this.callbacks.state(false,false);
  }
  pause(){
    this.preparing?.abort();
    this.cancelStart();
    if(this.readyState&&!this.cued)this.player?.pauseVideo();
  }
  private fail(message:string){if(!this.disposed) this.callbacks.error(message);}
  destroy(){
    this.disposed=true;
    this.preparing?.abort();
    this.cancelStart();
    clearInterval(this.timer);
    this.player?.destroy();
    this.player=undefined;
    this.readyState=0;
  }
}
