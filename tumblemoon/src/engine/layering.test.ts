import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const src = join(fileURLToPath(import.meta.url), "../..");

function sources(folder: string) {
  return readdirSync(join(src, folder), { recursive: true, encoding: "utf8" })
    .filter((name) => name.endsWith(".ts") && !name.endsWith(".test.ts"))
    .map((name) => ({
      name: `${folder}/${name}`,
      // Comments may name what the code must not touch.
      code: readFileSync(join(src, folder, name), "utf8").replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, ""),
    }));
}
const IMPORT = /\b(?:import|export)\s+(type\s+)?(?:[\w*{}\s,]+?\sfrom\s+)?["']([^"']+)["']|\bimport\(\s*["']([^"']+)["']/g;

describe.each([["engine", false], ["progress", true]] as const)("src/%s", (folder, mayImportTypes) => {
  it("imports nothing from other layers", () => {
    const files = sources(folder);
    expect(files.length).toBeGreaterThan(1);
    const bad = files.flatMap(({ name, code }) => [...code.matchAll(IMPORT)]
      .filter((m) => !(m[2] ?? m[3])!.startsWith("./") && !(mayImportTypes && m[1]))
      .map((m) => `${name}: ${m[2] ?? m[3]}`));
    expect(bad).toEqual([]);
  });

  it("touches no clock, Math.random or browser global", () => {
    const bad = sources(folder).filter(({ code }) => /\bMath\.random\b|\bDate\b|\bperformance\b|\bwindow\b|\bdocument\b/.test(code));
    expect(bad.map((f) => f.name)).toEqual([]);
  });
});
