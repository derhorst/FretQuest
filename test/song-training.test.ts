import {test} from 'node:test';
import assert from 'node:assert/strict';
import {TempoModePractice,GuitarAnalyzer} from '../src/engine/index.ts';
import {sections} from '../src/playback/sections.ts';
import {textScore} from '../src/notation/text-score.ts';
import {analyse} from '../src/playback/song-analysis.ts';
import {advance,begin,detectParts,partsFor,partStats,suggest,validLayout,type Progress} from '../src/playback/song-parts.ts';
import {SongBook,type SongLoop} from '../src/playback/song-book.ts';
import {reviewSpan,songReview,updateReviews} from '../src/progress/song-review.ts';
import {chordPairs} from '../src/drills/chord-round.ts';

const rates=[.5,.6,.75,.85,1];
const fresh=():Progress=>({best:{},learned:[]});
function fixture(){
  const bars=sections(Array.from({length:6},(_,index)=>({
    time:index*2,notes:[50],data:{voice:{bar:{index}}}
  })),12);
  return {id:'test',track:0,tempo:120,duration:12,bars,prefix:'Part',
    info:['Intro','','Verse','','Chorus',''].map(label=>({label,pattern:'x'}))};
}
function storage(){
  const data=new Map<string,string>();
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    setItem:(key:string,value:string)=>data.set(key,value),getItem:(key:string)=>data.get(key)??null
  }});
}
test('sheet headings, chord prefixes and ChordPro sections survive import without eating inline chords',()=>{
  const score=textScore('[Intro]\n[Am]\nVerse 1: | Am | D |\n{soc}\n[C]one [G]two\n{eoc}\n{start_of_verse: Verse 2}\nE');
  assert.deepEqual(score.masterBars.map(b=>b.section?.text),['Intro','Verse 1',undefined,'Chorus',undefined,'Verse 2']);
});
test('recurring phrases are identified after a pickup and named headings take priority',()=>{
  const bars='xabcdyabcd'.split('').map(pattern=>({pattern}));
  const parts=detectParts(bars);
  assert.deepEqual(parts.map(p=>p.start),[0,1,5,6]);
  assert.equal(parts[1].name,parts[3].name);
  assert.notEqual(parts[0].name,parts[1].name);
  const marked=detectParts(bars.map((bar,i)=>({...bar,label:i===3?'Solo':undefined})));
  assert.deepEqual(marked,[{start:0,name:'Intro'},{start:3,name:'Solo'}]);
  assert.ok(validLayout(marked,10));
  assert.equal(validLayout([...marked,{start:3,name:'Duplicate'}],10),false);
  assert.equal(validLayout([{start:1,name:'First'}],10),false);
});
test('a repeating single bar has two different positions even when its written number is the same',()=>{
  const bars=sections([0,2].map(barTime=>({time:barTime+.5,barTime,notes:[60],data:{voice:{bar:{index:0}}}})),4);
  assert.deepEqual(bars.map(b=>[b.start,b.end,b.number]),[[0,2,1],[2,4,1]]);
});
test('a solo track ends at its own bar and a long rest only contributes one lead-in bar',()=>{
  const bars=sections([0,24].map(barTime=>({time:barTime+.5,barTime,barEnd:barTime+2,
    leadTime:barTime?barTime-2:undefined,notes:[60],data:{voice:{bar:{index:barTime/2}}}})),260);
  assert.deepEqual(bars.map(b=>[b.leadTime,b.start,b.end]),[[undefined,0,2],[22,24,26]]);
});
test('refrains share best clean tempo and accuracy, numbered verses stay separate',()=>{
  const {bars}=fixture();
  const parts=partsFor(['Verse 1','Chorus 1','Verse 2','Chorus 2'].map((name,start)=>({name,start})),6);
  bars[1].hits=3;bars[3].errors=1;
  const stats=partStats(parts,bars,{best:{'1-2':85},learned:[]});
  assert.equal(stats[0].accuracy,null);
  assert.equal(stats[2].count,1);
  assert.equal(stats[1].accuracy,75);
  assert.equal(stats[3].best,85);
  assert.equal(stats[3].accuracy,75);
});
test('trainer chooses a weak part, requires consecutive passes and joins sections until a full-speed song',()=>{
  const {bars,info}=fixture();
  const parts=partsFor(detectParts(info),bars.length);
  bars[2].errors=5;
  let progress=fresh();
  const first=begin(suggest(parts,bars,progress),rates);
  assert.equal(first.start,2);
  assert.equal(first.rate,.6);
  const pass=(clean:boolean)=>progress=advance(progress,progress.plan??first,clean,rates,parts,bars);
  pass(true);pass(false);pass(true);
  assert.equal(progress.plan?.rate,.6);
  pass(true);
  assert.equal(progress.plan?.rate,.75);
  pass(false);pass(false);
  assert.equal(progress.plan?.rate,.6);
  let joined=false;
  for(let i=0;i<60&&!progress.complete;i++){
    pass(true);
    if(progress.plan?.start===0&&progress.plan.end===4)joined=true;
  }
  assert.ok(joined);
  assert.ok(progress.complete);
  assert.deepEqual(progress.learned.sort(),['chorus','intro','verse']);
  assert.equal(progress.plan,undefined);
});
test('tempo loop end settles only the current range and leaves subsequent notes playable',()=>{
  const matcher=new GuitarAnalyzer({sampleRate:48000});
  const engine=new TempoModePractice(matcher,[0,1,2,3].map(time=>({time,notes:[60]})));
  engine.seek(1);
  const events=engine.end(1,3);
  assert.deepEqual(events.map(e=>'index' in e?e.index:e.type),[1,2]);
  assert.equal(engine.results[3],null);
  engine.seek(3);
  assert.equal(engine.demoAttack(3,[60],3)[0].type,'hit');
});
test('change timings count only changes, group nearby problem bars and distinguish early and late',()=>{
  const report=analyse([
    {bar:0,chord:'C',result:'onTime'},{bar:1,chord:'G',result:'late',offset:.12},
    {bar:1,chord:'G',result:'late',offset:.24},{bar:2,chord:'C',result:'onTime'},
    {bar:3,chord:'G',result:'onTime'},{bar:6,chord:'C',result:'early',offset:-.135}
  ]);
  assert.deepEqual(report.passages,[{start:1,end:2,errors:2},{start:6,end:7,errors:1}]);
  assert.equal(report.lateMs,180);
  assert.equal(report.earlyMs,135);
  assert.deepEqual(report.changes.find(c=>c.to==='G'),{from:'C',to:'G',firstError:1,total:2,errors:1,late:1,lateMs:120,early:0,earlyMs:0});
});
test('best tempo, partial passes, edits and saved progress survive reloading the same arrangement',()=>{
  storage();
  const song=fixture();
  const {bars}=song;
  const book=new SongBook(song);
  const loop:SongLoop={kind:'coach',lead:true,...begin(book.parts[0],rates)};
  book.record(0,{result:'onTime'});
  assert.equal(book.finish(bars,undefined,.6,rates,loop)?.plan?.clean,0);
  assert.deepEqual(book.saved.progress.best,{});
  book.record(0,{result:'onTime'});book.record(1,{result:'onTime'});
  book.finish(bars,undefined,.6,rates,loop);
  const again=new SongBook({...song,duration:15});
  assert.equal(again.recommend(bars,rates).clean,1);
  assert.equal(again.saved.progress.best['0-2'],60);
  assert.equal(new SongBook({...song,track:1}).saved.progress.plan,undefined);
  again.edit([{start:0,name:'Pickup'},{start:2,name:'Body'}]);
  const edited=new SongBook(song);
  assert.deepEqual(edited.parts.map(p=>p.name),['Pickup','Body']);
  assert.equal(edited.saved.progress.best['0-2'],60);
  assert.equal(edited.saved.progress.plan,undefined);
});
test('a daily review points to the exact track and occurrence until the passage is corrected',()=>{
  storage();
  const song=fixture(),book=new SongBook(song),href='practice.html?song=test',title='Study';
  const numbers=song.bars.map(b=>b.number);
  book.record(1,{result:'onTime',chord:'C',offset:0});
  book.record(2,{result:'wrong',chord:'G'});book.record(3,{result:'late',offset:.1});
  assert.deepEqual(book.liveStats(),{onTime:1,early:0,late:1,wrong:1,missed:0,extra:0,meanOffset:.05});
  book.finish(song.bars,href,.6,rates);
  assert.equal(book.liveStats().late,0);
  assert.equal(songReview([{href:'practice.html?song=another',title}]),undefined);
  const row=songReview([{href,title}])!;
  assert.equal(row.bars,'3–4');
  assert.deepEqual(chordPairs([],3,row.pair),[['C','G'],['Em','Am'],['D','A']]);
  const query=new URLSearchParams(row.href.split('?')[1]).get('review');
  assert.deepEqual(reviewSpan(query,0,numbers),{start:2,end:4});
  assert.equal(reviewSpan(query,1,numbers),undefined);
  assert.equal(reviewSpan(query,0,[1,2,3,7]),undefined);
  book.record(2,{result:'onTime'});book.finish(song.bars,href,1,rates);
  assert.ok(songReview([{href,title}]));
  book.record(2,{result:'onTime'});book.record(3,{result:'onTime'});
  book.finish(song.bars,href,1,rates);
  assert.equal(songReview([{href,title}]),undefined);
  assert.deepEqual(updateReviews([],href,0,analyse([]),new Set(),numbers),[]);
});

test('a passage review can finish independently of the song plan and repeated attempts need fresh results',()=>{
  storage();
  const song=fixture(),book=new SongBook(song);
  book.saved.progress.plan=begin(book.parts[1],rates);
  const review:SongLoop={kind:'review',lead:true,start:4,end:5,clean:0,errors:0,rate:1};
  book.record(4,{result:'onTime'});
  const first=book.finish(song.bars,undefined,1,rates,review)!;
  assert.equal(first.plan?.clean,1);
  assert.equal(book.finish(song.bars,undefined,1,rates,review),undefined);
  book.record(4,{result:'onTime'});
  const last=book.finish(song.bars,undefined,1,rates,{...review,...first.plan})!;
  assert.equal(last.plan,undefined);
  assert.equal(new SongBook(song).saved.progress.plan?.start,2);
});

test('extra notes and untimed play cannot grant a tempo record',()=>{
  storage();
  const song=fixture(),book=new SongBook(song);
  for(const rate of [0,1]){
    book.record(0,{result:'onTime'});book.record(1,{result:'onTime'});
    if(rate)book.extra();
    book.finish(song.bars,undefined,rate,rates);
    assert.deepEqual(book.saved.progress.best,{});
  }
});
