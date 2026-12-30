import {tr} from './i18n.ts';
import { offsetAt, type Replay } from './repeat.ts';
/** Only pass a video ID to the official player, never arbitrary embed URLs. */
export function videoId(value:string):string | null {
  try {
    const url=new URL(value.trim());
    if (!['https:','http:'].includes(url.protocol)) return null;
    const host=url.hostname.replace(/^(www|m|music)\./,'');
    const [,path,part]=url.pathname.split('/');
    const id=host==='youtu.be' ? path : host==='youtube.com' || host==='youtube-nocookie.com'
      ? path==='watch' ? url.searchParams.get('v') : ['shorts','embed','live'].includes(path) ? part : null
      : null;
    return id && /^[\w-]{11}$/.test(id) ? id : null;
  } catch { return null; }
}

interface Player {
  playVideo():void;
  pauseVideo():void;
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
      reject(new Error(tr('YouTube nicht erreichbar. Netzwerk und Inhaltsblocker prüfen.')));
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

/** The iframe owns both audio and video. Poll only its public playback clock. */
export class Youtube {
  private player?:Player;
  private disposed=false;
  private timer?:number;
  private last=0;
  private at=0;
  private buffering=false;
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
        width:'100%',height:'100%',videoId:id,
        playerVars:{origin:location.origin,playsinline:1,rel:0},
        events:{
          onReady:()=>{initialized=true;},
          onError:({data}:{data:number})=>this.fail(
            data===101 || data===150 ? tr('Für dieses Video ist das Einbetten gesperrt.') :
            data===100 ? tr('Video nicht verfügbar oder privat.') : tr('YouTube-Fehler ')+data+tr('. Anderes Video versuchen.')),
          onPlaybackRateChange:({data}:{data:number})=>this.setRate(data),
          onAutoplayBlocked:()=>this.callbacks.state(false,false),
          onStateChange:({data}:{data:number})=>{
            if(this.disposed || !initialized) return;
            this.buffering=data===3;
            this.paused=data!==1;
            this.ended=data===0;
            if(this.readyState) {
              this.poll();
              if(!this.disposed) this.callbacks.state(!this.paused,this.ended);
            }
          }
        }
      });
      this.timer=window.setInterval(()=>{
        if(!this.readyState && performance.now()-start>20000)
          return this.fail(tr('Keine Videodauer verfügbar. Bitte ein einbettbares Video mit fester Länge wählen.'));
        if(!initialized || !this.player) return;
        if(!this.readyState) {
          const duration=this.player.getDuration();
          if(!Number.isFinite(duration) || duration<=0) return;
          this.readyState=4;
          this.callbacks.ready(duration);
          this.setRate(this.player.getPlaybackRate());
          this.callbacks.state(!this.paused,this.ended);
        }
        const current=videoId(this.player.getVideoUrl());
        if(current && current!==id) return this.fail(tr('Video gewechselt. Bitte den neuen Link einfügen.'));
        this.poll();
      },40);
    } catch {this.fail(tr('YouTube konnte nicht geladen werden. Netzwerk und Inhaltsblocker prüfen.'));}
  }

  private poll() {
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
    this.ended=false;
    this.last=this.pending=time;
    this.at=performance.now();
    this.seeking=true;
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
    if(this.player!.getAvailablePlaybackRates().includes(value)) this.player!.setPlaybackRate(value);
    this.setRate(this.player!.getPlaybackRate());
  }
  get rates(){return this.player?.getAvailablePlaybackRates() ?? [1];}
  async play(){this.player?.playVideo();}
  pause(){if(this.readyState) this.player?.pauseVideo();}
  private fail(message:string){if(!this.disposed) this.callbacks.error(message);}
  destroy(){
    this.disposed=true;
    clearInterval(this.timer);
    this.player?.destroy();
    this.player=undefined;
    this.readyState=0;
  }
}
