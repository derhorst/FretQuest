// Steel-string samples from alphaTab's bundled GeneralUser GS by S. Christian Collins.
// The original bank and license remain together in alphaTab's soundfont directory.
const bankURL=new URL('../../node_modules/@coderline/alphatab/dist/soundfont/default.sf3',import.meta.url);

function chunk(view:DataView,first:number,end:number,id:string,kind?:string){
  const tag=(i:number)=>String.fromCharCode(...new Uint8Array(view.buffer,i,4));
  for(let i=first;i+8<=end;){
    const size=view.getUint32(i+4,true);
    const start=i+8;
    if(start+size>end)break;
    if(tag(i)===id && (!kind || tag(start)===kind))return {start:start+(kind?4:0),end:start+size};
    i=start+size+(size&1);
  }
  throw Error('Missing SoundFont chunk '+id);
}

export function steelStrings(bank:ArrayBuffer){
  const view=new DataView(bank);
  const data=chunk(view,12,bank.byteLength,'LIST','sdta');
  const pcm=chunk(view,data.start,data.end,'smpl');
  const presets=chunk(view,12,bank.byteLength,'LIST','pdta');
  const headers=chunk(view,presets.start,presets.end,'shdr');
  const samples=[];
  const decoder=new TextDecoder();
  for(let i=headers.start;i+46<=headers.end;i+=46){
    const name=decoder.decode(new Uint8Array(bank,i,20));
    if(!name.startsWith('Steel Guitar-') || !(view.getUint16(i+44,true)&16))continue;
    const field=(offset:number)=>view.getUint32(i+offset,true);
    const start=pcm.start+field(20),end=pcm.start+field(24),rate=field(36);
    if(start>=end || end>pcm.end || !rate)continue;
    samples.push({root:view.getUint8(i+40),cents:view.getInt8(i+41),
      loopStart:field(28)/rate,loopEnd:field(32)/rate,encoded:bank.slice(start,end)});
  }
  if(!samples.length)throw Error('Missing steel guitar');
  return samples;
}

type Sample=ReturnType<typeof steelStrings>[number];
let loading:Promise<Sample[]>|undefined;
const decoded=new Map<number,Promise<AudioBuffer>>();
export async function guitarSamples(ctx:AudioContext,notes:number[]){
  const samples=await (loading??=fetch(bankURL,{signal:AbortSignal.timeout(3500)})
    .then(async r=>{if(!r.ok)throw Error('SoundFont unavailable');return steelStrings(await r.arrayBuffer());})
    .catch(error=>{loading=undefined;throw error;}));
  const result=new Map<number,{buffer:AudioBuffer;rate:number;loopStart:number;loopEnd:number}>();
  await Promise.all([...new Set(notes)].map(async midi=>{
    const sample=samples.reduce((a,b)=>Math.abs(a.root-midi)<=Math.abs(b.root-midi)?a:b);
    if(!decoded.has(sample.root)){
      decoded.set(sample.root,ctx.decodeAudioData(sample.encoded.slice(0)).then(buffer=>{
        const data=buffer.getChannelData(0);
        let peak=0;
        for(const value of data)peak=Math.max(peak,Math.abs(value));
        if(!peak)throw Error('Empty sample');
        for(let i=0;i<data.length;i++)data[i]/=peak;
        return buffer;
      }));
    }
    const buffer=await decoded.get(sample.root)!;
    result.set(midi,{buffer,rate:2**((midi-sample.root+sample.cents/100)/12),
      loopStart:sample.loopStart,loopEnd:Math.min(sample.loopEnd,buffer.duration)});
  }));
  return result;
}
