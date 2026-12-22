"use client";

import { useEffect, useRef, useState } from "react";

import { renderFrame, SCREEN_H, SCREEN_W, type FrameView } from "@/render";
import { allSpriteKeys, drawSprite, sprite, spriteKeyString, type SpriteKey } from "@/render/atlas";
import { GLYPH_CHARS, drawText } from "@/render/font";
import { LAYER_H, LAYER_W, mazeLayer } from "@/render/mazeLayer";
import * as P from "@/render/palette";
import { blit, rect } from "@/render/pixels";
import { sampleMaze, sampleScenes, withTick } from "@/render/testing/samples";

/* --------------------------------------------------------------- canvas --- */

function useCanvas(w: number, h: number, scale: number, draw: (ctx: CanvasRenderingContext2D) => void, deps: unknown[]) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, w, h);
    draw(ctx);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return ref;
}

function Pixels({
  w,
  h,
  scale,
  draw,
  deps,
  label,
}: {
  w: number;
  h: number;
  scale: number;
  draw: (ctx: CanvasRenderingContext2D) => void;
  deps: unknown[];
  label?: string;
}) {
  const ref = useCanvas(w, h, scale, draw, deps);
  return (
    <figure className="flex flex-col items-center gap-1">
      <canvas
        ref={ref}
        width={w * scale}
        height={h * scale}
        style={{ width: w * scale, height: h * scale, imageRendering: "pixelated" }}
        data-testid={label ? `art-${label}` : undefined}
      />
      {label ? <figcaption className="font-mono text-[10px] opacity-70">{label}</figcaption> : null}
    </figure>
  );
}

/* --------------------------------------------------------------- groups --- */

const KEYS = allSpriteKeys();

function group(name: string, keys: SpriteKey[], scale: number) {
  return { name, keys, scale };
}

const GROUPS = [
  group("Tidbit — swim (right, left, up, down × 2)", KEYS.filter((k) => k.kind === "cat"), 4),
  group("Tidbit — faint ×6, cheer ×2", KEYS.filter((k) => k.kind === "catFaint" || k.kind === "catCheer"), 4),
  group("Mascot — the title Tidbit, still and fluke flick", KEYS.filter((k) => k.kind === "mascot"), 4),
  ...(["hunter", "ambusher", "pincer", "shy"] as const).map((shark) =>
    group(
      `${shark} — profile only (D21): swim A/B and fin-flick, level and tilted up/down; dazed, warning, returning`,
      KEYS.filter((k) => k.palette === shark && k.dir !== "left"),
      4,
    ),
  ),
  group("Food, catnip, ink, chevrons", KEYS.filter((k) => ["crumb", "catnip", "ink", "chevron"].includes(k.kind)), 6),
  group("Bubble treasure", KEYS.filter((k) => k.kind === "bubble" || k.kind === "treasure"), 4),
  group(
    "HUD, cursor, emotes, bubbles",
    KEYS.filter((k) => ["lifeIcon", "inkIcon", "cursor", "more", "emote", "decorBubble"].includes(k.kind)),
    5,
  ),
  group("Logo", KEYS.filter((k) => k.kind === "logo"), 3),
];

const PALETTES: { name: string; colours: Record<string, string> }[] = [
  { name: "ink / abyss", colours: { ink: P.INK, abyss: P.ABYSS } },
  ...P.ZONE_ORDER.map((z) => ({ name: `${z} walls`, colours: { ...P.WALLS[z] } })),
  ...P.ZONE_ORDER.map((z) => ({ name: `${z} water`, colours: { ...P.WATER[z] } })),
  { name: "Tidbit body", colours: { ...P.CAT_BODY } },
  { name: "Tidbit tail", colours: { ...P.CAT_TAIL } },
  ...(["hunter", "ambusher", "pincer", "shy"] as const).map((s) => ({ name: s, colours: { ...P.SHARK_PALETTE[s] } })),
  { name: "dazed", colours: { ...P.DAZED } },
  { name: "catnip", colours: { ...P.CATNIP } },
  { name: "krill", colours: { ...P.KRILL } },
  { name: "bubble", colours: { ...P.BUBBLE } },
  { name: "text box", colours: { ...P.UI } },
  { name: "HUD", colours: { ...P.HUD } },
  { name: "surface", colours: { ...P.SURFACE } },
  { name: "sand", colours: { ...P.SAND } },
  { name: "logo", colours: { ...P.LOGO } },
  ...Object.entries(P.TREASURE_PALETTE).map(([k, v]) => ({ name: k, colours: { ...v } })),
];

