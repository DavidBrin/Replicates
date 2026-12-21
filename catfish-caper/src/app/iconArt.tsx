/**
 * The app icon, drawn from code like everything else (SPEC: not one file in
 * the repository is an image). Tidbit's face as 16×16 pixel art through a
 * legend, rendered by `next/og` at build time — `icon.tsx` and
 * `apple-icon.tsx` use no request-time API, so both prerender as static files.
 */
const ROWS = [
  "................",
  "..oo........oo..",
  ".oOOo......oOOo.",
  ".oOpOo....oOpOo.",
  ".oOOOOooooOOOOo.",
  "oOOdOOOOOOOOdOOo",
  "oOOOdOOOOOOdOOOo",
  "oOOOOOOOOOOOOOOo",
  "oOOeeOOOOOOeeOOo",
  "oOOewOOOOOOewOOo",
  "oOOOOOwppwOOOOOo",
  ".oOOwwwwwwwwOOo.",
  ".oOOOwwwwwwOOOo.",
  "..ooOOOOOOOOoo..",
  "....oooooooo....",
  "................",
];

const LEGEND: Readonly<Record<string, string>> = {
  ".": "#081842",
  o: "#181039",
  e: "#181039",
  O: "#ff9c31",
  d: "#c66339",
  w: "#fff7de",
  p: "#ef6b7b",
};

/** The face at `cell` px per art pixel, centred on an abyss square of `size` px. */
export function IconArt({ size, cell }: { size: number; cell: number }) {
  return (
    <div
      style={{
        width: size,
        height: size,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "#081842",
      }}
    >
      <div style={{ display: "flex", flexDirection: "column" }}>
        {ROWS.map((row, y) => (
          <div key={y} style={{ display: "flex" }}>
            {[...row].map((ch, x) => (
              <div key={x} style={{ width: cell, height: cell, background: LEGEND[ch] ?? "#081842" }} />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
