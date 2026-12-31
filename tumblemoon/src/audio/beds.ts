/** Rolling rumble and wind: two looped noises that only ever have their parameters nudged. */
import type { Graph } from "./graph.ts";

const RUMBLE = 0;
const RUMBLE_CUT = 1;
const WIND = 2;
const WIND_CUT = 3;
const TAU = [0.08, 0.15, 0.18, 0.2] as const;
/** Changes smaller than this are not worth a parameter write. */
const STEP = [0.004, 12, 0.004, 25] as const;

export interface Beds {
  params: AudioParam[];
  last: number[];
  sources: AudioBufferSourceNode[];
  nodes: AudioNode[];
}

export function buildBeds(g: Graph): Beds {
  const make = (type: BiquadFilterType, freq: number, q: number, offset: number) => {
    const source = g.ctx.createBufferSource();
    const filter = g.ctx.createBiquadFilter();
    const gain = g.ctx.createGain();
    source.buffer = g.noise;
    source.loop = true;
    filter.type = type;
    filter.frequency.value = freq;
    filter.Q.value = q;
    gain.gain.value = 0;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(g.sfx);
    source.start(0, offset);
    return { source, filter, gain };
  };
  const rumble = make("lowpass", 120, 0.5, 0);
  const wind = make("bandpass", 500, 0.9, 0.9);
  return {
    params: [rumble.gain.gain, rumble.filter.frequency, wind.gain.gain, wind.filter.frequency],
    last: [0, 120, 0, 500],
    sources: [rumble.source, wind.source],
    nodes: [rumble.source, rumble.filter, rumble.gain, wind.source, wind.filter, wind.gain],
  };
}

function nudge(b: Beds, which: number, value: number, at: number): void {
  const last = b.last[which]!;
  if (value === last || (value !== 0 && Math.abs(value - last) < STEP[which]!)) return;
  b.last[which] = value;
  b.params[which]!.setTargetAtTime(value, at, TAU[which]!);
}

export function updateBeds(b: Beds, at: number, playing: boolean, speed: number, grounded: boolean, inWater: boolean): void {
  // Nothing at a crawl, then rising fast.
  const s = playing ? Math.min(1, Math.max(0, (speed - 0.08) / 0.8)) : 0;
  const air = s * s;
  nudge(b, RUMBLE, grounded ? s * (inWater ? 0.28 : 0.23) : 0, at);
  nudge(b, RUMBLE_CUT, inWater ? 110 : 110 + 420 * s, at);
  nudge(b, WIND, air * (inWater ? 0.015 : grounded ? 0.04 : 0.16), at);
  nudge(b, WIND_CUT, inWater ? 300 : 420 + 1100 * s, at);
}

export function stopBeds(b: Beds): void {
  for (const source of b.sources) source.stop();
  for (const node of b.nodes) node.disconnect();
}
