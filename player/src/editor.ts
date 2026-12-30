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
    el('detach').onclick = () => this.close();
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
      if (!this.map || !confirm(tr('Alle gesetzten Marken für diese Aufnahme zurücksetzen?'))) return;
      this.map.anchors = [];
      this.active=undefined;
      this.save();
    };
    barSelect.onchange = () => {
      this.showSelected();
      this.center(this.selectedTime());
      this.draw();
    };
    el('jumpBar').onclick = () => this.seek(this.selectedTime());
    input('zoom').oninput = () => {
      this.resize();
      this.center(this.audio.currentTime);
    };
    view.onscroll = () => this.draw();
    new ResizeObserver(()=>this.resize()).observe(view);
    canvas.onpointerdown = e => {
      if (!this.map || e.button !== 0) return;
      const x = e.clientX - view.getBoundingClientRect().left + view.scrollLeft;
      const y = e.clientY - canvas.getBoundingClientRect().top;
      const handle = y < 46 && this.handles.find(h => y <= 25
        ? x >= h.left && x <= h.right
        : Math.abs(h.x - x) <= 10);
      if (!handle || this.original || this.preparing) { this.seek(this.seconds(e)); return; }
      barSelect.selectedIndex = handle.bar;
      this.showSelected();
      this.drag = {offset:x - handle.x, start:e.clientX, moved:false};
      canvas.setPointerCapture(e.pointerId);
      this.draw();
    };
    canvas.onpointermove = e => {
      if (!this.drag || !this.map) return;
      if (Math.abs(e.clientX - this.drag.start) > 2) this.drag.moved = true;
      if (!this.drag.moved) return;
      const seconds = this.seconds(e, this.drag.offset);
      input('syncTime').value = seconds.toFixed(3);
      this.draw(seconds);
    };
    canvas.onpointerup = e => {
      const drag = this.drag;
      this.drag = null;
      if (drag?.moved) this.pin(this.seconds(e, drag.offset));
    };
    canvas.onpointercancel = () => { this.drag = null; this.showSelected(); this.draw(); };
  }

  private rememberVersion(plan?:PracticeVersion){
    try { storeRecord(this.key+'.repeat',plan ? repeatChoice(plan) : 'original'); }
    catch { el('syncStatus').textContent=tr('Auswahl konnte nicht gespeichert werden.'); }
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
    this.repeats.state('busy',tr('Übungsfassung wird vorbereitet …'));
    try {
      let url='';
      const samples=extendedSamples(this.samples,this.map.duration,plan.replays);
      if(!this.video){
        if(!this.file) throw Error(tr('Bitte die Aufnahme erneut öffnen.'));
        const bytes=await this.file.arrayBuffer();
        if(generation!==this.generation) return;
        const buffer=await new OfflineAudioContext(2,1,44100).decodeAudioData(bytes);
        if(generation!==this.generation) return;
        const wave=practiceWave(buffer,plan.replays);
        url=URL.createObjectURL(wave);
      }
      this.original={map:this.map,samples:this.samples,fileUrl:this.local.src,plan};
      this.samples=samples;
      this.map=plan.map;
      if(this.video) this.video.setReplays(plan.replays);
      else this.local.src=url;
      const extra=(plan.map.duration-this.original.map.duration).toFixed(2).replace('.',',');
      this.repeats.state('active',tr('Übungsfassung aktiv · +')+extra+' s · '+stamp(plan.map.duration)+
        (this.video?tr(' · YouTube kann beim Zurückspringen kurz puffern.'):tr(' · Originaldatei unverändert.')));
      this.refreshPlayback();
      this.rememberVersion(plan);
    } catch(e) {
      if(generation===this.generation){
        if(this.original) this.disableRepeats();
        this.repeats.state('idle',tr('Wiederholung nicht verfügbar. ')+(e as Error).message);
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
    el('analyze').textContent = tr('Automatisch synchronisieren');
    if (this.map) this.status(tr('Analyse abgebrochen'));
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
      const worker = this.worker = new Worker(new URL('./sync-worker.js',import.meta.url),{type:'module'});
      el('repeatPanel').hidden=true;
      el('analyze').textContent = tr('Analyse abbrechen');
      this.status(tr('Analyse starten …'));
      worker.onerror = ()=>{if(worker===this.worker) fail(tr('Analyse konnte nicht gestartet werden.'));};
      worker.onmessage = ({data})=>{
        if (worker !== this.worker) return;
        if (data.status) return this.status(tr(data.status));
        if (data.error) return fail(tr(data.error));
        this.cancelAnalysis();
        try { map.restore(data.anchors); }
        catch { return fail(tr('Keine eindeutige Taktfolge gefunden.')); }
        this.save(data.adjusted===undefined ? undefined :
          tr('Akkordabgleich · ')+data.adjusted+tr(' Marken nachjustiert'));
        this.restoreVersion();
      };
      worker.postMessage({...this.source, bars:map.bars, duration:map.duration, fixed});
    } catch { fail(tr('Analyse nicht verfügbar.')); }
  }

  async load(file: File, scoreId: string, bars: Bar[], events: EventNote[], estimated=false) {
    this.cancelAnalysis();
    this.matchRevision++;
    const generation = ++this.generation;
    this.preparing=false;
    if(!this.original) this.repeats.state('idle');
    el('audioInfo').textContent = tr('Wellenform wird berechnet …');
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
      if (generation === this.generation) el('audioInfo').textContent = tr('Datei nicht lesbar. Bitte ein vom Browser unterstütztes Audioformat wählen.');
    } finally {
      if (url !== this.local.src) URL.revokeObjectURL(url);
    }
  }

  attach(scoreId:string,id:string,bars:Bar[],duration:number,name:string,events:EventNote[],sound:Int8Array=new Int8Array()) {
      this.events=events;
      this.repeats.state('idle');
      this.key = 'guitar-detect.sync.v1.' + scoreId + '.' + id;
      this.map = new TimeMap(bars,duration);
      const lead=input('cursorOffset');
      const key='guitar-detect.cursor.'+scoreId+'.'+id;
      try {lead.value=localStorage.getItem(key)??'40';} catch {lead.value='40';}
      const showLead=()=>{
        el('cursorValue').textContent=(lead.valueAsNumber>0?'+':'')+lead.value+' ms';
        lead.setAttribute('aria-valuetext',Math.abs(lead.valueAsNumber)+tr(' Millisekunden ')+(lead.valueAsNumber<0?tr('später'):tr('früher')));
      };
      showLead();
      lead.oninput=showLead;
      lead.onchange=()=>{try{localStorage.setItem(key,lead.value);}catch{ /* session only */ }};
      barSelect.replaceChildren(...bars.map(b=>new Option(b.label)));
      input('zoom').value = '0';
      el('audioInfo').textContent = name + ' · ' + stamp(duration);
      el('syncPanel').hidden = false;
      document.body.classList.add('recording');
      this.active=undefined;
      let first = false;
      try {
        const saved = records.getItem(this.key);
        const data=JSON.parse(saved ?? '[]');
        const videoData=this.video && data?.version===2;
        const legacy=this.map.restore(videoData ? data.anchors : data);
        first = !this.map.hasSync;
        if(legacy){
          first=true;
          this.status(tr('Alle Takte wiederhergestellt. Bitte Synchronisation prüfen.'));
        } else {
          if(videoData && data.template && typeof data.template.name==='string' && !data.template.skipped?.length){
            project(data.template,this.map,[]);
            this.active=data.template;
          }
          this.status(this.map.anchors.length ? tr('Marken geladen') : tr('Noch keine festen Marken'));
        }
      } catch { this.status(tr('Gespeicherte Marken konnten nicht geladen werden')); }
      if(this.video) this.guide.open(this.map,scoreId,this.active);
      else {
        try { storeRecord(this.key+'.label',name+' · '+stamp(duration)); }
        catch { /* Older recordings can still be identified by their hash. */ }
      }
      this.repeats.update(this.map,events);
      this.resize();
      view.scrollLeft = 0;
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
      el('matchInfo').textContent=tr('Lokaler Suchindex nicht verfügbar.');
    });
  }

  private async suggest(profile:Profile,map:TimeMap,first:boolean){
    const revision=++this.matchRevision;
    const panel=el('matchPanel'),info=el('matchInfo'),button=el('applyMatch');
    const select=el('matchChoice') as HTMLSelectElement;
    panel.hidden=false;
    button.hidden=select.hidden=true;
    info.textContent=tr('Bibliothek wird verglichen …');
    const matches=await bestMatches(profile,map.bars,this.matchProviders);
    if(revision!==this.matchRevision || (this.map!==map && this.original?.map!==map)) return;
    const apply=(proposal:Match)=>{
      if(this.map!==map || this.original || this.preparing || document.body.dataset.mode==='rank') return;
      if(map.anchors.some(a=>a.confidence===undefined) &&
         !confirm(tr('Eigene feste Taktmarken durch den Vorschlag ersetzen?'))) return;
      map.restore(proposal.anchors);
      this.active=undefined;
      this.save();
      info.textContent=tr('Übernommen · ')+proposal.reason+' · '+map.anchors.length+tr(' Marken');
    };
    if(matches.length){
      select.replaceChildren(...matches.map((m,i)=>{
        const id=m.candidate.recordingId;
        const label=records.getItem('guitar-detect.sync.v1.'+m.candidate.id+'.label') || id.slice(0,19);
        return new Option((i===0?'★ ':'')+label+' · '+m.reason+tr(' · Qualität ')+Math.round(m.quality*100)+' %'+
          (m.offset?tr(' · Versatz ')+m.offset.toFixed(1)+' s':''),String(i));
      }));
      button.hidden=select.hidden=false;
      button.onclick=()=>apply(matches[select.selectedIndex]);
    }
    if(!first){
      info.textContent=tr('Eigene Synchronisation hat Vorrang · ')+map.anchors.length+tr(' Marken');
      return;
    }
    if(this.video && matches[0]?.automatic && document.body.dataset.mode!=='rank'){
      apply(matches[0]);
      return;
    }
    info.textContent=matches.length?tr('Vorschlag bitte prüfen'):tr('Keine passende Vorlage gefunden');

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
    el('audioInfo').textContent = '';
    el('syncPanel').hidden = true;
    document.body.classList.remove('recording');
    if (hadAudio) this.changed();
  }

  private status(text: string) {
    const anchors = this.map!.anchors;
    const map=this.map!;
    const difference=map.duration/map.bars[map.bars.length-1].time;
    const auto=anchors.filter(a=>a.confidence!==undefined);
    const anomaly=map.firstTempoAnomaly();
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
      range=map.bars[start].label+tr(' bis ')+map.bars[end].label;
    }
    el('structureInfo').textContent=conflict.length
      ? range+tr(' · Die Wiederholungen passen zeitlich nicht sicher zur Aufnahme. Alle Takte sind enthalten. Die roten Marken sind Näherungen.')
      : (difference<.75 || difference>1.3)
      ? tr('Starker Längenunterschied. Bitte prüfen, ob Tabulatur und Aufnahme dieselbe Fassung sind.')
      : anomaly ? tr('Auffälliger Tempoverlauf ab ')+anomaly.label+tr('. Bitte Marken prüfen. Alle Takte bleiben erhalten.') : '';
    const beyond=map.bars.slice(0,-1).find(b=>map.media(b.time)>=map.duration);
    const lead=map.media(map.bars[0].time);
    const notices=[el('structureInfo').textContent];
    if(lead<-.05) notices.push(tr('Aufnahme beginnt ')+(-lead).toFixed(2)+tr(' s nach dem ersten Taktanfang.'));
    if(beyond) notices.push(tr('Verkürztes Ende · ')+beyond.label+tr(' und folgende beginnen nach dem Aufnahmeende.'));
    el('structureInfo').textContent=notices.filter(Boolean).join(' ');
    const uncertain = auto.filter(a=>a.confidence! < .68).length;
    el('review').hidden = !uncertain;
    el('review').textContent = tr('Prüfen (') + uncertain + ')';
    el('syncStatus').textContent = text + ' · ' + auto.length + tr(' automatisch · ') + (anchors.length-auto.length) + tr(' fixiert');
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
  private pin(seconds:number) {
    if (!this.map) return;
    const recalculate = this.worker || this.map.anchors.some(a=>a.confidence !== undefined);
    if (this.map.pin(barSelect.selectedIndex,seconds)) {
      this.refitVideo();
      this.save();
      if (recalculate && !this.video) this.analyze();
    }
    else {
      this.status(tr('Marke muss innerhalb der Aufnahme und zwischen benachbarten festen Marken liegen'));
      this.showSelected();
      this.draw();
    }
  }
  private save(detail?:string) {
    this.matchRevision++;
    this.cancelAnalysis();
    this.audio.pause();
    this.repeats.update(this.map!,this.events);
    if(this.map!.hasSync) el('matchInfo').textContent=tr('Eigene Synchronisation aktiv · ')+this.map!.anchors.length+tr(' Marken');
    if(this.video) this.guide.reset();
    try {
      const anchors=this.map!.anchors;
      const data=this.video && this.active ? {version:2,template:this.active,anchors} : anchors;
      storeRecord(this.key,JSON.stringify(data));
      this.indexCurrent();
      this.status(detail ? detail+tr(' · gespeichert') : tr('Automatisch gespeichert'));
    } catch { this.status(tr('Nur für diese Sitzung aktiv. Speichern fehlgeschlagen')); }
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
    surface.style.width = Math.max(view.clientWidth, Math.min(8000000, this.map.duration * input('zoom').valueAsNumber)) + 'px';
    canvas.width = view.clientWidth * devicePixelRatio;
    canvas.height = 140 * devicePixelRatio;
    canvas.style.width = view.clientWidth + 'px';
    this.draw();
  }
  update(time:number, follow:boolean) {
    if (!this.map) return;
    const x = this.x(time);
    position.style.left = Math.min(surface.clientWidth-2,x) + 'px';
    if (follow && !this.drag && (x < view.scrollLeft || x > view.scrollLeft + view.clientWidth - 4)) view.scrollLeft = x - 30;
    el('audioTime').textContent = stamp(time);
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
      const label = b.label.replace(tr('Takt '),'');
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
