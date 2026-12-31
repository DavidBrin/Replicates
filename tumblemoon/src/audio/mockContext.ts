/** Just enough of Web Audio to ask what was built, when it plays and whether it was taken down. */
export class Param {
  value: number;
  /** Writes since creation, to check the per-frame path stays quiet. */
  writes = 0;
  events: { method: string; value: number; time: number }[] = [];
  constructor(value: number) { this.value = value; }
  private write(method: string, value: number, time: number) { this.writes++; this.events.push({ method, value, time }); }
  setValueAtTime(v: number, t: number) { this.write("set", v, t); this.value = v; }
  linearRampToValueAtTime(v: number, t: number) { this.write("linear", v, t); }
  exponentialRampToValueAtTime(v: number, t: number) {
    if (v <= 0) throw new RangeError("exponential ramp needs a positive target");
    this.write("exponential", v, t);
  }
  setTargetAtTime(v: number, t: number) { this.write("target", v, t); this.value = v; }
  cancelScheduledValues(t: number) { this.write("cancel", this.value, t); }
}

export class Node {
  readonly outputs = new Set<Node>();
  disconnected = false;
  readonly kind: string;
  readonly gain = new Param(1);
  readonly frequency = new Param(440);
  readonly detune = new Param(0);
  readonly Q = new Param(1);
  readonly threshold = new Param(0);
  readonly knee = new Param(0);
  readonly ratio = new Param(1);
  readonly attack = new Param(0);
  readonly release = new Param(0);
  type = "";
  buffer: unknown = null;
  loop = false;
  onended: (() => void) | null = null;
  startTime: number | null = null;
  stopTime = Infinity;
  ended = false;
  constructor(kind: string) { this.kind = kind; }
  connect(to: Node) { this.outputs.add(to); return to; }
  disconnect() { this.outputs.clear(); this.disconnected = true; }
  start(when = 0) {
    if (this.startTime !== null) throw new Error("started twice");
    this.startTime = when;
  }
  stop(when = 0) {
    if (this.startTime === null) throw new Error("stopped before start");
    this.stopTime = when;
  }
  get isSource() { return this.kind === "oscillator" || this.kind === "bufferSource"; }
}

export class MockContext {
  currentTime = 0;
  sampleRate = 8000;
  state = "suspended";
  closed = false;
  readonly nodes: Node[] = [];
  readonly destination = new Node("destination");
  private make(kind: string) { const n = new Node(kind); this.nodes.push(n); return n; }
  createGain() { return this.make("gain"); }
  createOscillator() { return this.make("oscillator"); }
  createBufferSource() { return this.make("bufferSource"); }
  createBiquadFilter() { return this.make("filter"); }
  createDynamicsCompressor() { return this.make("compressor"); }
  createBuffer(_channels: number, length: number) {
    const data = new Float32Array(length);
    return { getChannelData: () => data };
  }
  resume() { this.state = "running"; return Promise.resolve(); }
  suspend() { this.state = "suspended"; return Promise.resolve(); }
  close() { this.closed = true; this.state = "closed"; return Promise.resolve(); }

  get sources() { return this.nodes.filter((n) => n.isSource); }
  /** Sources that are not the two looping beds. */
  get notes() { return this.sources.filter((n) => n.stopTime !== Infinity); }
  advance(seconds: number) {
    this.currentTime += seconds;
    for (const n of this.sources) {
      if (n.ended || n.stopTime > this.currentTime) continue;
      n.ended = true;
      n.onended?.();
    }
  }
  /** Whether a sound from this node could reach the speakers: connected, and no gain on the way is zero. */
  audible(node: Node): boolean {
    if (node === this.destination) return true;
    if (node.kind === "gain" && node.gain.writes === 0 && node.gain.value === 0) return false;
    return [...node.outputs].some((o) => this.audible(o));
  }
  asContext() { return this as unknown as AudioContext; }
}
