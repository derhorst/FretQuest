import { GuitarAnalyzer, type AnalyzerOptions, type DetectedChord, type Frame, type TrackedNote } from './analyzer.ts';
import type { Chord } from './chords.ts';
import { Fretboard, type FretboardOptions, type TuningInput } from './fretboard.ts';
import type { MatchOptions, MatchResult } from './match.ts';

export interface ListenerOptions extends Omit<AnalyzerOptions, 'sampleRate'> {
  /** Reuse an existing context, e.g. the one that plays the backing track. */
  audioContext?: AudioContext;
  /** Microphone or audio interface to use (from `navigator.mediaDevices.enumerateDevices()`). */
  deviceId?: string;
  /** Use this stream instead of asking for the microphone. */
  stream?: MediaStream;
  /** Analyse this node instead of a microphone (an audio file, a synthesizer, ...). */
  source?: AudioNode;
  /** Samples per message from the audio thread. Default 512. */
  chunkSize?: number;
  /** URL of the capture worklet, for pages whose content security policy forbids blob URLs. */
  workletUrl?: string;
}

export interface ListenerEvents {
  /** Captured mono samples, timestamped on the audio clock. Do not modify the buffer. */
  samples: { samples: Float32Array; endTime: number };
  /** Every analysis frame (about 90 per second). */
  frame: Frame;
  /** A note or chord was struck. */
  onset: Frame;
  /** A single note started. */
  note: TrackedNote;
  noteend: TrackedNote;
  /** The held chord changed; null when it stopped. */
  chord: DetectedChord | null;
  /** The active microphone was disconnected or access was revoked. */
  inputEnded: void;
  error: Error;
}

type Handler<T> = (payload: T) => void;

const PROCESSOR_NAME = 'fretted-capture';

/** Source of the capture worklet. Serve this from a file and pass `workletUrl` if blob URLs are blocked. */
export const CAPTURE_WORKLET_SOURCE = `
class GuitarDetectCapture extends AudioWorkletProcessor {
  constructor(options) {
    super();
    const size = (options.processorOptions && options.processorOptions.chunkSize) || 512;
    this.chunk = new Float32Array(size);
    this.offset = 0;
  }
  process(inputs) {
    const input = inputs[0];
    if (!input || input.length === 0) return true;
    const channels = input.length;
    const length = input[0].length;
    for (let i = 0; i < length; i++) {
      let sum = 0;
      for (let c = 0; c < channels; c++) sum += input[c][i];
      this.chunk[this.offset++] = sum / channels;
      if (this.offset === this.chunk.length) {
        const samples = this.chunk;
        this.chunk = new Float32Array(samples.length);
        this.offset = 0;
        this.port.postMessage({ samples, endFrame: currentFrame + i + 1 }, [samples.buffer]);
      }
    }
    return true;
  }
}
registerProcessor('${PROCESSOR_NAME}', GuitarDetectCapture);
`;

const registered = new WeakMap<BaseAudioContext, Promise<void>>();

/**
 * Listens to the microphone (or any audio node) and reports notes and chords as events.
 *
 * ```ts
 * const listener = new GuitarListener({ tuning: 'dropD', capo: 2 });
 * listener.on('note', (note) => console.log(note.name));
 * listener.on('chord', (chord) => console.log(chord?.symbol));
 * await listener.start(); // call from a click handler
 * ```
 */
export class GuitarListener {
  private options: ListenerOptions;
  private engine: GuitarAnalyzer | null = null;
  private context: AudioContext | null = null;
  private ownsContext = false;
  private stream: MediaStream | null = null;
  private ownsStream = false;
  private source: AudioNode | null = null;
  private node: AudioWorkletNode | null = null;
  private sink: GainNode | null = null;
  private starting: Promise<void> | null = null;
  private readonly handlers = new Map<string, Set<Handler<never>>>();

  constructor(options: ListenerOptions = {}) {
    this.options = { ...options };
  }

