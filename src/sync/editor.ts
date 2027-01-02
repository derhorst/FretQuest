import {get} from 'svelte/store';
import {directPlay,overviewOpen,playerView,scoreName} from '../playback/practice-state.ts';
import {reviewCount,repeatConflict,structureNotice,canUnpin,waveZoom,
  matchMessage,matchOptions} from './recording-controls.ts';
import {recordingInfo,recordingTime,recordingStatus,detectedMeter,cursorLead} from './recording-controls.ts';
import {waveWidth,zoomScroll} from './wave-zoom.ts';
import {tr} from '../i18n/i18n.ts';
import {fileId} from '../library/file-id.ts';
import {scorePrint} from './fingerprint.ts';
import {RecordingAudio} from './recording-audio.ts';
import {analysisWorker} from './worker-client.ts';
import {restoreOpening,uncheckedGap} from './picking.ts';
import {isHash} from './community-wire.ts';
import {communityTarget} from './community-client.ts';
import {bestMatches,type Match,type Profile,type MatchProvider} from './matching.ts';
import {indexMatch,localMatches} from './match-store.ts';
import {records,storeRecord} from '../progress/shared.ts';
import { RepeatPanel, analyzing } from './repeat-panel.ts';
import { repeatChoice, extendedSamples, type PracticeVersion } from './repeat.ts';
import { practiceWave } from './splice.ts';
import { VideoGuide } from './assistant.ts';
import {videoReference} from './video-reference.ts';
import { project, type Template } from './guide.ts';
import type { Youtube } from './youtube.ts';
import type { EventNote } from './align.ts';
import { TimeMap, validTranspose, type Bar } from './sync.ts';

const el = (id: string) => document.getElementById(id)!;
const input = (id: string) => el(id) as HTMLInputElement;
const barSelect = el('syncBar') as HTMLSelectElement;
const canvas = el('wave') as HTMLCanvasElement;
const surface = el('surface');
const view = el('waveView');
const position = el('wavePosition');
const stamp = (s: number) => Math.floor(s / 60) + ':' + (s % 60).toFixed(2).padStart(5,'0');


export class Editor {
  manualTranspose?:number;
  fingerprint?:import('./community-client.ts').CommunityTarget['fingerprint'];
  readonly local = new Audio();
  video?: Youtube;
  get audio(){return this.video?.readyState ? this.video : this.local;}
  onVideoClosed = ()=>{};
  map: TimeMap | null = null;
  private samples?:Float32Array;
  private loadingWave=false;
  private guide:VideoGuide;
  private active?:Template;
  private repeats:RepeatPanel;
  private original?:{map:TimeMap;fileUrl:string;plan:PracticeVersion};
  private events:EventNote[]=[];
  private preparing=false;
  private leadKey = '';
  private key = '';
  get arrangementKey(){return this.map?this.key:'';}
  readonly matchProviders:MatchProvider[]=[localMatches];
  private profile?:Profile;
  private matchRevision=0;
  private generation = 0;
  private worker?: Worker;
  private source?:RecordingAudio;
  private pendingProfile?:{profile:Profile;first:boolean};
  private handles: {bar:number; x:number; left:number; right:number}[] = [];
  private drag: {offset:number; start:number; moved:boolean} | null = null;
  private changed: () => void;
  private seek: (time:number) => void;

  readonly markers={
    analyze:() => this.worker ? this.cancelAnalysis() : this.analyze(),
    checkPhrase:()=>{
      const point=this.map?.anchors.find(a=>a.uncertain);
      if(!point) return;
      this.audio.pause();
      barSelect.selectedIndex=point.bar;
      this.showSelected();
      this.seek(point.seconds);
      this.center(point.seconds);
      this.draw();
    },
    review:() => {
      const review = this.map?.anchors.filter(a=>a.confidence !== undefined && a.confidence < .68);
      if (!review?.length) return;
      const a = review.find(a=>a.bar>barSelect.selectedIndex) ?? review[0];
      barSelect.selectedIndex = a.bar;
      this.showSelected();
      this.seek(a.seconds);
      this.center(a.seconds);
      this.draw();
    },
    pin:() => this.pin(this.audio.currentTime),
    setTime:() => this.pin(input('syncTime').valueAsNumber),
    unpin:() => {
      if (!this.map) return;
      const wasFixed=this.map.anchors.some(a=>a.bar===barSelect.selectedIndex && a.confidence===undefined);
      this.map.anchors = this.map.anchors.filter(a=>a.bar !== barSelect.selectedIndex);
      if(wasFixed) this.refitVideo();
      this.save();
    },
    syncReset:() => {
      if (!this.map || !confirm(tr('Reset all markers for this recording?'))) return;
      this.map.anchors = [];
      this.map.meter=undefined;
      this.map.transpose=0;
      this.active=undefined;
      this.save();
    },
    selectBar:() => {
      this.showSelected();
      this.center(this.selectedTime());
      this.draw();
    },
    jumpBar:() => this.seek(this.selectedTime()),
  };

