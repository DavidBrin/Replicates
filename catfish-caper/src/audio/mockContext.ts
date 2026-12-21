/**
 * A fake Web Audio graph, for tests (the house pattern from super-smash).
 *
 * jsdom implements no audio, so this answers the two questions a test runner
 * cannot ask the real API: was the right graph built, and was it taken down.
 * Time is manual: `advance(seconds)` moves `currentTime` and fires `onended`
 * for every source whose stop time has passed.
 *
 * Not a `*.test.ts` file because several suites share it; nothing in the
 * shipped audio code imports it.
 */

export interface ParamEvent {
  readonly method:
    | "setValueAtTime"
    | "linearRampToValueAtTime"
    | "exponentialRampToValueAtTime"
    | "setTargetAtTime"
    | "cancelScheduledValues";
  readonly value: number;
  readonly time: number;
}

export class MockAudioParam {
  value: number;
  readonly events: ParamEvent[] = [];
  constructor(initial: number) {
    this.value = initial;
  }
  setValueAtTime(value: number, time: number): this {
    this.events.push({ method: "setValueAtTime", value, time });
    this.value = value;
    return this;
  }
  linearRampToValueAtTime(value: number, time: number): this {
    this.events.push({ method: "linearRampToValueAtTime", value, time });
    this.value = value;
    return this;
  }
  exponentialRampToValueAtTime(value: number, time: number): this {
    if (value === 0) throw new RangeError("exponentialRampToValueAtTime cannot target zero");
    this.events.push({ method: "exponentialRampToValueAtTime", value, time });
    this.value = value;
    return this;
  }
  setTargetAtTime(value: number, time: number): this {
    this.events.push({ method: "setTargetAtTime", value, time });
    this.value = value;
    return this;
  }
  cancelScheduledValues(time: number): this {
    this.events.push({ method: "cancelScheduledValues", value: this.value, time });
    return this;
  }
}

export class MockAudioNode {
  readonly outputs: unknown[] = [];
  connectCount = 0;
  disconnectCount = 0;
  constructor(readonly kind: string) {}
  connect<T>(destination: T): T {
    this.outputs.push(destination);
    this.connectCount++;
    return destination;
  }
  disconnect(): void {
    this.outputs.length = 0;
    this.disconnectCount++;
  }
}

export class MockScheduledSource extends MockAudioNode {
  onended: (() => void) | null = null;
  startTime: number | null = null;
  stopTime: number | null = null;
  ended = false;
  start(when = 0): void {
    if (this.startTime !== null) throw new Error("already started");
    this.startTime = when;
  }
  stop(when = 0): void {
    if (this.startTime === null) throw new Error("cannot stop before start");
    // The real API keeps the earliest stop.
    this.stopTime = this.stopTime === null ? when : Math.min(this.stopTime, when);
  }
}

export class MockPeriodicWave {
  constructor(
    readonly real: Float32Array,
    readonly imag: Float32Array,
  ) {}
}

export class MockOscillator extends MockScheduledSource {
  type: OscillatorType = "sine";
  wave: MockPeriodicWave | null = null;
  readonly frequency = new MockAudioParam(440);
  constructor() {
    super("oscillator");
  }
  setPeriodicWave(wave: MockPeriodicWave): void {
    this.wave = wave;
  }
}

export class MockBufferSource extends MockScheduledSource {
  buffer: MockAudioBuffer | null = null;
  loop = false;
  readonly playbackRate = new MockAudioParam(1);
  constructor() {
    super("bufferSource");
  }
}

export class MockGain extends MockAudioNode {
  readonly gain = new MockAudioParam(1);
  constructor() {
    super("gain");
  }
}

export class MockAudioBuffer {
  private readonly data: Float32Array;
  constructor(
    readonly numberOfChannels: number,
    readonly length: number,
    readonly sampleRate: number,
  ) {
    this.data = new Float32Array(length);
  }
  getChannelData(): Float32Array {
    return this.data;
  }
}

export class MockAudioContext {
  currentTime = 0;
  sampleRate = 48_000;
  state: AudioContextState | "interrupted" = "suspended";
  onstatechange: (() => void) | null = null;
  readonly destination = new MockAudioNode("destination");
  readonly created: MockAudioNode[] = [];
  readonly waves: MockPeriodicWave[] = [];
  closed = false;
  /** Set false to make `resume()` reject, like a call outside a user gesture. */
  allowResume = true;
  resumeCalls = 0;

  createOscillator(): MockOscillator {
    return this.track(new MockOscillator());
  }
  createGain(): MockGain {
    return this.track(new MockGain());
  }
  createBufferSource(): MockBufferSource {
    return this.track(new MockBufferSource());
  }
  createBuffer(channels: number, length: number, sampleRate: number): MockAudioBuffer {
    return new MockAudioBuffer(channels, length, sampleRate);
  }
  createPeriodicWave(real: Float32Array, imag: Float32Array): MockPeriodicWave {
    const wave = new MockPeriodicWave(real, imag);
    this.waves.push(wave);
    return wave;
  }

  private setState(next: AudioContextState | "interrupted"): void {
    if (this.state === next) return;
    this.state = next;
    this.onstatechange?.();
  }
  async resume(): Promise<void> {
    this.resumeCalls++;
    if (!this.allowResume) throw new DOMException("not allowed", "NotAllowedError");
    this.setState("running");
  }
  async suspend(): Promise<void> {
    this.setState("suspended");
  }
  async close(): Promise<void> {
    this.closed = true;
    this.setState("closed");
  }
  /** Simulates the OS taking the audio session away. */
  interrupt(): void {
    this.setState("interrupted");
  }

  advance(seconds: number): void {
    this.currentTime += seconds;
    for (const node of this.created) {
      if (!(node instanceof MockScheduledSource)) continue;
      if (node.ended || node.stopTime === null) continue;
      if (node.stopTime > this.currentTime) continue;
      node.ended = true;
      node.onended?.();
    }
  }

  get oscillators(): MockOscillator[] {
    return this.created.filter((n): n is MockOscillator => n instanceof MockOscillator);
  }
  get bufferSources(): MockBufferSource[] {
    return this.created.filter((n): n is MockBufferSource => n instanceof MockBufferSource);
  }
  get gains(): MockGain[] {
    return this.created.filter((n): n is MockGain => n instanceof MockGain);
  }
  get sources(): MockScheduledSource[] {
    return this.created.filter((n): n is MockScheduledSource => n instanceof MockScheduledSource);
  }

  private track<T extends MockAudioNode>(node: T): T {
    this.created.push(node);
    return node;
  }
}

export function asAudioContext(mock: MockAudioContext): AudioContext {
  return mock as unknown as AudioContext;
}
