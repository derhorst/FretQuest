import {tr} from '../i18n/i18n.ts';
import { offsetAt, type Replay } from './repeat.ts';
import {videoId} from './video-id.ts';
export {videoId};

interface Player {
  cueVideoById(id:string):void;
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
}

// Allow slow buffering, but release Play sooner if the iframe stays idle.
const videoWaitMs=60000;
const startWaitMs=12000;

interface StartRequest {
  at:number;
  idleSince:number;
  retried:boolean;
  resolve:()=>void;
  reject:(error:Error)=>void;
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
  private counting=false;
  private startRequest?:StartRequest;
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
            if(this.disposed || this.counting)return;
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
          this.callbacks.state(!this.paused,this.ended);
        }
        const current=videoId(this.player.getVideoUrl());
        if(current && current!==id) return this.fail(tr('Video changed. Please add the new link.'));
        if(this.startRequest)this.checkStart();
        else this.poll();
      },40);
    } catch {this.fail(tr('YouTube couldn\'t load. Check network and content blockers.'));}
  }

  private handleState(data:number){
    if(this.counting){
      // Some embeds briefly announce BUFFERING or PLAYING after seekTo.
      // Keep these events out of the transport and the scoring clock.
      if(data===1)this.player?.pauseVideo();
      return;
    }
    this.buffering=data===3;
    if(this.startRequest){
      if(data!==1 && data!==0)return;
      if(data===1)this.startRequest.resolve();
      else this.startRequest.reject(new DOMException('Playback ended','AbortError'));
      this.startRequest=undefined;
      this.at=performance.now();
    }
    if(data===-1)this.cued=false;
    if(data===5)this.cued=true;
    if(data===1){this.cued=false;this.retry=false;}
    this.paused=data!==1;
    this.ended=data===0;
    if(this.readyState){
      this.poll();
      if(!this.disposed)this.callbacks.state(!this.paused,this.ended);
    }
  }

  private poll() {
    if(this.counting)return;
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
    this.cancelStart();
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

  /** CUED has only a thumbnail. Request the start position and pause in the
   * same turn. On resume leave the already paused video and its buffer alone. */
  holdForCountIn(){
    const player=this.player;
    if(!player || !this.readyState || this.disposed || this.starting || this.counting)return;
    this.counting=true;
    if(this.cued){
      try{
        player.seekTo(this.pending??0,true);
        player.pauseVideo();
      }catch{ /* A cued player can still be started normally on the downbeat. */ }
    }else if(!this.paused){
      this.paused=true;
      player.pauseVideo();
    }
    return ()=>{
      this.counting=false;
      if(this.disposed)return;
      // A blocked seek may still need to be sent when starting the section.
      if(this.cued && player.getPlayerState()!==5 &&
        (this.pending===undefined || Math.abs(player.getCurrentTime()-this.pending)<=.35))this.cued=false;
    };
  }
  // playVideo() returns immediately, even when the iframe stays paused.
  // Keep the transport pending until YouTube confirms actual playback.
  async play(){
    const player=this.player;
    if(!player||!this.readyState||this.startRequest||this.counting)throw new DOMException('Not ready','AbortError');
    if(!this.paused)return;
    this.retry=false;
    return new Promise<void>((resolve,reject)=>{
      const at=performance.now();
      this.startRequest={at,idleSince:at,retried:false,resolve,reject};
      this.callbacks.state(false,false);
      try{
        // Only a user-selected position queued before first playback needs a
        // seek. Starting at zero and resuming a pause both use plain Play.
        if(this.cued&&this.pending!==undefined&&this.pending>0)player.seekTo(this.pending,true);
        if(this.startRequest)player.playVideo();
      }catch{this.startFailed();}
    });
  }
  private checkStart(){
    const request=this.startRequest!;
    const now=performance.now(),elapsed=now-request.at;
    const player=this.player!;
    const state=player.getPlayerState();
    // A missed PLAYING event should not leave the score waiting.
    if(state===1)return this.handleState(state);
    if(state===3)request.idleSince=now;
    if(elapsed>=videoWaitMs || now-request.idleSince>=startWaitMs){
      this.startFailed();
      player.pauseVideo();
      return;
    }
    // Retry an ignored Play once. Never disturb a buffering player or
    // restart a video that the browser explicitly blocked.
    if(request.retried || elapsed<600 || (state!==2 && state!==5 && state!==-1))return;
    request.retried=true;
    try{player.playVideo();}catch{this.startFailed();}
  }
  private startFailed(blocked=false){
    if(!this.startRequest)return;
    const request=this.startRequest;
    this.startRequest=undefined;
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
    request.reject(new DOMException('Playback cancelled','AbortError'));
    this.buffering=false;
    // A Play sent straight from CUED may still be in the iframe's queue.
    if(this.cued&&!this.disposed)this.player?.pauseVideo();
    if(!this.disposed)this.callbacks.state(false,false);
  }
  pause(){
    this.cancelStart();
    if(this.readyState&&!this.cued)this.player?.pauseVideo();
  }
  private fail(message:string){if(!this.disposed) this.callbacks.error(message);}
  destroy(){
    this.disposed=true;
    this.cancelStart();
    clearInterval(this.timer);
    this.player?.destroy();
    this.player=undefined;
    this.readyState=0;
  }
}
