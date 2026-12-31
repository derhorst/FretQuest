import {test} from 'node:test';
import assert from 'node:assert/strict';
import {deflateSync} from 'node:zlib';
import {arrangements} from '../player/src/notation/psarc.ts';
import {splitFiles} from '../player/src/library/file-drop.ts';

function archive(){
  const files=['songs/arr/demo_lead.xml\nsongs/arr/demo_bass.xml',...['Lead','Bass'].map((name,i)=>`<?xml version="1.0"?>
<song version="7"><title>Importtest</title><artistName>Demo</artistName><arrangement>${name}</arrangement>
<tuning string0="-2" string1="0" string2="0" string3="0" string4="0" string5="0"/><capo>${i?0:2}</capo>
<phrases><phrase maxDifficulty="1"/><phrase maxDifficulty="0"/></phrases>
<phraseIterations><phraseIteration time="0" phraseId="0"/><phraseIteration time="2" phraseId="1"/></phraseIterations>
<chordTemplates><chordTemplate fret0="0" fret1="4" fret2="4" fret3="-1" fret4="-1" fret5="-1"/></chordTemplates>
<ebeats>${Array.from({length:9},(_,i)=>'<ebeat time="'+i/2+'" measure="'+(i%4?-1:i/4)+'"/>').join('')}</ebeats>
<levels><level difficulty="0"><notes><note time="0" string="0" fret="8"/><note time="2" string="1" fret="5"/></notes></level>
<level difficulty="1"><notes><note time="0" string="0" fret="4" sustain=".5"/></notes><chords><chord time="1" chordId="0"/></chords></level></levels></song>`)];
  const raw=files.map(s=>Buffer.from(s)),parts=raw.map((s,i)=>i?deflateSync(s):s);
  const header=Buffer.alloc(32+32*parts.length);
  [0x50534152,0x10004,0x7a6c6962,header.length,30,parts.length,65536,0].forEach((n,i)=>header.writeUInt32BE(n,i*4));
  let offset=header.length;
  parts.forEach((p,i)=>{
    const row=32+i*30;
    header.writeUInt32BE(i,row+16);
    header.writeUIntBE(raw[i].length,row+20,5);
    header.writeUIntBE(offset,row+25,5);
    header.writeUInt16BE(p.length,32+parts.length*30+i*2);
    offset+=p.length;
  });
  return Buffer.concat([header,...parts]);
}
test('PSARC supports both raw and compressed blocks and paired file drops',async()=>{
  const data=archive();
  const xml=await arrangements(data);
  assert.equal(xml.length,2);
  assert.match(xml[0],/<arrangement>Lead/);
  const score=new File([data],'demo_p.PSARC');
  const audio=new File([],'demo.mp3');
  assert.deepEqual(splitFiles([audio,score]),{score,audio});
});
test('PSARC refuses encrypted directories and invalid offsets',async()=>{
  const data=archive();
  data.writeUInt32BE(4,28);
  await assert.rejects(arrangements(data),/Encrypted/);
  await assert.rejects(arrangements(archive().subarray(0,151)),/Invalid/);
});
