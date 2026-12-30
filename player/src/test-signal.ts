import { midiToFrequency } from 'fretquest';

const voices = new Set<GainNode>();
export function clearVoices() {
  voices.clear();
}

/** A plucked string from a handful of decaying sine partials. */
function pluck(context:AudioContext, bus:GainNode, midi: number, when: number, gain: number): void {

  const f0 = midiToFrequency(midi);
  for (let h = 1; h <= 12 && f0 * h < 6000; h++) {
    const oscillator = context.createOscillator();
    const envelope = context.createGain();
    oscillator.frequency.value = f0 * h * Math.sqrt(1 + 4e-5 * h * h);
    envelope.gain.setValueAtTime(0, when);
    envelope.gain.linearRampToValueAtTime((gain * Math.abs(Math.sin(Math.PI * h * 0.17))) / h ** 1.2, when + 0.003);
    envelope.gain.setTargetAtTime(0, when + 0.003, 1.4 / (1 + 0.15 * h));
    // Fade out before the oscillator stops, so that the end makes no click.
    envelope.gain.setTargetAtTime(0, when + 2.2, 0.04);
    oscillator.connect(envelope).connect(bus);
    oscillator.start(when);
    oscillator.stop(when + 2.5);
    voices.add(envelope);
    oscillator.addEventListener('ended', () => voices.delete(envelope));
  }
}

/** Damps what still rings and strums the given notes at `when` (audio context time). */
export function strumSignal(context:AudioContext, bus:GainNode, notes: ReadonlyArray<number>, when = context.currentTime + 0.05): void {

  for (const envelope of voices) {
    envelope.gain.cancelScheduledValues(when - 0.03);
    envelope.gain.setTargetAtTime(0, when - 0.03, 0.008);
  }
  voices.clear();
  notes.forEach((midi, index) => pluck(context, bus, midi, when + index * 0.008, 0.25 / Math.sqrt(notes.length)));
}

export function spoiled(notes: ReadonlyArray<number>): number[] {
  const wrong = [...notes];
  wrong[Math.floor(wrong.length / 2)] += 1;
  return wrong;
}

