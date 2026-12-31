import {recordingInfo,recordingTime,recordingStatus,detectedMeter,hasLocalRecording,syncVisible,cursorLead} from './recording-controls.ts';
import {waveWidth,zoomScroll} from './wave-zoom.ts';
import {tr} from './i18n.ts';
import {fileId} from './file-id.ts';
import {fingerprint,scorePrint} from './fingerprint.ts';
import {bestMatches,type Match,type Profile,type MatchProvider} from './matching.ts';
import {indexMatch,localMatches} from './match-store.ts';
import {records,storeRecord} from './shared.ts';
import { RepeatPanel } from './repeat-panel.ts';
import { repeatChoice, extendedSamples, type PracticeVersion } from './repeat.ts';
import { practiceWave } from './splice.ts';
import { VideoGuide } from './assistant.ts';
import { project, type Template } from './guide.ts';
import type { Youtube } from './youtube.ts';
import type { EventNote } from './align.ts';
import { TimeMap, peaks, type Bar } from './sync.ts';

const el = (id: string) => document.getElementById(id)!;
const input = (id: string) => el(id) as HTMLInputElement;
const barSelect = el('syncBar') as HTMLSelectElement;
const canvas = el('wave') as HTMLCanvasElement;
const surface = el('surface');
const view = el('waveView');
const position = el('wavePosition');
const stamp = (s: number) => Math.floor(s / 60) + ':' + (s % 60).toFixed(2).padStart(5,'0');


