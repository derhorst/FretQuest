/** One bar at the recorded tempo. Group compound metres into dotted beats. */
export function countPattern(numerator:number, denominator:number, seconds:number, speed:number, bpm:number){
  const compound=denominator===8 && numerator>=6 && numerator%3===0;
  const beats=compound?numerator/3:numerator;
  const nominal=60/bpm*4/denominator*numerator;
  // A pickup or an incomplete first bar should not speed up the count.
  const length=seconds>=nominal*.65 && seconds<=nominal*1.5 ? seconds : nominal;
  return {beats,interval:length/beats/speed};
}

export function countIn(ctx:AudioContext,pattern:ReturnType<typeof countPattern>,show:(beat:number)=>void,done:()=>void){
  const timers:ReturnType<typeof setTimeout>[]=[];
  const nodes:OscillatorNode[]=[];
  const {beats,interval}=pattern;
  const start=ctx.currentTime+.05;
  for(let i=0;i<beats;i++){
    const when=start+i*interval;
    const tone=ctx.createOscillator(), gain=ctx.createGain();
    tone.frequency.value=i===0?1420:960;
    gain.gain.setValueAtTime(.0001,when);
    gain.gain.linearRampToValueAtTime(i===0 ? .16 : .11,when+.002);
    gain.gain.exponentialRampToValueAtTime(.0001,when+.075);
    tone.connect(gain).connect(ctx.destination);
    tone.start(when);
    tone.stop(when+.08);
    nodes.push(tone);
    timers.push(setTimeout(()=>show(i+1),(when-ctx.currentTime)*1000));
  }
  timers.push(setTimeout(done,(start+beats*interval-ctx.currentTime)*1000));
  return ()=>{
    timers.forEach(id=>clearTimeout(id));
    nodes.forEach(node=>node.stop());
  };
}