  /** Borrow the active input for a user-requested take. The listener owns its lifetime. */
  get inputStream(): MediaStream | null { return this.stream; }

  get running(): boolean {
    return this.node !== null;
  }

  /** Available after `start()`. */
  get analyzer(): GuitarAnalyzer | null {
    return this.engine;
  }

  get audioContext(): AudioContext | null {
    return this.context;
  }

  get fretboard(): Fretboard {
    return this.engine?.fretboard ?? this.options.fretboard ?? new Fretboard(this.options);
  }

  /**
   * Seconds between a sound reaching the microphone and its samples being stamped, as far as
   * the browser reports it. Frame times do not include it; a rhythm game should still let the
   * player calibrate, because the reported value is often incomplete.
   */
  get inputLatency(): number {
    const track = this.stream?.getAudioTracks()[0];
    const settings = track?.getSettings() as (MediaTrackSettings & { latency?: number }) | undefined;
    return (settings?.latency ?? 0) + (this.context?.baseLatency ?? 0);
  }

  on<K extends keyof ListenerEvents>(event: K, handler: Handler<ListenerEvents[K]>): () => void {
    let set = this.handlers.get(event);
    if (!set) this.handlers.set(event, (set = new Set()));
    set.add(handler as Handler<never>);
    return () => this.off(event, handler);
  }

  off<K extends keyof ListenerEvents>(event: K, handler: Handler<ListenerEvents[K]>): void {
    this.handlers.get(event)?.delete(handler as Handler<never>);
  }

  /** Opens the microphone and starts analysing. Browsers require a user gesture for this. */
  start(): Promise<void> {
    if (this.running) return Promise.resolve();
    this.starting ??= this.open().finally(() => (this.starting = null));
    return this.starting;
  }

  stop(): void {
    this.node?.port.close();
    this.node?.disconnect();
    this.sink?.disconnect();
    if (this.node) {
      try {
        this.source?.disconnect(this.node);
      } catch {
        // already disconnected
      }
    }
    if (this.ownsStream) this.stream?.getTracks().forEach((track) => track.stop());
    if (this.ownsContext) void this.context?.close();
    this.node = null;
    this.sink = null;
    this.source = null;
    this.stream = null;
    this.context = null;
    this.engine?.reset();
  }

  setTuning(tuning: TuningInput): void {
    this.setFretboard(this.fretboard.withTuning(tuning));
  }

  setCapo(capo: number | ReadonlyArray<number>): void {
    this.setFretboard(this.fretboard.withCapo(capo));
  }

  setFretboard(fretboard: Fretboard | FretboardOptions): void {
    const board = fretboard instanceof Fretboard ? fretboard : new Fretboard(fretboard);
    this.options = { ...this.options, fretboard: board };
    this.engine?.setFretboard(board);
  }

  /** See `GuitarAnalyzer.match`. */
  match(expected: ReadonlyArray<number | string>, options?: MatchOptions): MatchResult {
    return this.requireAnalyzer().match(expected, options);
  }

  matchAttack(expected: ReadonlyArray<number | string>, options?: MatchOptions): MatchResult {
    return this.requireAnalyzer().matchAttack(expected,options);
  }

  /** See `GuitarAnalyzer.matchChord`. */
  matchChord(chord: string | Chord, options?: MatchOptions): MatchResult {
    return this.requireAnalyzer().matchChord(chord, options);
  }

  private requireAnalyzer(): GuitarAnalyzer {
    if (!this.engine) throw new Error('GuitarListener has not been started');
    return this.engine;
  }