export class Editor {
  readonly local = new Audio();
  video?: Youtube;
  get audio(){return this.video?.readyState ? this.video : this.local;}
  onVideoClosed = ()=>{};
  map: TimeMap | null = null;
  private samples:Float32Array = new Float32Array(0);
  private guide:VideoGuide;
  private active?:Template;
  private repeats:RepeatPanel;
  private original?:{map:TimeMap;samples:Float32Array;fileUrl:string;plan:PracticeVersion};
  private file?:File;
  private events:EventNote[]=[];
  private preparing=false;
  private leadKey = '';
  private key = '';
  readonly matchProviders:MatchProvider[]=[localMatches];
  private profile?:Profile;
  private matchRevision=0;
  private generation = 0;
  private worker?: Worker;
  private source?: {pcm:Blob; events:EventNote[]; id:string; estimated:boolean};
  private handles: {bar:number; x:number; left:number; right:number}[] = [];
  private drag: {offset:number; start:number; moved:boolean} | null = null;
  private changed: () => void;
  private seek: (time:number) => void;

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
      (el('guide') as HTMLDetailsElement).open=false;
    });
    el('compactVideo').onclick=()=>this.toggleSync();
    el('analyze').onclick = () => this.worker ? this.cancelAnalysis() : this.analyze();
    el('checkPhrase').onclick=()=>{
      const point=this.map?.anchors.find(a=>a.uncertain);
      if(!point) return;
      this.audio.pause();
      barSelect.selectedIndex=point.bar;
      this.showSelected();
      this.seek(point.seconds);
      this.center(point.seconds);
      this.draw();
    };
    el('review').onclick = () => {
      const review = this.map?.anchors.filter(a=>a.confidence !== undefined && a.confidence < .68);
      if (!review?.length) return;
      const a = review.find(a=>a.bar>barSelect.selectedIndex) ?? review[0];
      barSelect.selectedIndex = a.bar;
      this.showSelected();
      this.seek(a.seconds);
      this.center(a.seconds);
      this.draw();
    };
    el('pin').onclick = () => this.pin(this.audio.currentTime);
    el('setTime').onclick = () => this.pin(input('syncTime').valueAsNumber);
    el('unpin').onclick = () => {
      if (!this.map) return;
      const wasFixed=this.map.anchors.some(a=>a.bar===barSelect.selectedIndex && a.confidence===undefined);
      this.map.anchors = this.map.anchors.filter(a=>a.bar !== barSelect.selectedIndex);
      if(wasFixed) this.refitVideo();
      this.save();
    };
    el('syncReset').onclick = () => {
      if (!this.map || !confirm(tr('Reset all markers for this recording?'))) return;
      this.map.anchors = [];
      this.map.meter=undefined;
      this.active=undefined;
      this.save();
    };
    barSelect.onchange = () => {
      this.showSelected();
      this.center(this.selectedTime());
      this.draw();
    };
    el('jumpBar').onclick = () => this.seek(this.selectedTime());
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
      const samples=extendedSamples(this.samples,this.map.duration,plan.replays);
      if(!this.video){
        if(!this.file) throw Error(tr('Please reopen the recording.'));
        const bytes=await this.file.arrayBuffer();
        if(generation!==this.generation) return;
        const buffer=await new OfflineAudioContext(2,1,44100).decodeAudioData(bytes);
        if(generation!==this.generation) return;
        const wave=practiceWave(buffer,plan.replays);
        url=URL.createObjectURL(wave);
      }
      this.original={map:this.map,samples:this.samples,fileUrl:this.local.src,plan};
      this.samples=samples;
      plan.map.meter=this.map.meter;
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
    this.samples=this.original.samples;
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
    view.scrollLeft=0;
    this.resize();
    this.showSelected();
    this.changed();
  }

  cancelAnalysis() {
    if (!this.worker) return;
    this.worker.terminate();
    this.worker = undefined;
    el('repeatPanel').hidden=false;
    el('analyze').textContent = tr('Sync automatically');
    if (this.map) this.status(tr('Analysis canceled'));
  }

  private analyze() {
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
    try {
      const worker = this.worker = new Worker(new URL('./sync-worker.js?v=3',import.meta.url),{type:'module'});
      el('repeatPanel').hidden=true;
      el('analyze').textContent = tr('Cancel analysis');
      this.status(tr('Starting analysis…'));
      worker.onerror = ()=>{if(worker===this.worker) fail(tr('Could not start analysis.'));};
      worker.onmessage = ({data})=>{
        if (worker !== this.worker) return;
        if (data.status) return this.status(tr(data.status));
        if (data.error) return fail(tr(data.error));
        this.cancelAnalysis();
        try { map.restore(data.anchors); map.meter=data.meter; }
        catch { return fail(tr('No clear bar sequence found.')); }
        this.save(data.adjusted===undefined ? undefined :
          tr('Chord matching · ')+data.adjusted+tr(' markers adjusted'));
        this.restoreVersion();
      };
      worker.postMessage({...this.source, bars:map.bars, duration:map.duration, fixed});
    } catch { fail(tr('Analysis unavailable.')); }
  }

  async load(file: File, scoreId: string, bars: Bar[], events: EventNote[], estimated=false) {
    this.cancelAnalysis();
    this.matchRevision++;
    const generation = ++this.generation;
    this.preparing=false;
    if(!this.original) this.repeats.state('idle');
    recordingInfo.set(tr('Calculating waveform…'));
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
      const decoded = await new OfflineAudioContext(1,1,22050).decodeAudioData(bytes);
      if (generation !== this.generation) return;
      const duration = Number.isFinite(audio.duration) ? audio.duration : decoded.duration;
      if (!(duration > 0)) throw new Error('Duration');
      if(this.original){
        URL.revokeObjectURL(this.original.fileUrl);
        this.original=undefined;
      }
      this.file=file;
      this.samples = peaks(decoded);
      const mono = new Float32Array(decoded.length);
      for (let c=0;c<decoded.numberOfChannels;c++) {
        const channel=decoded.getChannelData(c);
        for (let i=0;i<mono.length;i++) mono[i]+=channel[i]/decoded.numberOfChannels;
      }
      this.source = {pcm:new Blob([mono]),events,id,estimated};
      this.local.pause();
      if (this.local.src) URL.revokeObjectURL(this.local.src);
      this.local.src = url;
      this.attach(scoreId,id,bars,duration,file.name,events,fingerprint(mono));
      return id;
    } catch {
      if (generation === this.generation) recordingInfo.set(tr('File not readable. Please select a browser supported audio format.'));
    } finally {
      if (url !== this.local.src) URL.revokeObjectURL(url);
    }
  }

  attach(scoreId:string,id:string,bars:Bar[],duration:number,name:string,events:EventNote[],sound:Int8Array=new Int8Array()) {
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
      recordingInfo.set(name + ' · ' + stamp(duration));
      let restored=false;
      document.body.classList.add('recording');
      this.active=undefined;
      let first = false;
      try {
        const saved = records.getItem(this.key);
        const data=JSON.parse(saved ?? '[]');
        const videoData=this.video && data?.version===2;
        const legacy=this.map.restore(videoData ? data.anchors : data);
        const meter=records.getItem(this.key+'.meter');
        if(this.map.hasSync && (meter==='4/4'||meter==='3/4'||meter==='6/8'))this.map.meter=meter;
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
          this.status(this.map.anchors.length ? tr('Markers loaded') : tr('No pinned markers yet'));
        }
      } catch { this.status(tr('Could not load saved markers')); }
      if(this.video) this.guide.open(this.map,scoreId,this.active);
      else {
        try { storeRecord(this.key+'.label',name+' · '+stamp(duration)); }
        catch { /* Older recordings can still be identified by their hash. */ }
      }
      this.repeats.update(this.map,events);
      this.showSync(!restored);
      this.showSelected();
      this.changed();
      const profile:Profile={version:1,scoreId,recordingId:id,duration,
        title:el('title').textContent??'',structure:scorePrint(bars,events),sound};
      this.profile=profile;
      this.indexCurrent();
      // A reset saves an empty array. Start locally without waiting for match providers.
      if(first && !this.video) this.analyze();
      void this.suggest(profile,this.map,first);
      if(!first || this.video) this.restoreVersion();
      return first;
  }

  private indexCurrent(){
    if(!this.profile || !this.map || this.original) return;
    void indexMatch(this.profile,this.map.anchors).catch(()=>{
      el('matchInfo').textContent=tr('Local search index unavailable.');
    });
  }

  private async suggest(profile:Profile,map:TimeMap,first:boolean){
    const revision=++this.matchRevision;
    const panel=el('matchPanel'),info=el('matchInfo'),button=el('applyMatch');
    const select=el('matchChoice') as HTMLSelectElement;
    panel.hidden=false;
    button.hidden=select.hidden=true;
    info.textContent=tr('Searching library…');
    const matches=await bestMatches(profile,map.bars,this.matchProviders);
    if(revision!==this.matchRevision || (this.map!==map && this.original?.map!==map)) return;
    const apply=(proposal:Match)=>{
      if(this.map!==map || this.original || this.preparing || document.body.dataset.mode==='rank') return;
      if(map.anchors.some(a=>a.confidence===undefined) &&
         !confirm(tr('Replace your pinned bar markers with the suggestion?'))) return;
      map.restore(proposal.anchors);
      this.active=undefined;
      this.save();
      info.textContent=tr('Applied · ')+proposal.reason+' · '+map.anchors.length+tr(' markers');
    };
    if(matches.length){
      select.replaceChildren(...matches.map((m,i)=>{
        const id=m.candidate.recordingId;
        const label=records.getItem('guitar-detect.sync.v1.'+m.candidate.id+'.label') || id.slice(0,19);
        return new Option((i===0?'★ ':'')+label+' · '+m.reason+tr(' · Quality ')+Math.round(m.quality*100)+' %'+
          (m.offset?tr(' · Offset ')+m.offset.toFixed(1)+' s':''),String(i));
      }));
      button.hidden=select.hidden=false;
      button.onclick=()=>apply(matches[select.selectedIndex]);
    }
    if(!first){
      info.textContent=tr('Your own sync takes priority · ')+map.anchors.length+tr(' markers');
      return;
    }
    if(this.video && matches[0]?.automatic && document.body.dataset.mode!=='rank'){
      apply(matches[0]);
      return;
    }
    info.textContent=matches.length?tr('Review suggestion'):tr('No matching reference found');

  }

  close() {
    this.profile=undefined;
    this.matchRevision++;
    this.cancelAnalysis();
    this.source = undefined;
    if(this.original?.fileUrl) URL.revokeObjectURL(this.original.fileUrl);
    this.original=undefined;
    this.events=[];
    this.file=undefined;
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
    this.samples = new Float32Array(0);
    recordingInfo.set('');
    this.showSync(false);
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
    const anomaly=map.firstTempoAnomaly(flexible);
    const conflict=anchors.filter(a=>a.uncertain);
    el('checkPhrase').hidden=!conflict.length;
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
    el('structureInfo').textContent=conflict.length
      ? range+tr(' · The repeats may not fit the recording. All bars are included. Red markers are estimates.')
      : (difference<.75 || difference>1.3)
      ? tr('Large duration difference. Check that the tab and recording are the same version.')
      : anomaly ? tr('Unusual tempo change ')+anomaly.label+tr('. Check the markers. All bars are retained.') : '';
    const beyond=map.bars.slice(0,-1).find(b=>map.media(b.time)>=map.duration);
    const lead=map.media(map.bars[0].time);
    const notices=[el('structureInfo').textContent];
    if(lead<-.05) notices.push(tr('Recording starts ')+(-lead).toFixed(2)+tr(' s after the first bar begins.'));
    if(beyond) notices.push(tr('Shortened ending · ')+beyond.label+tr(' and subsequent bars start after the recording ends.'));
    el('structureInfo').textContent=notices.filter(Boolean).join(' ');
    const uncertain = auto.filter(a=>a.confidence! < .68).length;
    el('review').hidden = !uncertain;
    el('review').textContent = tr('Review (') + uncertain + ')';
    detectedMeter.set(map.meter);
    recordingStatus.set(text + ' · ' + auto.length + tr(' automatic · ') + (anchors.length-auto.length) + tr(' pinned'));
  }
  get canEditScore(){
    return !!this.map && !this.original && !this.preparing && document.body.dataset.mode==='tempo';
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

  toggleSync(){ this.showSync(!!el('syncPanel').hidden); }

  private showSync(open:boolean){
    el('syncPanel').hidden=!open;
    syncVisible.set(open);
    hasLocalRecording.set(!!this.map && !this.video);
    detectedMeter.set(this.map?.meter);
    const button=el('compactVideo');
    button.hidden=!this.map || !this.video;
    document.body.classList.toggle('compactVideo',!!this.video && !open);
    button.setAttribute('aria-expanded',String(open));
    button.textContent=open?tr('Hide timeline'):tr('Show timeline');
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
    (el('unpin') as HTMLButtonElement).disabled = !this.map.anchors.some(a=>a.bar === barSelect.selectedIndex);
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
    if(this.map!.hasSync) el('matchInfo').textContent=tr('Custom sync active · ')+this.map!.anchors.length+tr(' markers');
    if(this.video) this.guide.reset();
    try {
      const anchors=this.map!.anchors;
      const data=this.video && this.active ? {version:2,template:this.active,anchors} : anchors;
      storeRecord(this.key,JSON.stringify(data));
      storeRecord(this.key+'.meter',this.map!.meter??'');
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
  private resize() {
    if (!this.map || !view.clientWidth) return;
    const slider=input('zoom');
    const limit=waveWidth(view.clientWidth,this.map.duration,Infinity);
    slider.max=String(Math.log2(limit/view.clientWidth));
    const width=waveWidth(view.clientWidth,this.map.duration,slider.valueAsNumber);
    surface.style.width=width+'px';
    const scale=Number((width/view.clientWidth).toFixed(2))+'×';
    el('waveScale').textContent=scale;
    slider.setAttribute('aria-valuetext',scale);
    (el('zoomOut') as HTMLButtonElement).disabled=width===view.clientWidth;
    (el('zoomFit') as HTMLButtonElement).disabled=width===view.clientWidth;
    (el('zoomIn') as HTMLButtonElement).disabled=width>=limit;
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
    if (!map || !view.clientWidth) return;
    const ctx = canvas.getContext('2d')!;
    const w = view.clientWidth, left = view.scrollLeft;
    const step = this.samples.length / surface.clientWidth;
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
    for (let i=0;this.samples.length && i<w;i++) {
      let peak=0;
      for(let j=Math.floor((left+i)*step);j<Math.min(this.samples.length,(left+i+1)*step);j++) peak=Math.max(peak,this.samples[j]);
      ctx.fillRect(i,81-peak*40,1,1+peak*80);
    }
    ctx.font = '12px system-ui';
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
