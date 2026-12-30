import {tr} from './i18n.ts';
const decoder=new TextDecoder();
const MAX=32*1024*1024;
const invalid=()=>new Error(tr('PSARC: Ungültiges oder zu großes Archiv.'));

async function inflate(bytes:Uint8Array,limit:number){
  const reader=new Blob([bytes.slice()]).stream().pipeThrough(new DecompressionStream('deflate')).getReader();
  const out=new Uint8Array(limit);
  let length=0;
  try{
    while(true){
      const {value,done}=await reader.read();
      if(done) return out.subarray(0,length);
      if(length+value.length>limit) throw invalid();
      out.set(value,length);
      length+=value.length;
    }
  }finally{await reader.cancel().catch(()=>{});}
}

// Read the name list first. Skip audio banks and other unrelated assets entirely.
export async function arrangements(bytes:Uint8Array){
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const u32=(i:number)=>view.getUint32(i);
  const u40=(i:number)=>view.getUint8(i)*2**32+u32(i+1);
  if(bytes.length<32 || u32(0)!==0x50534152) throw invalid();
  if(u32(28)&4) throw Error(tr('PSARC: Verschlüsseltes Inhaltsverzeichnis. Unterstützt werden offene Archive mit Arrangement-XML.'));
  if(u32(8)!==0x7a6c6962) throw Error(tr('PSARC: Nur zlib-Archive werden unterstützt.'));
  const end=u32(12),size=u32(16),count=u32(20),block=u32(24);
  const table=32+count*size;
  if(size!==30 || !count || count>100000 || table>end || end>bytes.length || block<256 || block>1048576) throw invalid();
  const width=Math.ceil(Math.log2(block)/8);
  let budget=MAX;
  async function entry(index:number){
    const row=32+index*size;
    let at=u40(row+25),pos=table+u32(row+16)*width;
    const length=u40(row+20);
    if(at<end || length>budget) throw invalid();
    budget-=length;
    const result=new Uint8Array(length);
    for(let i=0;i<length;i+=block){
      if(pos+width>end) throw invalid();
      let stored=0;
      for(let j=0;j<width;j++) stored=stored*256+bytes[pos++];
      const expected=Math.min(block,length-i);
      const n=stored||block;
      if(at+n>bytes.length || n>block) throw invalid();
      const chunk=bytes.subarray(at,at+n);
      const raw=n===expected?chunk:await inflate(chunk,expected);
      if(raw.length!==expected) throw invalid();
      result.set(raw,i);
      at+=n;
    }
    return result;
  }
  const names=decoder.decode(await entry(0)).replace(/\0+$/,'').split(/\r?\n/);
  const files:string[]=[];
  for(let i=0;i<names.length && i+1<count;i++){
    if(!/\.xml$/i.test(names[i])) continue;
    const text=decoder.decode(await entry(i+1));
    if(/<song[\s>]/i.test(text) && /<levels[\s>]/i.test(text)) files.push(text);
    if(files.length>24) throw invalid();
  }
  if(!files.length) throw Error(tr('PSARC: Keine Arrangement-XML gefunden. Reine SNG-Pakete werden nicht unterstützt.'));
  return files;
}
