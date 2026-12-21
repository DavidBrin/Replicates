// @vitest-environment node
/**
 * Every route stays static (SPEC §10 "Hosting", D10): no route handler, no
 * dynamic segment and no server function anywhere under `src/app`, so the
 * build prerenders everything and Vercel serves it from the CDN with zero
 * function invocations. The build log's "○ (Static)" column is the final word;
 * this catches the usual ways a server feature creeps in, at unit-test speed.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { basename, join, relative } from "node:path";

import { describe, expect, it } from "vitest";

const APP_DIR = join(process.cwd(), "src", "app");

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const full = join(dir, entry);
    return statSync(full).isDirectory() ? [full, ...walk(full)] : [full];
  });
}

const ALL = walk(APP_DIR);
const FILES = ALL.filter((f) => /\.(ts|tsx)$/.test(f) && !/\.test\.tsx?$/.test(f));

describe("the app routes stay static", () => {
  it("has no route handlers", () => {
    expect(FILES.filter((f) => /^route\.(ts|tsx)$/.test(basename(f))).map((f) => relative(APP_DIR, f))).toEqual([]);
  });

  it("has no dynamic segments", () => {
    expect(ALL.filter((f) => /\[.*\]/.test(relative(APP_DIR, f)))).toEqual([]);
  });

  it("uses no server functions, request-time APIs or dynamic config", () => {
    const offenders = FILES.filter((f) =>
      /["']use server["']|from ["']next\/headers["']|export const dynamic|export const revalidate|generateStaticParams|generateImageMetadata/.test(
        readFileSync(f, "utf8"),
      ),
    );
    expect(offenders.map((f) => relative(APP_DIR, f))).toEqual([]);
  });
});