  constructor(changed: () => void, seek: (time:number) => void) {
    this.changed = changed;
    this.seek = seek;
    this.repeats=new RepeatPanel(plan=>void this.enableRepeats(plan),()=>{this.disableRepeats();this.rememberVersion();},()=>{
      if(!this.original) return;
      this.audio.pause();
      const position=Math.max(0,this.original.plan.replays[0].to-3);
      this.seek(position);
      this.center(position);
    },()=>this.rememberVersion());
    this.guide=new VideoGuide(()=>{
      this.audio.pause();
      return this.audio.currentTime;
    },seconds=>{
      this.audio.pause();
      this.seek(seconds);
      this.center(seconds);
    },(template,anchors)=>{
      if(!this.video || !this.map) return;
      this.map.restore(anchors);
      this.active=template;
      this.save();
    });
    const slider=input('zoom');
    const level=()=>Math.log2(surface.clientWidth/view.clientWidth);
    const localX=(x:number)=>x-view.getBoundingClientRect().left;
    const fraction=(x:number)=>(view.scrollLeft+x)/surface.clientWidth;
    const zoom=(value:number,x:number,anchor=fraction(x))=>{
      if(!this.map || this.drag || !view.clientWidth)return;
      slider.valueAsNumber=value;
      this.resize();
      view.scrollLeft=zoomScroll(surface.clientWidth,view.clientWidth,anchor,x);
      this.draw();
    };
    const focus=()=>{
      const playhead=this.map?this.x(this.audio.currentTime)-view.scrollLeft:0;
      return playhead>=0 && playhead<view.clientWidth ? playhead : view.clientWidth/2;
    };
    slider.oninput=()=>zoom(slider.valueAsNumber,focus());
    el('zoomIn').onclick=()=>zoom(level()+1,focus());
    el('zoomOut').onclick=()=>zoom(level()-1,focus());
    el('zoomFit').onclick=()=>zoom(0,0);
    view.addEventListener('wheel',e=>{
      if(!this.map || !e.deltaY || e.shiftKey || Math.abs(e.deltaX)>Math.abs(e.deltaY))return;
      const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?view.clientWidth:1);
      const change=Math.max(-1,Math.min(1,-delta/(e.ctrlKey?40:250)));
      if(level()===0 && change<0 && !e.ctrlKey)return;
      e.preventDefault();
      zoom(level()+change,localX(e.clientX));
    },{passive:false});
    view.onscroll = () => this.draw();
    new ResizeObserver(()=>this.resize()).observe(view);
    const pointers=new Map<number,number>();
    let pan:{x:number;left:number;moved:boolean}|undefined;
    let pinch:{distance:number;level:number;anchor:number}|undefined;
    const gesture=()=>{
      const [a,b]=pointers.values();
      return {x:localX((a+b)/2),distance:Math.max(1,Math.abs(a-b))};
    };
    canvas.onpointerdown = e => {
      if (!this.map || e.button !== 0 || pointers.size>=2) return;
      canvas.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId,e.clientX);
      if(pointers.size===2){
        this.drag=null;
        pan=undefined;
        this.showSelected();
        this.draw();
        const {x,distance}=gesture();
        pinch={distance,level:level(),anchor:fraction(x)};
        return;
      }
      const x = e.clientX - view.getBoundingClientRect().left + view.scrollLeft;
      const y = e.clientY - canvas.getBoundingClientRect().top;
      const handle = y < 46 && this.handles.find(h => y <= 25
        ? x >= h.left && x <= h.right
        : Math.abs(h.x - x) <= 10);
      if (!handle || this.original || this.preparing) {
        pan={x:e.clientX,left:view.scrollLeft,moved:false};
        return;
      }
      barSelect.selectedIndex = handle.bar;
      this.showSelected();
      this.drag = {offset:x - handle.x, start:e.clientX, moved:false};
      this.draw();
    };
    canvas.onpointermove = e => {
      if(!pointers.has(e.pointerId)||!this.map)return;
      pointers.set(e.pointerId,e.clientX);
      if(pinch){
        const {x,distance}=gesture();
        zoom(pinch.level+Math.log2(distance/pinch.distance),x,pinch.anchor);
        return;
      }
      if(pan){
        const dx=e.clientX-pan.x;
        if(Math.abs(dx)>3)pan.moved=true;
        if(pan.moved)view.scrollLeft=pan.left-dx;
        return;
      }
      if (!this.drag || !this.map) return;
      if (Math.abs(e.clientX - this.drag.start) > 2) this.drag.moved = true;
      if (!this.drag.moved) return;
      const seconds = this.seconds(e, this.drag.offset);
      input('syncTime').value = seconds.toFixed(3);
      this.draw(seconds);
    };
    canvas.onpointerup = e => {
      if(!pointers.delete(e.pointerId))return;
      if(pinch){pinch=undefined;return;}
      if(pan){
        if(!pan.moved && this.map)this.seek(this.seconds(e));
        pan=undefined;
        return;
      }
      if(!this.map)return;
      const drag = this.drag;
      this.drag = null;
      if (drag?.moved) this.pin(this.seconds(e, drag.offset));
    };
    canvas.onpointercancel = canvas.onlostpointercapture = e => {
      if(!pointers.delete(e.pointerId))return;
      pinch=pan=undefined;
      this.drag=null;
      this.showSelected();
      this.draw();
    };
  }

  private rememberVersion(plan?:PracticeVersion){
    try { storeRecord(this.key+'.repeat',plan ? repeatChoice(plan) : 'original'); }
    catch { recordingStatus.set(tr('Selection could not be saved.')); }
  }

  private restoreVersion(){
    try {
      const plan=this.repeats.restore(records.getItem(this.key+'.repeat'));
      if(plan) void this.enableRepeats(plan);
    } catch { /* Storage is optional. */ }
  }

  private async enableRepeats(plan:PracticeVersion){
    if(!this.map || this.original || this.preparing || this.worker || document.body.dataset.mode==='rank') return;
    const generation=this.generation;
    this.audio.pause();
    this.preparing=true;
    this.repeats.state('busy',tr('Preparing practice version…'));
    try {
      let url='';
      if(!this.video){
        if(!this.source) throw Error(tr('Please reopen the recording.'));
        const bytes=await this.source.file.arrayBuffer();
        if(generation!==this.generation) return;
        const buffer=await new OfflineAudioContext(2,1,44100).decodeAudioData(bytes);
        if(generation!==this.generation) return;
        const wave=practiceWave(buffer,plan.replays);
        url=URL.createObjectURL(wave);
      }
      this.original={map:this.map,fileUrl:this.local.src,plan};
      plan.map.meter=this.map.meter;
      plan.map.transpose=this.map.transpose;
      this.map=plan.map;
      if(this.video) this.video.setReplays(plan.replays);
      else this.local.src=url;
      const extra=(plan.map.duration-this.original.map.duration).toFixed(2).replace('.',',');
      this.repeats.state('active',tr('Practice version active · +')+extra+' s · '+stamp(plan.map.duration)+
        (this.video?tr(' · YouTube may buffer briefly when jumping back.'):tr(' · Original file unchanged.')));
      this.refreshPlayback();
      this.rememberVersion(plan);
    } catch(e) {
      if(generation===this.generation){
        if(this.original) this.disableRepeats();
        this.repeats.state('idle',tr('Repeat unavailable. ')+(e as Error).message);
      }
    } finally {if(generation===this.generation) this.preparing=false;}
  }

  private disableRepeats(){
    if(!this.original) return;
    this.audio.pause();
    this.map=this.original.map;
    if(this.video) this.video.setReplays([]);
    else {
      URL.revokeObjectURL(this.local.src);
      this.local.src=this.original.fileUrl;
    }
    this.original=undefined;
    this.repeats.state('idle');
    this.refreshPlayback();
  }

  private refreshPlayback(){
    this.samples=undefined;
    view.scrollLeft=0;
    this.resize();
    this.showSelected();
    this.changed();
  }

  cancelAnalysis() {
    if (!this.worker) return;
    this.worker.terminate();
    this.worker = undefined;
    analyzing.set(false);
    if (this.map) this.status(tr('Analysis canceled'));
  }

  async analyze(reviewGaps=false) {
    this.matchRevision++;
    const map = this.map;
    if (!map || !this.source || document.body.dataset.mode === 'rank') return;
    this.cancelAnalysis();
    this.audio.pause();
    const fixed = map.anchors.filter(a=>a.confidence === undefined);
    const fail = (message:string) => {
      this.cancelAnalysis();
      this.status(message);
    };
    let worker:Worker|undefined;
    try {
      worker = this.worker = analysisWorker();
      analyzing.set(true);
      this.status(tr('Starting analysis…'));
      worker.onerror = ()=>{if(worker===this.worker) fail(tr('Could not start analysis.'));};
      worker.onmessage = ({data})=>{
        if (worker !== this.worker) return;
        if (data.status) return this.status(tr(data.status));
        if (data.error) return fail(tr(data.error));
        this.cancelAnalysis();
        try {
          map.restore(data.anchors);
          if(!reviewGaps){map.meter=data.meter;map.transpose=data.transpose??0;}
        }
        catch { return fail(tr('No clear bar sequence found.')); }
        const first=map.anchors[0];
        this.save(data.adjusted ? tr('Chord matching · ')+data.adjusted+tr(' markers adjusted')
          : first?.bar===0 ? map.bars[0].label+' · '+stamp(first.seconds) : undefined);
        this.restoreVersion();
      };
      const source=this.source;
      const {pcm,sound}=await source.analysis();
      if(worker!==this.worker || source!==this.source)return;
      this.finishProfile(sound);
      if(!this.profile)throw Error('Missing recording profile');
      worker.postMessage({pcm,id:this.profile.recordingId,estimated:source.estimated,
        manualTranspose:this.manualTranspose??(reviewGaps?map.transpose:undefined),
        review:reviewGaps?map.anchors:undefined,
        events:this.events,bars:map.bars,duration:map.duration,fixed});
    } catch { if(worker===this.worker)fail(tr('Analysis unavailable.')); }
  }

  async load(file: File, scoreId: string, bars: Bar[], events: EventNote[], estimated=false) {
    this.cancelAnalysis();
    this.matchRevision++;
    const generation = ++this.generation;
    this.preparing=false;
    if(!this.original) this.repeats.state('idle');
    recordingInfo.set(tr('Loading recording…'));
    const audio = new Audio();
    const url = URL.createObjectURL(file);
    try {
      const metadata = new Promise<void>((resolve,reject) => {
        audio.onloadedmetadata = () => resolve();
        audio.onerror = () => reject(new Error('Audio'));
      });
      audio.src = url;
      const [bytes] = await Promise.all([file.arrayBuffer(), metadata]);
      const id = await fileId(bytes);
      const source=new RecordingAudio(file,estimated);
      const duration=await source.duration(audio.duration);
      if (generation !== this.generation) return;
      if (!(duration > 0)) throw new Error('Duration');
      if(this.original){
        URL.revokeObjectURL(this.original.fileUrl);
        this.original=undefined;
      }
      this.source=source;
      this.samples=undefined;
      this.loadingWave=false;
      this.local.pause();
      if (this.local.src) URL.revokeObjectURL(this.local.src);
      this.local.src = url;
      this.attach(scoreId,id,bars,duration,file.name,events);
      return id;
    } catch {
      if (generation === this.generation) recordingInfo.set(tr('File not readable. Please select a browser supported audio format.'));
    } finally {
      if (url !== this.local.src) URL.revokeObjectURL(url);
    }
  }

  attach(scoreId:string,id:string,bars:Bar[],duration:number,name:string,events:EventNote[],localIds:string[]=[]) {
      this.events=events;
      this.repeats.state('idle');
      this.key = 'guitar-detect.sync.v1.' + scoreId + '.' + id;
      this.map = new TimeMap(bars,duration);
      this.leadKey='guitar-detect.cursor.'+scoreId+'.'+id;
      let lead=40;
      try {lead=Number(localStorage.getItem(this.leadKey)??40);} catch { /* session only */ }
      cursorLead.set(Number.isFinite(lead)?Math.max(-250,Math.min(250,lead)):40);
      barSelect.replaceChildren(...bars.map(b=>new Option(b.label)));
      input('zoom').value = '0';
      recordingInfo.set('');
      let restored=false;
      document.body.classList.add('recording');
      this.active=undefined;
      let first = false;
      try {
        const reference=this.video&&videoReference(records,scoreId,id,localIds,this.map);
        const pending=this.video&&records.getItem(this.key+'.reference');
        const data=reference??JSON.parse(records.getItem(this.key)??'[]');
        const videoData=this.video && data?.version===2;
        const legacy=this.map.restore(videoData ? data.anchors : data);
        if(!legacy)restoreOpening(this.map,events);
        const meter=records.getItem(this.key+'.meter');
        if(this.map.hasSync && (meter==='4/4'||meter==='3/4'||meter==='6/8'))this.map.meter=meter;
        const transpose=Number(records.getItem(this.key+'.transpose'));
        if(this.map.hasSync && validTranspose(transpose))this.map.transpose=transpose;
        first = !this.map.hasSync;
        if(legacy){
          first=true;
          this.status(tr('All bars restored. Check the sync.'));
        } else {
          if(videoData && data.template && typeof data.template.name==='string' && !data.template.skipped?.length){
            project(data.template,this.map,[]);
            this.active=data.template;
          }
          restored=this.map.hasSync;
          this.status(reference?tr('Markers loaded')+' · '+reference.template.name:
            this.map.anchors.length ? tr('Markers loaded') : tr('No pinned markers yet'));
        }
        if(reference)storeRecord(this.key,JSON.stringify(reference));
        if(pending&&pending!=='[]'){
          if(!restored)this.status(tr('Video timing differs. Check the first beat in the sync assistant.'));
          storeRecord(this.key+'.reference','[]');
        }
      } catch { this.status(tr('Could not load saved markers')); }
      if(this.video) this.guide.open(this.map,scoreId,this.active);
      try {
        if(!this.video)storeRecord(this.key+'.label',name+' · '+stamp(duration));
        if(records.getItem(this.key+'.duration')!==String(duration))storeRecord(this.key+'.duration',String(duration));
      }catch{ /* Playback can proceed without cached overview metadata. */ }
      this.repeats.update(this.map,events);
      communityTarget.set(undefined);
      this.profile=undefined;
      this.pendingProfile={first,profile:{version:1,scoreId,recordingId:id,duration,
        title:get(scoreName),structure:scorePrint(bars,events),sound:new Int8Array()}};
      matchMessage.set('');
      matchOptions.set([]);
      // Open the editor for a new pairing. Restored pairs respect the chosen view.
      if(!restored && !get(directPlay) && get(playerView)!=='edit')playerView.set('edit');
      else this.refreshSync();
      this.showSelected();
      this.changed();
      // A reset saves an empty array. Start locally without waiting for match providers.
      const anchors=this.map.anchors;
      const reviewGaps=!first && !this.video && this.source && !this.source.estimated &&
        document.body.dataset.mode!=='rank' && anchors.some((a,i)=>uncheckedGap(a,anchors[i+1]));
      if(this.video) this.finishProfile();
      else if(first || reviewGaps) void this.analyze(!first);
      if((!first && !reviewGaps) || this.video) this.restoreVersion();
      return first;
  }

  private finishProfile(sound?:Int8Array){
    if(!this.pendingProfile || !this.map)return;
    const {profile,first}=this.pendingProfile;
    this.pendingProfile=undefined;
    if(sound)profile.sound=sound;
    this.profile=profile;
    this.indexCurrent();
    const map=this.original?.map??this.map;
    const available=()=>this.profile===profile&&this.map===map&&!this.original&&!this.preparing&&
      !this.worker&&document.body.dataset.mode!=='rank';
    if(isHash(profile.scoreId))communityTarget.set({
      profile,bars:map.bars,fingerprint:this.fingerprint,
      markers:()=>available()?map.anchors:undefined,
      apply:proposal=>available()&&this.applyMatch(proposal,map)
    });
    void this.suggest(profile,map,first);
  }

  private indexCurrent(){
    if(!this.profile || !this.map || this.original) return;
    void indexMatch(this.profile,this.map.anchors).catch(()=>{
      matchMessage.set(tr('Local search index unavailable.'));
    });
  }

  private applyMatch(proposal:Match,map:TimeMap){
    if(this.map!==map || this.original || this.preparing || document.body.dataset.mode==='rank')return false;
    if(map.anchors.some(a=>a.confidence===undefined) &&
      !confirm(tr('Replace your pinned bar markers with the suggestion?')))return false;
    map.restore(proposal.anchors);
    restoreOpening(map,this.events);
    this.active=proposal.template;
    if(this.video&&this.profile)this.guide.open(map,this.profile.scoreId,this.active);
    this.save();
    if(proposal.candidate.origin!=='community')
      matchMessage.set(tr('Applied · ')+proposal.reason+' · '+map.anchors.length+tr(' markers'));
    return true;
  }

  private async suggest(profile:Profile,map:TimeMap,first:boolean){
    const revision=++this.matchRevision;
    matchOptions.set([]);
    matchMessage.set(tr('Searching library…'));
    const matches=await bestMatches(profile,map.bars,this.matchProviders);
    if(revision!==this.matchRevision || (this.map!==map && this.original?.map!==map)) return;
    if(matches.length){
      matchOptions.set(matches.map((m,i)=>{
        const id=m.candidate.recordingId;
        const label=m.candidate.origin==='community'?'Community · +'+(m.candidate.votes?.up??0):
          records.getItem('guitar-detect.sync.v1.'+m.candidate.id+'.label') || id.slice(0,19);
        const labelText=(i===0?'★ ':'')+label+' · '+m.reason+tr(' · Quality ')+Math.round(m.quality*100)+' %'+
          (m.offset?tr(' · Offset ')+m.offset.toFixed(1)+' s':'');
        return {label:labelText,apply:()=>this.applyMatch(m,map)};
      }));
    }
    if(!first){
      matchMessage.set(tr('Your own sync takes priority · ')+map.anchors.length+tr(' markers'));
      return;
    }
    if(this.video && matches[0]?.automatic && document.body.dataset.mode!=='rank'){
      this.applyMatch(matches[0],map);
      return;
    }
    matchMessage.set(matches.length?tr('Review suggestion'):tr('No matching reference found'));

  }

  close() {
    matchOptions.set([]);
    matchMessage.set('');
    communityTarget.set(undefined);
    this.profile=undefined;
    this.pendingProfile=undefined;
    this.matchRevision++;
    this.cancelAnalysis();
    this.source = undefined;
    if(this.original?.fileUrl) URL.revokeObjectURL(this.original.fileUrl);
    this.original=undefined;
    this.events=[];
    this.loadingWave=false;
    this.preparing=false;
    this.repeats.state('idle');
    this.active=undefined;
    this.generation++;
    const hadAudio = !!this.map;
    if (this.video) {
      this.video.destroy();
      this.video=undefined;
      this.onVideoClosed();
    }
    this.local.pause();
    if (this.local.src) URL.revokeObjectURL(this.local.src);
    this.local.removeAttribute('src');
    this.local.load();
    this.map = null;
    this.samples=undefined;
    recordingInfo.set('');
    this.refreshSync();
    document.body.classList.remove('recording');
    if (hadAudio) this.changed();
  }

  private status(text: string) {
    const anchors = this.map!.anchors;
    const map=this.map!;
    const difference=map.duration/map.bars[map.bars.length-1].time;
    const auto=anchors.filter(a=>a.confidence!==undefined);
    const symbols=new Set(this.events.filter(e=>e.untimed).map(e=>Math.round(e.time*1000)));
    const flexible=new Set<number>();
    map.bars.forEach((bar,i)=>{
      if(i && symbols.has(Math.round(bar.time*1000)) && symbols.has(Math.round(map.bars[i-1].time*1000))) flexible.add(i);
    });
    const repeats=map.repeatedBars();
    const gaps=auto.filter(a=>a.extraBars && !a.repeatBar);
    for(const i of repeats.keys())flexible.add(i);
    for(const a of gaps)flexible.add(a.bar);
    const anomaly=map.firstTempoAnomaly(flexible);
    const conflict=anchors.filter(a=>a.uncertain);
    repeatConflict.set(!!conflict.length);
    let range='';
    if(conflict.length){
      const start=conflict[0].bar;
      let end=start;
      for(const a of conflict.slice(1)){
        if(a.bar!==end+1) break;
        end=a.bar;
      }
      range=map.bars[start].label+tr(' to ')+map.bars[end].label;
    }
    const structure=conflict.length
      ? range+tr(' · The repeats may not fit the recording. All bars are included. Red markers are estimates.')
      : (difference<.75 || difference>1.3)
      ? tr('Large duration difference. Check that the tab and recording are the same version.')
      : anomaly ? tr('Unusual tempo change ')+anomaly.label+tr('. Check the markers. All bars are retained.') : '';
    const beyond=map.bars.slice(0,-1).find(b=>map.media(b.time)>=map.duration);
    const lead=map.media(map.bars[0].time);
    const notices=[structure];
    if(repeats.size)notices.push(tr('Play along with the repeats')+' · '+[...repeats].map(([i,r])=>
      map.bars[i].label+' ×'+r.count).join(', ')+'.');
    if(gaps.length)notices.push(tr('Extra time in the recording after')+' '+gaps.map(a=>
      map.bars[a.bar].label+' (+'+a.extraBars+')').join(', ')+'. '+tr('The cursor waits for the next bar.'));
    if(lead<-.05) notices.push(tr('Recording starts ')+(-lead).toFixed(2)+tr(' s after the first bar begins.'));
    if(beyond) notices.push(tr('Shortened ending · ')+beyond.label+tr(' and subsequent bars start after the recording ends.'));
    structureNotice.set(notices.filter(Boolean).join(' '));
    const uncertain = auto.filter(a=>a.confidence! < .68).length;
    reviewCount.set(uncertain);
    detectedMeter.set(map.meter);
    recordingStatus.set(text + ' · ' + auto.length + tr(' automatic · ') + (anchors.length-auto.length) + tr(' pinned'));
  }
  get canEditScore(){
    return !!this.map && !this.original && !this.preparing && get(playerView)==='edit' && document.body.dataset.mode==='tempo';
  }

  selectScoreBar(index:number, jump=false){
    if(!this.canEditScore || !this.map?.bars[index]) return;
    barSelect.selectedIndex=index;
    this.showSelected();
    const seconds=this.selectedTime();
    this.center(seconds);
    this.draw();
    if(jump) this.seek(seconds);
  }

  moveScoreBar(index:number,seconds:number){
    if(!this.canEditScore || !this.map?.bars[index]) return;
    barSelect.selectedIndex=index;
    this.center(seconds);
    this.pin(seconds,true);
  }

  saveLead(value:number){
    try { localStorage.setItem(this.leadKey,String(value)); } catch { /* session only */ }
  }

  refreshSync(){
    const open=!!this.map && !get(overviewOpen) && get(playerView)==='edit';
    el('syncPanel').hidden=!open;
    detectedMeter.set(this.map?.meter);
    document.body.classList.toggle('compactVideo',!!this.video && !open);
    if(open && this.map){
      this.resize();
      this.center(this.audio.currentTime);
      this.draw();
    }
  }

  private selectedTime() {
    return this.map!.media(this.map!.bars[barSelect.selectedIndex].time);
  }
  private showSelected() {
    if (!this.map) return;
    input('syncTime').value = this.selectedTime().toFixed(3);
    canUnpin.set(this.map.anchors.some(a=>a.bar===barSelect.selectedIndex));
  }
  private refitVideo(){
    if(!this.video || !this.active || !this.map) return;
    const fixed=this.map.anchors.filter(a=>a.confidence===undefined);
    this.map.restore(project(this.active,this.map,fixed).anchors);
  }
  private pin(seconds:number,fromScore=false) {
    if (!this.map) return;
    const index=barSelect.selectedIndex;
    const localEdit=this.source?.estimated && this.map.anchors.length===this.map.bars.length &&
      seconds>this.map.anchors[index-1]?.seconds && seconds<this.map.anchors[index+1]?.seconds &&
      this.events.some(e=>e.untimed && Math.abs(e.time-this.map!.bars[index].time)<.001);
    const recalculate = this.worker || this.map.anchors.some(a=>a.confidence !== undefined);
    if (this.map.pin(barSelect.selectedIndex,seconds,fromScore)) {
      this.refitVideo();
      this.save();
      if (recalculate && !localEdit && !this.video) this.analyze();
    }
    else {
      this.status(tr('Marker must be within the recording and between neighboring pinned markers'));
      this.showSelected();
      this.draw();
    }
  }
  private save(detail?:string) {
    this.matchRevision++;
    this.cancelAnalysis();
    this.audio.pause();
    this.repeats.update(this.map!,this.events);
    if(this.map!.hasSync) matchMessage.set(tr('Custom sync active · ')+this.map!.anchors.length+tr(' markers'));
    if(this.video) this.guide.reset();
    try {
      const anchors=this.map!.anchors;
      const data=this.video && this.active ? {version:2,template:this.active,anchors} : anchors;
      storeRecord(this.key,JSON.stringify(data));
      storeRecord(this.key+'.meter',this.map!.meter??'');
      storeRecord(this.key+'.transpose',String(this.map!.transpose));
      this.indexCurrent();
      this.status(detail ? detail+tr(' · Saved') : tr('Saved automatically'));
    } catch { this.status(tr('Active for this session only. Save failed.')); }
    this.showSelected();
    this.draw();
    this.changed();
  }
  private x(seconds:number) { return seconds / this.map!.duration * surface.clientWidth; }
  private seconds(e:PointerEvent, offset = 0) {
    const x = e.clientX - offset - view.getBoundingClientRect().left + view.scrollLeft;
    return Math.max(0, Math.min(1,x / surface.clientWidth)) * this.map!.duration;
  }
  center(seconds:number) { view.scrollLeft = this.x(seconds) - view.clientWidth/2; }
  private async loadWaveform(source:RecordingAudio){
    const visible=()=>source===this.source && !el('syncPanel').hidden && view.clientWidth>0;
    this.loadingWave=true;
    if(this.pendingProfile)matchMessage.set(tr('Loading recording…'));
    try {
      const [samples,{sound}]=await Promise.all([source.waveform(visible),source.analysis()]);
      if(source!==this.source)return;
      this.finishProfile(sound);
      if(!samples || !visible())return;
      const original=this.original;
      this.samples=original ? extendedSamples(samples,original.map.duration,original.plan.replays) : samples;
      this.draw();
    }catch{
      if(source===this.source && this.pendingProfile)matchMessage.set(tr('Analysis unavailable.'));
      if(visible())this.status(tr('Analysis unavailable.'));
    }finally{
      if(source===this.source)this.loadingWave=false;
    }
  }
  private resize() {
    if (!this.map || el('syncPanel').hidden || !view.clientWidth) return;
    if(this.source && !this.samples && !this.loadingWave)void this.loadWaveform(this.source);
    const slider=input('zoom');
    const limit=waveWidth(view.clientWidth,this.map.duration,Infinity);
    slider.max=String(Math.log2(limit/view.clientWidth));
    const width=waveWidth(view.clientWidth,this.map.duration,slider.valueAsNumber);
    surface.style.width=width+'px';
    const scale=Number((width/view.clientWidth).toFixed(2))+'×';
    waveZoom.set({scale,fit:width===view.clientWidth,limit:width>=limit});
    this.update(this.audio.currentTime,false);
    canvas.width = view.clientWidth * devicePixelRatio;
    canvas.height = 140 * devicePixelRatio;
    canvas.style.width = view.clientWidth + 'px';
    this.draw();
  }
  update(time:number, follow:boolean) {
    if (!this.map || el('syncPanel').hidden) return;
    const x = this.x(time);
    position.style.left = Math.min(surface.clientWidth-2,x) + 'px';
    if (follow && !this.drag && (x < view.scrollLeft || x > view.scrollLeft + view.clientWidth - 4)) view.scrollLeft = x - 30;
    recordingTime.set(stamp(time));
  }
  private draw(preview?:number) {
    const map = this.map;
    if (!map || el('syncPanel').hidden || !view.clientWidth) return;
    const ctx = canvas.getContext('2d')!;
    const w = view.clientWidth, left = view.scrollLeft;
    const samples=this.samples;
    const step = (samples?.length??0) / surface.clientWidth;
    ctx.setTransform(devicePixelRatio,0,0,devicePixelRatio,0,0);
    ctx.clearRect(0,0,w,140);
    if(this.video) {
      ctx.fillStyle='#365567';
      const unit=10**Math.ceil(Math.log10(map.duration*25/surface.clientWidth));
      const spacing=this.x(unit);
      for(let x=-(left%spacing);x<w;x+=spacing) ctx.fillRect(x,70,1,22);
      ctx.fillRect(0,81,w,1);
    }
    if(this.original){
      let offset=0;
      for(const r of this.original.plan.replays){
        ctx.fillStyle='rgba(255,185,69,.22)';
        ctx.fillRect(this.x(r.to+offset)-left,0,this.x(r.to-r.from),140);
        offset+=r.to-r.from;
      }
    }
    ctx.fillStyle = '#64cfbf';
    for (let i=0;samples && i<w;i++) {
      let peak=0;
      for(let j=Math.floor((left+i)*step);j<Math.min(samples.length,(left+i+1)*step);j++) peak=Math.max(peak,samples[j]);
      ctx.fillRect(i,81-peak*40,1,1+peak*80);
    }
    ctx.font = '12px system-ui';
    // Repeated passes follow the two neighboring anchors. Distinguish their
    // downbeats from the solid, draggable score markers.
    ctx.save();
    ctx.setLineDash([4,3]);
    ctx.strokeStyle=ctx.fillStyle='#b9daff';
    for(const [,r] of map.repeatedBars()){
      for(let pass=1;pass<r.count;pass++){
        const x=this.x(r.start+pass*r.span)-left;
        if(x<0||x>w)continue;
        ctx.beginPath();
        ctx.moveTo(x,25);
        ctx.lineTo(x,122);
        ctx.stroke();
        if(this.x(r.span)>34)ctx.fillText('↻'+(pass+1),x-7,19);
      }
    }
    ctx.restore();
    const pinned = new Map(map.anchors.map(a=>[a.bar,a.confidence]));
    this.handles = [];
    let last = -Infinity;
    const drawBar = (b: Bar,i:number) => {
      const selected = barSelect.selectedIndex === i;
      const x = this.x(selected && preview !== undefined ? preview : map.media(b.time)) - left;
      const quality = pinned.get(i);
      const manual = pinned.has(i) && quality === undefined;
      if (x < -1 || x > w+1 || (!selected && !manual && x-last<32)) return;
      last = x;
      ctx.fillStyle = manual ? '#68baff' : quality === undefined ? '#a1b3c5'
        : quality >= .68 ? '#58e1a0' : quality >= .45 ? '#ffe07c' : '#ff8585';
      ctx.fillRect(Math.min(w-2,x),24,selected ? 2:1,98);
      const label = b.label.replace(tr('Bar '),'');
      const width = ctx.measureText(label).width+10;
      const start = Math.max(0,Math.min(w-width,x-4));
      this.handles.push({bar:i, x:left+x, left:left+start, right:left+start+width});
      ctx.fillRect(start,4,width,21);
      if (selected) {
        ctx.strokeStyle = '#fff';
        ctx.strokeRect(start+.5,4.5,width-1,20);
      }
      ctx.fillStyle = '#10212b';
      ctx.fillText(label,start+5,19);
    };
    map.bars.forEach((b,i)=>{ if (i!==barSelect.selectedIndex) drawBar(b,i); });
    drawBar(map.bars[barSelect.selectedIndex],barSelect.selectedIndex);
    this.handles.reverse(); // Hit-test foreground labels first.
    ctx.fillStyle='#b8cbd8';
    for(let i=0;i<w-60;i+=112) ctx.fillText(stamp((left+i)*map.duration/surface.clientWidth),i+3,136);
    this.update(this.audio.currentTime,false);
  }
}
