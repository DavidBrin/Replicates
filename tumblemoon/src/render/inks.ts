/** The inks each land is printed in. The only file under render/ that spells a colour. */
export interface Inks {
  name: string;
  /** Flat sky ink, and the paler ink that shows where the sky was cut. */
  sky: string; skyCut: string;
  /** Two ranges of distant hills, farther first. */
  far: string; near: string;
  /** The ground: body ink, the pale cut lines in it, and the dark overprint deep below. */
  hill: string; hillCut: string; hillDeep: string;
  /** Ground ink in the negative, where the cut ink is not pale enough to serve. */
  hillPale?: string;
  water: string; waterCut: string;
  /** Plants, rocks and mounds standing on the ground. */
  plant: string; plantCut: string;
  /** Palest ink, the same in positive and negative: the moon, stars, the cut line around the pangolin. */
  paper: string;
  /** Darkest ink: key lines. */
  key: string;
  /** Fireflies and flowers. */
  accent: string;
}

export const LANDS: readonly Inks[] = [
  { name: "Aloe Valley", sky: "#202c66", skyCut: "#4a62b3", far: "#2c4388", near: "#1f5a80", hill: "#12806c", hillCut: "#8ad9a4", hillDeep: "#0b4450", water: "#2a56a8", waterCut: "#9ccbe8", plant: "#0c3340", plantCut: "#5cc49a", paper: "#ffedb8", key: "#101a3c", accent: "#ffb52e" },
  { name: "Protea Hills", sky: "#47205c", skyCut: "#86489a", far: "#66306f", near: "#8c2f6b", hill: "#c93a68", hillCut: "#ffb3ab", hillDeep: "#6d1c4c", water: "#3d3f8f", waterCut: "#b7a9e6", plant: "#3a1240", plantCut: "#f07a8a", paper: "#ffe6c0", key: "#260f33", accent: "#ffc247" },
  { name: "Ochre Koppies", sky: "#17405c", skyCut: "#3f7d97", far: "#24566e", near: "#8a5536", hill: "#db8a2c", hillCut: "#ffdf94", hillDeep: "#8a431d", water: "#1b6a80", waterCut: "#9edbd0", plant: "#472313", plantCut: "#f2b04e", paper: "#fff0c4", key: "#10263a", accent: "#ff5f3a" },
  { name: "Salt Pan", sky: "#27507a", skyCut: "#5b8db3", far: "#3a6a92", near: "#5d93ab", hill: "#b9d6cd", hillCut: "#5f9ba0", hillDeep: "#2f6478", hillPale: "#eaf3e6", water: "#1f4a70", waterCut: "#a5d3dc", plant: "#1d4059", plantCut: "#8fc0c0", paper: "#fff3cf", key: "#132c48", accent: "#ff7a3d" },
  { name: "Fever Forest", sky: "#123f45", skyCut: "#2f7c78", far: "#1d565a", near: "#2f6e4c", hill: "#8fae2f", hillCut: "#eef0a0", hillDeep: "#42661f", water: "#15607a", waterCut: "#93d6c9", plant: "#1c3a1e", plantCut: "#cfd94e", paper: "#fdf3bd", key: "#0b2a2e", accent: "#ff8a3c" },
  { name: "Basalt Shore", sky: "#2f2a62", skyCut: "#6a62b0", far: "#433c80", near: "#514d9c", hill: "#6c6fd0", hillCut: "#d8d2ff", hillDeep: "#34347a", water: "#1d5890", waterCut: "#a4d4f2", plant: "#221f4c", plantCut: "#a39df0", paper: "#ffeac2", key: "#181538", accent: "#ff9d52" },
];

/** Dawn is the same everywhere: that is how it is recognised. */
export const DAWN = { burst: "#ff7048", ray: "#ffb27a", core: "#ffe7a6", wash: "#f0567a" } as const;

export type PeltId = "persimmon" | "moss" | "rainwater" | "bone";
export interface Pelt { id: PeltId; name: string; scale: string; scaleCut: string; belly: string; key: string }
export const PELTS: readonly Pelt[] = [
  { id: "persimmon", name: "Persimmon", scale: "#e8653a", scaleCut: "#ffc48a", belly: "#ffe3b8", key: "#3a1220" },
  { id: "moss", name: "Moss", scale: "#6f9a35", scaleCut: "#d9e88a", belly: "#f4efc4", key: "#1c2c14" },
  { id: "rainwater", name: "Rainwater", scale: "#3f8fc4", scaleCut: "#b5e2f2", belly: "#f3f1da", key: "#10264a" },
  { id: "bone", name: "Bone", scale: "#e9dcb6", scaleCut: "#a8895c", belly: "#fff8e2", key: "#3b2a1a" },
];

/** The negative: the ground turns pale and the sky turns to key ink. The sky stays dark, so the swap never glares. */
export function negative(k: Inks): Inks {
  return {
    ...k, sky: k.key, skyCut: k.sky, far: k.sky, near: k.far, hill: k.hillPale ?? k.hillCut, hillCut: k.hillDeep, hillDeep: k.hill,
    plant: k.hillDeep, plantCut: k.hillCut,
  };
}

export const inksFor = (landIndex: number): Inks => LANDS[landIndex % LANDS.length]!;
