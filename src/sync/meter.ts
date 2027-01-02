import type {Anchor} from './sync.ts';

export type Meter='4/4'|'3/4'|'6/8';

// Compare accent patterns on each locally stretched bar, excluding the common
// downbeat. The onset envelope has 200 frames per second.
export function detectMeter(anchors:Anchor[],flux:Float32Array):Meter|undefined{
  let binary=0,ternary=0,halves=0,thirds=0,n=0;
  for(let i=1;i<anchors.length;i++){
    const a=anchors[i-1],b=anchors[i];
    const span=(b.seconds-a.seconds)/(1+(a.extraBars??0));
    if(b.bar!==a.bar+1||a.uncertain||b.uncertain||span<1||span>6)continue;
    const peak=(fraction:number)=>{
      const center=Math.round((a.seconds+span*fraction)*200);
      const radius=Math.min(10,Math.round(span*4));
      let strength=0;
      for(let j=-radius;j<=radius;j++)
        strength=Math.max(strength,(flux[center+j]??0)*(1-.4*Math.abs(j)/radius));
      return Math.min(2,strength);
    };
    const q=(peak(.25)+peak(.75))/2;
    const t=(peak(1/3)+peak(2/3))/2;
    const h=peak(.5),sixths=(peak(1/6)+peak(5/6))/2;
    const scale=Math.max(q,t,h,sixths);
    if(scale<.32)continue;
    binary+=q/scale;
    ternary+=(t*.75+sixths*.25)/scale;
    halves+=h/scale;
    thirds+=t/scale;
    n++;
  }
  if(n<4||Math.abs(binary-ternary)<n*.10)return;
  if(binary>ternary)return '4/4';
  if(Math.abs(halves-thirds)<n*.08)return;
  return halves>thirds?'6/8':'3/4';
}
