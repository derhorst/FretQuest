import type {JudgeOptions} from 'fretted';

export type Recognition = 'relaxed' | 'normal' | 'strict';

// Leave the default empty so each exercise keeps its original scoring rules.
// A relaxed chord still needs both notes of a dyad and all three of a triad.
export function recognitionOptions(level:Recognition):JudgeOptions{
  switch(level){
    case 'relaxed':return {tolerance:50,allowMissingDoubling:true,extraThreshold:.75};
    case 'strict':return {tolerance:25,strict:true,extraThreshold:.35};
    default:return {};
  }
}