  private async open(): Promise<void> {
    const { options } = this;
    const context = options.audioContext ?? options.source?.context ?? new AudioContext({ latencyHint: 'interactive' });
    if (!(context instanceof AudioContext)) throw new TypeError('GuitarListener needs a realtime AudioContext');
    this.context = context;
    this.ownsContext = !options.audioContext && !options.source;
    try {
      if (options.source) {
        this.source = options.source;
      } else {
        this.ownsStream = !options.stream;
        // Voice processing mangles instrument signals, so everything a call would want is off.
        const stream =
          options.stream ??
          (await navigator.mediaDevices.getUserMedia({
            audio: {
              deviceId: options.deviceId ? { exact: options.deviceId } : undefined,
              echoCancellation: false,
              noiseSuppression: false,
              autoGainControl: false,
              channelCount: 1,
            },
          }));
        // The user may leave the exercise while the permission prompt is open.
        if (this.context !== context) {
          if (this.ownsStream) stream.getTracks().forEach(track=>track.stop());
          throw new Error('Microphone start cancelled');
        }
        this.stream = stream;
        for (const track of stream.getAudioTracks()) {
          track.addEventListener('ended', () => {
            if (this.stream !== stream) return;
            this.stop();
            this.emit('inputEnded', undefined);
          }, { once: true });
        }
        this.source = context.createMediaStreamSource(stream);
      }

      // Request microphone permission before waiting for autoplay activation.
      if (context.state === 'suspended') await context.resume();
      if (this.context !== context) throw new Error('Audio start cancelled');
      let ready = registered.get(context);
      if (!ready) {
        const url = options.workletUrl ?? URL.createObjectURL(new Blob([CAPTURE_WORKLET_SOURCE], { type: 'text/javascript' }));
        ready = context.audioWorklet.addModule(url).finally(() => {
          if (!options.workletUrl) URL.revokeObjectURL(url);
        });
        registered.set(context, ready);
        ready.catch(() => registered.delete(context));
      }
      await ready;
      if (this.context !== context) throw new Error('Audio start cancelled');

      this.engine = new GuitarAnalyzer({ ...options, sampleRate: context.sampleRate });
      const node = new AudioWorkletNode(context, PROCESSOR_NAME, {
        numberOfInputs: 1,
        numberOfOutputs: 1,
        outputChannelCount: [1],
        processorOptions: { chunkSize: options.chunkSize ?? 512 },
      });
      node.port.onmessage = (event: MessageEvent<{ samples: Float32Array; endFrame: number }>) => {
        this.handle(event.data.samples, event.data.endFrame / context.sampleRate);
      };
      node.onprocessorerror = () => this.emit('error', new Error('The capture worklet stopped with an error'));
      // The worklet outputs silence; routing it to the destination keeps the graph pulling it.
      const sink = context.createGain();
      sink.gain.value = 0;
      this.source.connect(node);
      node.connect(sink);
      sink.connect(context.destination);
      this.node = node;
      this.sink = sink;
    } catch (error) {
      this.stop();
      throw error;
    }
  }

  private handle(samples: Float32Array, endTime: number): void {
    const engine = this.engine;
    if (!engine || !this.node) return;
    if (this.handlers.get('samples')?.size) this.emit('samples', { samples, endTime });
    let frames: Frame[];
    try {
      frames = engine.push(samples, endTime);
    } catch (error) {
      this.emit('error', error instanceof Error ? error : new Error(String(error)));
      return;
    }
    for (const frame of frames) {
      this.emit('frame', frame);
      if (frame.onset) this.emit('onset', frame);
      if (frame.noteEnded) this.emit('noteend', frame.noteEnded);
      if (frame.noteStarted) this.emit('note', frame.noteStarted);
      if (frame.chordChanged) this.emit('chord', frame.activeChord);
    }
  }

  private emit<K extends keyof ListenerEvents>(event: K, payload: ListenerEvents[K]): void {
    const set = this.handlers.get(event);
    if (!set) return;
    for (const handler of [...set]) {
      try {
        (handler as Handler<ListenerEvents[K]>)(payload);
      } catch (error) {
        if (event !== 'error') this.emit('error', error instanceof Error ? error : new Error(String(error)));
      }
    }
  }
}