const SCENES = sampleScenes();

/* ------------------------------------------------------------------ page --- */

export function Gallery() {
  const [tick, setTick] = useState(0);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    const loop = () => {
      setTick((t) => t + 1);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [playing]);

  return (
    <main className="min-h-dvh p-6 font-mono text-sm" style={{ background: P.ABYSS, color: P.HUD.text }}>
      <header className="mb-6 flex items-center gap-4">
        <h1 className="text-lg">Catfish Caper — art gallery</h1>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={playing} onChange={(e) => setPlaying(e.target.checked)} data-testid="animate" />
          animate (tick {tick})
        </label>
      </header>

      <section className="mb-10">
        <h2 className="mb-3 text-base">Scenes (2×)</h2>
        <div className="flex flex-wrap gap-6">
          {SCENES.map(({ name, frame }) => (
            <Pixels
              key={name}
              label={name}
              w={SCREEN_W}
              h={SCREEN_H}
              scale={2}
              deps={[name, tick]}
              draw={(ctx) => renderFrame(ctx, withTick(frame as FrameView, tick))}
            />
          ))}
        </div>
      </section>

      <section className="mb-10">
        <h2 className="mb-3 text-base">Sprites</h2>
        {GROUPS.map((g) => (
          <div key={g.name} className="mb-6">
            <h3 className="mb-2 opacity-80">{g.name}</h3>
            <div className="flex flex-wrap gap-3 rounded p-3" style={{ background: P.WATER.shallows.lane }}>
              {g.keys.map((key) => {
                const s = sprite(key);
                return (
                  <Pixels
                    key={spriteKeyString(key)}
                    label={spriteKeyString(key)}
                    w={s.w}
                    h={s.h}
                    scale={g.scale}
                    deps={[spriteKeyString(key)]}
                    draw={(ctx) => drawSprite(ctx, key, 0, 0)}
                  />
                );
              })}
            </div>
          </div>
        ))}
      </section>

      <section className="mb-10">
        <h2 className="mb-3 text-base">Font (5×7 in 8×8, 4×)</h2>
        <Pixels
          w={8 * 24 + 8}
          h={8 * 4 + 8}
          scale={4}
          deps={[]}
          draw={(ctx) => {
            rect(ctx, 0, 0, 8 * 24 + 8, 40, P.UI.paper);
            GLYPH_CHARS.forEach((ch, i) => drawText(ctx, ch, 4 + (i % 24) * 8, 4 + Math.floor(i / 24) * 10, P.UI.text));
          }}
        />
      </section>

      <section className="mb-10">
        <h2 className="mb-3 text-base">Maze layers, one per zone (2×)</h2>
        <div className="flex flex-wrap gap-6">
          {P.ZONE_ORDER.map((zone) => (
            <Pixels
              key={zone}
              label={zone}
              w={LAYER_W}
              h={LAYER_H}
              scale={2}
              deps={[zone]}
              draw={(ctx) => blit(ctx, mazeLayer(sampleMaze(zone), zone, { phase: 0, flash: 0 }), 0, 0)}
            />
          ))}
        </div>
      </section>

      <section className="mb-10">
        <h2 className="mb-3 text-base">Palettes</h2>
        <div className="grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-3">
          {PALETTES.map((p) => (
            <div key={p.name}>
              <div className="mb-1 opacity-80">{p.name}</div>
              <div className="flex gap-1">
                {Object.entries(p.colours).map(([k, hex]) => (
                  <div key={k} className="flex flex-col items-center">
                    <div className="h-8 w-8 rounded-sm" style={{ background: hex, outline: `1px solid ${P.UI.border2}` }} />
                    <span className="text-[9px] opacity-70">{k}</span>
                    <span className="text-[9px] opacity-70">{hex}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
