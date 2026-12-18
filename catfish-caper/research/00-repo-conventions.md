# Repo conventions for `catfish-caper` — researched from island-empire, super-smash, Risk, Wikipedia and the root

(Codebase reader lane, 2026-12-18. Read-only pass. Builds on `island-empire/research/00-repo-conventions.md`, which is still right about scaffolding, persistence and the Wikipedia hook; this document re-verifies it against the newest siblings, adds what a **real-time canvas game** needs, and flags what changed. Every path is relative to the `Replicates/` repo root unless noted. Nothing was modified; no `.env*`, `.vercel/`, `.next/`, `.data/` or `.playwright-mcp/` file was opened.)

---

## 0. Read this first — what is surprising, and what changed since the last conventions doc

1. **super-smash is no longer on Vercel.** It deploys to a Cloudflare Worker (`wrangler.jsonc`, `"deploy": "node scripts/models/check.mjs && next build && wrangler deploy"`, `output: "export"` in `next.config.ts`, live at `david-smash.leaders-game.workers.dev`). `super-smash/DECISIONS.md` line ~1478: *"Vercel Hobby cannot host the signalling"* (WebSockets close at 300 s). Catfish-caper has no server, so none of that applies. **Template for hosting = `island-empire` / `Risk`, not `super-smash`.** Do **not** copy from super-smash: `engines.node: "^26.0.0"`, `.nvmrc`, `output: "export"`, `wrangler`, `playwright.online.config.ts`, the `worker/` folder. (`output: "export"` produces a static `out/` folder that `next start` is not meant to serve, and the house Playwright config uses `next start`.)
2. **Only super-smash has a real-time fixed-timestep loop.** island-empire and Risk are turn-based: their `requestAnimationFrame` loop only repaints when a dirty flag says something changed. For Pac-Man copy the `matchRunner.ts` accumulator pattern (§3), keep island-empire's palette/atlas/pix/camera/ports/debug-handle patterns (§2).
3. **Node 22+/26 jsdom has no usable `localStorage`.** Both island-empire (`src/components/ui/localStorage.test-support.ts`, `installMemoryLocalStorage()`) and Risk (`src/adapters/localStorage/testStorage.ts`, `installMemoryStorage()`) ship an in-memory `Storage` shim because *"this Node build runs jsdom without `--localstorage-file`, so `window.localStorage` is genuinely absent"*. Local Node here is **v26.0.0**, pnpm **11.22.0**. Any high-score test needs the shim from day one.
4. **jsdom has no canvas.** `getContext("2d")` returns null. `island-empire/src/render/sprites/atlas.test.ts` stubs `HTMLCanvasElement.prototype.getContext` with a recording fake and `vi.stubGlobal("OffscreenCanvas", undefined)`. Every painter/atlas test must do the same.
5. **Debug-handle gating differs by sibling** (§2.7). island-empire: on outside production, or `NEXT_PUBLIC_ISLAND_DEBUG=1`, or `?debug=1`. Risk (newest): **only** `process.env.NEXT_PUBLIC_RISK_DEBUG === "1"`, and it must be a literal member access or Next will not inline it. super-smash installs unconditionally. Recommended for catfish-caper: Risk's strict form with `NEXT_PUBLIC_CATFISH_DEBUG`.
6. **`pnpm` 11 swallows `--` args** (`pnpm run dev -- --port 3000` hands Next `--port` as the project dir; documented in `super-smash/playwright.config.ts`). Use `pnpm exec next start --port ${PORT}` in Playwright and bake `--port` into the `dev` script (Risk does: `"dev": "next dev --port 3300"`).
7. **The root `.DS_Store` is tracked and shows modified in `git status`.** Stage by explicit path (`git add catfish-caper README.md Wikipedia/...`), never `git add -A` / `-u`.
8. **A `.vercel` dir exists at the repo root** (listed, not opened; also `.vercel` is in the root `.gitignore`). Per-app deploys are linked inside each app folder, so **always `cd catfish-caper` before any `vercel` command** — a root-level deploy would target whatever the root is linked to.
9. **`catfish-caper/docs/screenshots/` and `catfish-caper/research/` already exist and are empty**; nothing else is scaffolded yet.
10. **No `CLAUDE.md` / `AGENTS.md` exists anywhere in the repo**, and `next.config.ts` sets `agentRules: false` so Next does not emit one. Do not add one.
11. **Test-count figures live in four places** and must agree at the end (§4.1): project README (stats line + Quick-start comment), root README, `Wikipedia/src/content/projects.ts` `testStats`, and the Wikipedia article. Risk has dedicated commits for this ("final test counts in both READMEs").
12. **The Wikipedia count test will fail the moment `projects.ts` gains an entry**: `Wikipedia/src/content/__tests__/projects.test.ts` hard-codes `toHaveLength(12)` non-demo projects (§6).

---

## 1. Exact scaffolding to copy

Reference trio, newest first: `Risk/` (Oct 2026, ES2022 + `noUncheckedIndexedAccess`), `island-empire/` (Sep/Oct 2026, same), `super-smash/` (newest commit Nov 2026, but Cloudflare-specific; use only for the real-time parts). Next **16.3.0**, React **19.2.8** are pinned identically in all three.

### 1.1 `package.json` (recommended, derived from island-empire minus every DB dependency)

Pinned versions as of the newest sibling (`island-empire`/`Risk` are identical here; super-smash differs only in `zustand ^5.0.14`, `@playwright/test ^1.56.1`):

```json
{
  "name": "catfish-caper",
  "version": "1.0.0",
  "private": true,
  "description": "…one sentence, as Risk's package.json has…",
  "scripts": {
    "dev": "next dev --port 3500",
    "build": "next build",
    "start": "next start",
    "lint": "eslint .",
    "test": "vitest run",
    "test:watch": "vitest",
    "test:e2e": "playwright test",
    "test:e2e:ui": "playwright test --ui",
    "test:e2e:capture": "CAPTURE=1 playwright test screenshots --project=desktop-chrome",
    "typecheck": "tsc --noEmit",
    "verify": "pnpm run typecheck && pnpm run lint && pnpm run test"
  },
  "dependencies": {
    "clsx": "^2.1.1",
    "next": "16.3.0",
    "react": "19.2.8",
    "react-dom": "19.2.8",
    "zod": "^4.4.3",
    "zustand": "^5.0.15"
  },
  "devDependencies": {
    "@playwright/test": "^1.62.1",
    "@tailwindcss/postcss": "^4",
    "@testing-library/jest-dom": "^7.0.0",
    "@testing-library/react": "^16.3.2",
    "@testing-library/user-event": "^14.6.3",
    "@types/node": "^20",
    "@types/react": "^19",
    "@types/react-dom": "^19",
    "@vitejs/plugin-react": "^6.0.5",
    "@vitest/coverage-v8": "^4.1.10",
    "eslint": "^9",
    "eslint-config-next": "16.3.0",
    "fast-check": "^4.3.0",
    "jsdom": "^30.0.1",
    "tailwindcss": "^4",
    "typescript": "^5",
    "vite": "^8.2.1",
    "vite-tsconfig-paths": "^6.1.1",
    "vitest": "^4.1.10"
  }
}
```

What was dropped from island-empire/Risk because catfish-caper is client-only: `@electric-sql/pglite`, `@neondatabase/serverless`, `nanoid`, `server-only`, `ws`, `@types/ws`, and the scripts `db:push`, `build:schema`, `prebuild`. `zod` and `zustand` are optional (zod only if localStorage payloads are validated; zustand for menu/session-UI state, never for the 60 Hz sim). `clsx` is in every sibling. No `engines`, no `.nvmrc` (island-empire and Risk have neither; Vercel picks its default Node).

Script names the house always has: `dev build start lint test test:watch test:e2e test:e2e:ui typecheck verify`. Risk adds `test:e2e:capture`. `"verify"` is exactly `typecheck && lint && test` (e2e is separate because it builds).

Fonts: island-empire loads **Pixelify Sans** with `next/font/google` in `src/app/layout.tsx` (`weight: ["400","700"], subsets: ["latin"], variable: "--font-pixel", display: "swap"`); it is downloaded at build time and self-served, so there is no runtime Google request. For a Game Boy look `Press_Start_2P` is available the same way (recommendation, not seen in a sibling).

### 1.2 `tsconfig.json` — Risk/island-empire form (byte-identical to each other)

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "lib": ["dom", "dom.iterable", "esnext"],
    "allowJs": true,
    "skipLibCheck": true,
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "noEmit": true,
    "esModuleInterop": true,
    "module": "esnext",
    "moduleResolution": "bundler",
    "resolveJsonModule": true,
    "isolatedModules": true,
    "jsx": "react-jsx",
    "incremental": true,
    "plugins": [{ "name": "next" }],
    "paths": { "@/*": ["./src/*"] }
  },
  "include": ["next-env.d.ts", "**/*.ts", "**/*.tsx", ".next/types/**/*.ts", ".next/dev/types/**/*.ts", "**/*.mts"],
  "exclude": ["node_modules"]
}
```

(Real files format `plugins`/`paths` over several lines; formatting is not load-bearing.) super-smash uses `ES2017` without `noUncheckedIndexedAccess`; the two engine-heavy newer projects use the strict form and write `arr[i]!` / `as T` all over (e.g. `levels.test.ts`, `units.ts`). A tile-grid engine will do the same. `next-env.d.ts` is **tracked** (don't gitignore it); `tsconfig.tsbuildinfo` is ignored via `*.tsbuildinfo`.

### 1.3 `eslint.config.mjs` — island-empire form plus Risk's `research/**` ignore

```js
import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Playwright artifacts
    "playwright-report/**",
    "test-results/**",
    // Research evidence: reference code and third-party data, never shipped.
    "research/**",
  ]),
]);

export default eslintConfig;
```

### 1.4 `postcss.config.mjs` (identical in every project)

```js
const config = {
  plugins: {
    "@tailwindcss/postcss": {},
  },
};

export default config;
```

And in `src/app/globals.css` (island-empire): `@import "tailwindcss" source(none);` then `@source "../**/*.{ts,tsx}";`. The comment explains why: Tailwind v4's automatic content walk would read `research/screenshots/*.png` and extract "class names" from compressed bytes — *"a lesson the Linear replica learned as a 500 on every route."* Keep both lines.

### 1.5 `next.config.ts` — island-empire/Risk minus the PGlite/Neon blocks

```ts
import { fileURLToPath } from "node:url";
import type { NextConfig } from "next";

/**
 * Intentionally minimal — everything else is Next's default, which is also
 * what Vercel detects with zero configuration. The shape mirrors the sibling
 * replicas (`island-empire`, `Risk`); see `research/00-repo-conventions.md`.
 */
const nextConfig: NextConfig = {
  reactStrictMode: true,

  // The dev badge floats over the bottom-left corner, which is exactly where
  // <the HUD's lives column / score lives>. It gets in the way of the game
  // and of its screenshots.
  devIndicators: false,

  // Don't emit AGENTS.md / CLAUDE.md into the deliverable.
  agentRules: false,

  // Pin Turbopack's inferred workspace root to this package. Without it,
  // Turbopack walks up from cwd looking for the "highest" lockfile and can land
  // on a sibling project's one — this package is a subdirectory of a larger
  // multi-project repo, not its own git root.
  turbopack: {
    root: fileURLToPath(new URL(".", import.meta.url)),
  },
};

export default nextConfig;
```

Omit `serverExternalPackages` and `outputFileTracingIncludes` (they exist only for PGlite/Neon). Keep the **default** output (not `export`) so `next start` works for Playwright, as island-empire and Risk do.

### 1.6 `vitest.config.mts` + `vitest.setup.ts`

island-empire/Risk config minus the `server-only` alias and the 30 s PGlite timeouts (equivalently super-smash's, minus its `worker/**` include):

```ts
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import tsconfigPaths from "vite-tsconfig-paths";

export default defineConfig({
  plugins: [tsconfigPaths(), react()],
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./vitest.setup.ts"],
    include: ["src/**/*.test.{ts,tsx}"],
    css: false,
  },
});
```

If any config needs a file path, use `fileURLToPath(new URL(..., import.meta.url))`, **not** `URL.pathname` — *"this repository lives under a directory with a space in its name"* (`Personal Projects`). The layering test likewise resolves `join(process.cwd(), "src", "engine")` rather than `import.meta.url` (vitest serves tests over an `http:` URL under jsdom, so `fileURLToPath` throws).

`vitest.setup.ts` (copy super-smash's, the shorter of the two): `import "@testing-library/jest-dom/vitest"`; `afterEach(cleanup)`; a shared `vi.mock("next/navigation", …)` exporting `routerMock` (`push/replace/back/forward/refresh/prefetch`), `usePathname`, `useSearchParams`, `useParams`, `redirect`, `notFound` (island-empire's variant also exports `setSearchParams`/`setRouteParams`); jsdom shims for `matchMedia`, `ResizeObserver`, `IntersectionObserver`, `Element.prototype.scrollIntoView ??= vi.fn()`, and `window.focus = () => {}` (jsdom otherwise logs "Not implemented: Window's focus()" — a keyboard game refocuses constantly). All shims are guarded `typeof window !== "undefined"` because some suites opt into `// @vitest-environment node`. The shared-mock rationale comment: *"a component that starts using a new navigation hook fails loudly here instead of in one unlucky suite."*

### 1.7 `playwright.config.ts` — production build, unique port **3500**

Ports taken (verified against every `playwright.config.ts`): dollar-pixels 3000, super-smash 3000 (and 8787 online), Linear 3100, island-empire 3200, Wikipedia 3211, Risk 3300, youtube 3400, fl-studio 3401. **3500 is free.**

```ts
import { defineConfig, devices } from "@playwright/test";

/**
 * The port is configurable, and that is not a nicety: this package is one of
 * several sibling Next apps in the same repository, and a stray `next dev`
 * from one of the others holds :3000 often enough that it has already
 * happened. `PORT` moves both the server and the baseURL together.
 */
const PORT = Number(process.env.PORT ?? 3500);
const BASE_URL = `http://localhost:${PORT}`;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: "html",
  use: {
    baseURL: BASE_URL,
    trace: "on-first-retry",
    viewport: { width: 1280, height: 800 },
    actionTimeout: 10_000, // Risk: a control that became unreachable fails fast with "intercepts pointer events"
  },
  projects: [
    { name: "desktop-chrome", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile-chrome", use: { ...devices["Pixel 7"] } }, // keep only if touch controls ship (§2.5)
  ],
  webServer: {
    /** A production build, not `next dev`: …(house comment: dev compiles each route lazily, and that cost lands inside whichever assertion is first through a page)… */
    command: `pnpm run build && pnpm exec next start --port ${PORT}`,
    url: BASE_URL,
    reuseExistingServer: !process.env.CI,
    timeout: 600_000,
    env: {
      // Inlined at build time: installs `window.__catfishDebug` on the play route.
      NEXT_PUBLIC_CATFISH_DEBUG: "1",
    },
  },
});
```

Notes: (a) island-empire/Risk pass the debug flag through `webServer.env` exactly like this; (b) with `reuseExistingServer: !CI`, a leftover server on the port that was built *without* the flag has no debug handle — kill it before running; (c) the **desktop-only variant** is precedented: super-smash runs `desktop-chrome` only at 1280×720 with a long comment justifying it (*"every control scheme is a physical key, a phone has no keys"*) and uses `next dev` — but island-empire/Risk both run `desktop-chrome` + `mobile-chrome (Pixel 7)` against a production build, which is the better template for a game that will have touch controls. Decide by whether swipe/D-pad ships.

### 1.8 `pnpm-workspace.yaml` (identical in island-empire/Linear; Risk/super-smash add comments + entries)

```yaml
allowBuilds:
  unrs-resolver: true
```

Not a real workspace — it is pnpm 11's build-script approval list (`unrs-resolver` is the native-binary package that needs approval to run its install script); every sibling carries this identical entry, so copy it rather than discover why. Commit `pnpm-lock.yaml` too (tracked in all three).

### 1.9 `.gitignore` (island-empire's, minus the PGlite `.data/` block)

```
node_modules/
.next/
out/
build/
coverage/

test-results/
playwright-report/
blob-report/
.playwright-mcp/
*.tsbuildinfo
.env
.env.local
.env*.local
.DS_Store
.vercel
.env*
```

Root `.gitignore` (already covers all projects): `.playwright-mcp/`, `.superpowers/`, `super-smash/anim-*.png`, `.vercel`, `.env*`. Tracked top-level files in each sibling, for the file inventory: `.gitignore DECISIONS.md README.md SPEC.md eslint.config.mjs next-env.d.ts next.config.ts package.json playwright.config.ts pnpm-lock.yaml pnpm-workspace.yaml postcss.config.mjs tsconfig.json vitest.config.mts vitest.setup.ts` (+ `vercel.json` in island-empire/Risk, + `.env.example` in island-empire/super-smash — deliberately **not opened** in this pass; the earlier conventions doc §1 describes its zero-config comment style, and catfish-caper has no variables beyond the e2e-only `NEXT_PUBLIC_CATFISH_DEBUG`).

### 1.10 `vercel.json` — none needed

island-empire/Risk have `{ "buildCommand": "pnpm run db:push && pnpm run build" }` **only** to apply their Postgres schema; Linear and super-smash have none; dollar-pixels sets `maxDuration` for API routes. A no-DB app with no route handlers needs no `vercel.json`: Vercel detects Next + pnpm (from `pnpm-lock.yaml`) with zero configuration, which is what every `next.config.ts` header comment says.

**Hosting on the free tier, the house way** (from `Risk/README.md` and `island-empire/README.md` "Deploying", plus `Wikipedia/README.md` "Deploying to Vercel"):
- Each app is **its own Vercel project named `<folder-slug>-david`**: `risk-david` (live at `https://risk-david.vercel.app`), `island-empire-david`, `linear-david`, `dollar-pixels-david`, `bet-david`. → **`catfish-caper-david`**, `https://catfish-caper-david.vercel.app`.
- Deployed **by hand from the app folder**: `npx vercel deploy --prod --yes` (no git integration; local `vercel` CLI is 69.5.1 via npx). First time: `cd catfish-caper && npx vercel link` (creates the gitignored `.vercel/project.json`).
- Keep every route static (no route handlers, cookies, headers, rewrites) so the Hobby plan runs zero functions — super-smash's SPEC §3.3 makes the same claim for its static export. Nothing in `src/app/api/` is needed.
- The live URL then goes in three places: README "Deploying" section (`**https://…**`), the root README entry (`**Live: [catfish-caper-david.vercel.app](https://…)**`), and `Wikipedia/src/content/projects.ts` `liveUrl` (+ `EXPECTED_LIVE` in the Wikipedia test).

---

## 2. Source layout and layering

### 2.1 Layout (island-empire's, with the DB layers removed and the real-time pieces added)

```
src/
  engine/        pure, deterministic TypeScript — the ONLY place rules live
    types.ts       GameState, Action/Input, EngineEvent, level definition — published FIRST
    index.ts       the public API (stub bodies throw until implemented) — published FIRST
    prng.ts        seeded PRNG (mulberry32) — no Math.random
    <rules>.ts … + <rule>.test.ts beside each
    serialize.ts   state <-> JSON
    testing/       asciiMap.ts, fixtures.ts (ASCII-art fixtures; test helpers live INSIDE engine/)
    layering.test.ts   the build-failing purity guard
  render/        canvas painters, palette, camera, sprite atlas — no image assets
    palette.ts  camera.ts  renderer.ts  animations.ts
    sprites/{pix.ts, atlas.ts, <group>.ts, index.ts}
  game/          client session runner / match runner, input, autosave, debug.ts, sessionConfig.ts
  audio/         (super-smash pattern, §3.3) synth.ts sfx.ts index.ts mockContext.ts
  input/         (super-smash puts keyboard/gamepad/schemes here; island-empire keeps input.ts in game/)
  ports/         settings.ts, localProgress.ts (interfaces + defaults)
  adapters/localStorage/   settings.ts, progress.ts (guarded)
  content/       levels as ASCII grids (island-empire: src/content/levels/ascii.ts + level01..12.ts + levels.test.ts)
  components/    game/ (HUD, modals, React over the session), menu/, ui/ (PixelButton, PixelDialog, WoodPanel…)
  app/           layout.tsx, page.tsx (title), globals.css, play/…/page.tsx ("use client")
  test-support/  empty-module.ts (only needed if a stub alias exists), localStorage shim
```

Convention details: unit tests are **colocated** (`reducer.ts` + `reducer.test.ts`); `__tests__/` subfolders appear for adapters/lib (`adapters/db/__tests__`, `lib/__tests__`); `__fixtures__/` in Risk; `*.test-support.ts` for non-test helpers (not matched by vitest's include). Every route file that touches the DOM starts `"use client"`.

### 2.2 Types/contracts first (SPEC §4.1 "Published contracts — already in the repository")

island-empire's SPEC says: these files **exist and typecheck before any slice starts; the document defers to them wherever prose and code differ**. The table lists owner + contents for `src/engine/types.ts`, `src/engine/index.ts`, `src/game/sessionConfig.ts`, `src/game/tutorialTriggers.ts`, `src/ports/*.ts`, `src/adapters/localStorage/*.ts`. Risk sharpens it: *"both [contracts] were written at their final values, with every function body throwing, before a single rule was implemented, so seven developers could build against them in parallel."* Commit sequence in island-empire: "research lanes, brief and Next.js scaffold" → "reviewed spec, decision log and published cross-slice contracts" → "five build slices landed" → "integration fixes from the first e2e pass" → "README, screenshots, root README section and Wikipedia article" → N × "codex round K — …". Reuse that skeleton.

The engine contract in SPEC (island-empire §4, "Same four rules `super-smash` enforces"): (1) no `Math.random` — only a seeded value living in state; (2) no `Date.now`/`performance.now` — no wall-clock; (3) no DOM/React/Next/other-layer imports; (4) no mutation of input state — return a new state. Cosmetic effects ride on a returned `EngineEvent[]` (island-empire) / `StepEvents` (super-smash) and never enter `GameState`.

### 2.3 Engine purity test — `island-empire/src/engine/layering.test.ts` (213 lines; Risk's has the same shape and imports `ALLOWED_PACKAGES`/`ENGINE_ENTRY_POINTS` from `./entryPoints`; super-smash's is 414 lines)

How it scans:
- `const ENGINE_DIR = join(process.cwd(), "src", "engine") + "/"`; `walk()` recurses `readdirSync/statSync`, collects `.ts`/`.tsx`, sorted. It reads the **source files**, not the bundler graph.
- `stripCommentsAndStrings(src)` is a character-by-character pass (not a regex: *"a regex that removes comments will happily eat the `//` inside a URL string"*) that blanks `//`, `/* */`, `'`, `"`, `` ` `` literals **while preserving `\n`**, so violation line numbers stay true. Exported and unit-tested.
- `importSpecifiers(src)` runs four regexes: `import/export … from "x"`, side-effect `import "x"`, dynamic `import("x")`, `require("x")`.
- `layerOf(spec)` takes the first path segment of `@/…` or `../…` specifiers (`./` → null = inside engine); `escapesEngine(file, spec)` flags a relative import whose resolved path leaves `src/engine`.
- Lists to copy and extend (island-empire values):
  ```ts
  const BANNED_PACKAGES = ["react", "react-dom", "next", "zustand", "zod"];
  const BANNED_LAYERS = ["render", "game", "components", "app", "ports", "adapters", "content", "config", "lib"];
  const BANNED_CALLS = ["Math\\.random", "Date\\.now", "performance\\.now", "new Date", "crypto\\."];
  // globals: \bwindow\b \bdocument\b \blocalStorage\b \bnavigator\b \bfetch\s*\( \brequestAnimationFrame\b \bprocess\.env\b
  ```
  **Add `audio`, `input`** to `BANNED_LAYERS` for catfish-caper (super-smash's list: `render render3d net components app audio ai input`), plus any new top-level `src/` dir you create — the list is per-project and a new dir not listed is a hole.
- Tests in the file: finds the sources (`FILES.length > 10` and requires named files like `index.ts`, `types.ts` — **update the required-file list and the threshold** for catfish-caper); no banned imports; **pins its own imports** (`new Set(importSpecifiers(header))` equals `{node:fs, node:path, vitest}`, since it is the one file exempt from the scan); no banned calls (test files exempt so perf budgets may time themselves); no browser/Node globals; and a `describe("the guard itself")` block proving it catches a forbidden import, an aliased import, a React import, allows `./prng`, catches `Math.random()` in live code, ignores it in a comment/string, and keeps line numbers across a multi-line comment.
- A bare **package** import (anything not `./`, `../` or `@/`) in a non-test engine file is itself a violation (`imports package …`): production engine code imports only siblings; test files may import `vitest`, `fast-check` and `node:*`.
- super-smash additionally bans `Math.sin/cos/tan/pow/exp/log/atan` (ECMA-262 only *recommends* precision, so two engines may differ in the last bits — a rollback/netplay concern). **Catfish-caper has no netplay, so island-empire's shorter list is enough**; a tile-grid maze engine needs no trig at all. (If the engine ever takes trig, add the super-smash ban plus its single documented exemption pattern, `TABLE_BUILDER_MARKER = "SIN_TABLE"`.)

### 2.4 Render layer — code-drawn pixel sprites (`island-empire/src/render/`)

- **Palette** (`render/palette.ts`): *"Every colour the renderer uses… Nothing in `render/` or `components/game/` may spell a hex literal that is not defined here."* Exports named constants (`OUTLINE = "#1A1010"` — *"the warm near-black every outline uses — never pure black"*, `WHITE`, per-element records like `GROUND: Record<Biome,{fill,grid,fleck}>`, `UI`, `PLAYER_HEX`) and helpers `darken/lighten/hexToRgb/rgbToHex`. The same values are mirrored as CSS variables in `globals.css` under `:root { --ie-… }` so menus/dialogs and the canvas agree. SPEC §8 documents each as a **measured** table (`Element | Colour`), "How each element is drawn" table (construction recipe per sprite), and an "Animation list" with ms durations.
- **Pixel brush** (`render/sprites/pix.ts`): `NATIVE = 32`, `HEADROOM = 8`, `SPRITE_W/H`; `interface Pix { ctx; px; rect; hline; vline; frame; disc; ball; bitmap(rows, legend, x, y); triangle }`; `createPix(ctx, originY = HEADROOM)` sets `ctx.imageSmoothingEnabled = false` and rounds every coordinate. `bitmap()` is the sprite authoring format: **rows of characters mapped through a legend, `.` transparent**, e.g. `units.ts`'s `PEASANT = [".....oooo.....", "....oHHHHo....", …]` (14×19) with `legend(colour)` mapping `o→OUTLINE`, `S→owner colour`, `s→darken(colour,.25)`, `L→lighten(colour,.35)`. That is exactly the shape for a Game-Boy-Color 16×16 cat-with-fish-tail frame. `hash2(a,b)` is a deterministic fleck hash — *"never Math.random"* in render code either.
- **Atlas** (`render/sprites/atlas.ts`): `SpriteKey { kind, colour?, biome?, frame? }`, `spriteKeyString(key)` = `` `${kind}|${colour ?? "-"}|${biome ?? "-"}|${frame ?? 0}` ``; `createAtlas()` returns `{ get(key), size, clear() }` over a `Map<string, SpriteEntry|null>`; **lazy**: first `get` allocates `makeCanvas(SPRITE_W, SPRITE_H)` (`OffscreenCanvas` if present, else `document.createElement("canvas")`, else null), calls `paint(key, ctx)` (a big `switch (key.kind)` over a `SpriteKind` string-union) and caches `{canvas, w, h, oy: HEADROOM}`. A process-wide `export const atlas = createAtlas()`. `atlas.test.ts` has an `ALL_KINDS` array so adding a kind without a painter fails.
- **Blit** (`render/renderer.ts`): `render(ctx, state, ui, camera, now)` is *"a pure function of its arguments… never mutates anything it is given"*; sets `ctx.imageSmoothingEnabled = false`; `blit(f, entry, x, y, size)` does `ctx.drawImage(entry.canvas, x, y - entry.oy * s, entry.w * s, entry.h * s)` with `s = size / NATIVE` (fractional scale allowed — nearest-neighbour keeps it crisp); `snap(v, dpr) = Math.round(v*dpr)/dpr` so edges land on device pixels; `blitRegion` blits a native sub-rect. A `RenderUi` bag carries selection/overlays/`reducedMotion` so the painter has no globals. CSS belt-and-braces in `globals.css`: `canvas, .ie-pixelated { image-rendering: pixelated; image-rendering: crisp-edges; }`, plus `-webkit-font-smoothing: none`, `overscroll-behavior: none`, `min-height: 100dvh`.
- **Canvas sizing** (`components/game/GameCanvas.tsx`): `ResizeObserver` → `canvas.width = round(rect.width*dpr)` etc.; one `requestAnimationFrame` loop; canvas element gets `touch-none select-none` and `data-testid="board"`; heights use `env(safe-area-inset-bottom)`. The layout exports `viewport: { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor }` and pads with `env(safe-area-inset-top)`. Four of island-empire's eight codex rounds fixed safe-area bugs — build them in from the start.
- For a **fixed internal resolution** (what a GBC look implies) super-smash is the precedent: `INTERNAL_WIDTH/INTERNAL_HEIGHT` constants exported from `render/renderer.ts`; canvases created with `width={INTERNAL_WIDTH} height={INTERNAL_HEIGHT}` and CSS `absolute inset-0 h-full w-full` (browser scales, letterboxed); with `pixelated` that is nearest-neighbour upscaling.
- *"Nothing in the repository is an asset"* is a repeated, deliberate claim (README bold paragraph, SPEC §8 first line, DECISIONS). `public/` is empty in island-empire. Audio is synthesised too (§3.3). Keep it: no images, no sound files, no font files (font is `next/font/google`).

### 2.5 Session / runner, input, ports

- **Session runner** (`island-empire/src/game/session.ts`, 783 lines): `createSession({ map, config, engine, settings, progress, now?, schedule?, skipAnimations?, resume?, save?, viewport? })`. Holds `GameState` in a plain field (`session.state`), mirrors the UI-observable slice into a **vanilla zustand store** (`createStore` from `zustand/vanilla`; `SessionUiState.version` bumps on every state change), dispatches **every** action through `engine.apply`, never decides legality itself (*"Nothing here is a rule"*). Dependencies are injected (`EngineApi`, `SettingsPort`, `ProgressPort`, `now`, `schedule` returning a cancel fn) so `session.test.ts` (411 lines) drives it with fake clocks. React reads it through `SessionContext.tsx`: `useStore(session.store, selector)`. Lifecycle in `PlayPage.tsx`: async effect creates the session, `if (debugEnabled(search)) uninstall = installDebug(s)`, `s.start()`, cleanup calls `destroy()` + `uninstall()`; a `?fresh=1` one-shot flag skips the autosave and is stripped via `history.replaceState`.
- **Input** (`game/input.ts`): `GestureTracker` is a pure class (`down/move/up/cancel` → `Gesture[]` of `tap | pan | pinch`; `DRAG_THRESHOLD_PX = 6`, `KEY_PAN_PX = 48`, `WHEEL_ZOOM_RATE = 0.0015`) so classification is unit-tested without a DOM; `attachInput(canvas, {onGesture, onKey})` is the thin DOM binding (pointer events + `classifyKey`); *"keyboard shortcuts are additive and never required (mobile has none)"*. For Pac-Man the analogue is a pure "swipe → direction" classifier next to the pure `GestureTracker`.
- **Ports** (`src/ports/`): interfaces in domain vocabulary with defaults beside them. `settings.ts`: `Settings { oneClickMove; music; sound }`, `DEFAULT_SETTINGS`, `SettingsPort { read(); write(next); subscribe(listener): () => void }`. `localProgress.ts`: `Progress { levels; challengeMedals; deviceId }`, `ProgressPort { read(); recordLevelWin(…); recordChallengeWin(…); reset() }`. A **high-score** port for catfish-caper follows the same shape (e.g. `HighScorePort { read(); record(entry); reset() }`).
- **localStorage adapters** (`src/adapters/localStorage/{settings,progress}.ts`): `"use client"`; `const KEY = "island-empire:progress:v1"` (namespaced `<slug>:<thing>:v1` — Risk's `store.ts` states the rule *"`:v1` suffix is the convention: bump, never migrate"*); `safeRead()` = `typeof window` guard + `try { JSON.parse } catch { return fresh }` + merge over defaults (`{ ...DEFAULT_SETTINGS, ...parsed }`); `safeWrite()` swallows quota/private-mode failures (*"storage unavailable — progress simply does not persist"*); settings keep a module-level `Set` of listeners so every mounted component hears a write. Risk factors the guard into `readJson/writeJson/removeKey/createChannel` (`adapters/localStorage/store.ts`) — a cleaner base to copy.
- **Seeded RNG** (`engine/prng.ts`): mulberry32; `RandomResult { value; seed }`; every helper is pure and returns the next seed (`next(seed)`, `nextInt`, `nextIntRange`, `chance`, `pick`, `shuffle` (Fisher–Yates over a copy), `deriveSeed(seed, salt)` for independent per-seat/per-attempt streams, `normaliseSeed` → unsigned 32-bit). The seed lives in `GameState.rng`; callers thread it through explicitly. `prng.test.ts` pins the sequence. For Pac-Man: ghost "frightened" wandering and fruit spawn draw from it.

### 2.6 Content as ASCII

`island-empire/src/content/levels/ascii.ts` + `level01.ts…level12.ts` define maps as ASCII rows (`buildAsciiMap`, `parseGrid`); `engine/testing/asciiMap.ts` (212 lines) does the same for test fixtures (`asciiMap({ terrain: [...], owners: [...], objects: [...] })`); `levels.test.ts` validates every level (connectivity via a 4-neighbour flood fill, every trigger id referenced exists). A maze as `["#########", "#.......#", …]` with a `levels.test.ts` that flood-fills every pellet reachable is the idiomatic fit.

### 2.7 The debug handle for Playwright

- `island-empire/src/game/debug.ts`: `window.__islandDebug` implementing `interface IslandDebug { state(): GameState; applyForTest(action); skipAnimations(); config(); ui(); camera(); moveZone(at); buildZone(item) }`. Gate:
  ```ts
  export function debugEnabled(search: string): boolean {
    if (process.env.NODE_ENV !== "production") return true;
    if (process.env.NEXT_PUBLIC_ISLAND_DEBUG === "1") return true;
    return /[?&]debug=1(&|$)/.test(search);
  }
  ```
  `installDebug(session)` assigns `(window as unknown as {…}).__islandDebug = handle` and returns a cleanup that `delete`s it.
- **Risk's stricter, newer form** (`Risk/src/net/debugFlag.ts`, `game/debugBridge.ts`): *only* `process.env.NEXT_PUBLIC_RISK_DEBUG === "1"`, with the doc comment *"Next inlines a `NEXT_PUBLIC_*` variable at build time **only** when it appears as a literal member access, so it cannot be read through a helper that takes the name as a string"*; one small module owns the read; `declare global { interface Window { __riskDebug?: Partial<RiskDebug> } }` in one place; `registerDebug(partial)` merges (a no-op when the flag is off or there is no `window`) and `unregisterDebug(keys)` removes only what the caller added. The e2e config pins the flag (`webServer.env`). **Recommended for catfish-caper**: this form with `NEXT_PUBLIC_CATFISH_DEBUG`, handle `window.__catfishDebug`.
- super-smash's handle (`src/app/play/page.tsx` ~line 318) is installed unconditionally and uses **accessors, not per-frame snapshots** (*"publishing a fresh object 60 times a second would put real garbage on the hot loop to serve a test that reads it twice"*): `get frame()`, `pause()`, `resume()`, `step(n)`, `inputs()`, `fighters()`, `screenPositions()`. Copy the accessor idiom and the `pause/step/resume` trio (§3.1) for a real-time game.
- e2e side (`e2e/helpers.ts`): the handle is typed locally and read through `page.evaluate`, e.g. `readState(page)` throws `"__islandDebug is not installed"` when absent; routes/selectors/test-ids are **re-declared in `e2e/`**, never imported from `src/` (stated in all three helpers files: *"an e2e suite that imports the app's own constants cannot tell you the app still works, only that it is self-consistent"*); `data-testid` attributes on every interactive element (`SEL = { board: '[data-testid="board"]', hud: '[data-testid="hud-bar"]', … }`). Risk's `helpers.ts` adds the one deliberate exception rule (importing `@/engine` only where the thing proved *is* the engine, e.g. `replay.spec.ts`).

---

## 3. super-smash specifics (real-time fixed-step, determinism, audio, input)

### 3.1 Fixed-timestep loop — `super-smash/src/game/matchRunner.ts`

```ts
export const FRAME_MS = 1000 / 60;     // 60Hz, expressed once
export const MAX_CATCHUP_FRAMES = 5;   // the spiral-of-death cap

function loop(now: number): void {
  if (!running) return;
  raf = requestAnimationFrame(loop);
  const elapsed = now - lastTime;
  lastTime = now;
  // Clamping the *input* to the accumulator rather than the tick count means a
  // stall is forgiven rather than deferred: the game resumes where it is, not
  // where it would have been.
  accumulator += Math.min(elapsed, FRAME_MS * MAX_CATCHUP_FRAMES);
  let ran = 0;
  while (accumulator >= FRAME_MS && ran < MAX_CATCHUP_FRAMES) { tick(); accumulator -= FRAME_MS; ran++; }
  paint(accumulator / FRAME_MS);       // interpolate the render across the remainder
}
```

- Public runner API: `createMatchRunner(opts)` → `{ start(canvas), stop(), advance(n) /* hand-crank n ticks then paint(0) */, redraw(), dispose(), state, frame, vfx, camera, lastInputs, … }`. `start` sets `lastTime = performance.now()`, `accumulator = 0`, `raf = requestAnimationFrame(loop)`. `dispose()` is idempotent (`disposed` flag, cancels raf, nulls ctx, releases presenter).
- The `paint(alpha)` call hands the renderer both `current` and `previous` state plus `alpha` so positions are interpolated between ticks (a 144 Hz display gets smooth motion out of a 60 Hz sim). Header comment: *"Everything below this file is deterministic and knows nothing about time, canvases or keyboards; everything above it is presentation. This is the seam, and it has exactly three jobs: decide when a frame happens, decide what inputs that frame sees, and hand the result to the renderer."*
- **State never enters React** (`src/app/play/page.tsx` header): *"A canvas, a loop, and as little React as possible… the game state deliberately never enters React state."* React owns only once-per-match things (countdown, pause overlay, hand-off to results); `useRef` holds the canvas and the runner.
- Cosmetic state (vfx particles, HUD, camera) is stepped by the runner **once per simulation frame**, outside `GameState` (SPEC/D4), driven by the `StepEvents` that `step()` returns.
- The runner's test file (`matchRunner.test.ts`) opens: *"`matchRunner` is the only module between the pure simulation and the browser, and it is the module that shipped without a test file — which is exactly why both integration bugs found in play testing lived here… So these tests assert the drive, not the arithmetic."* It `vi.mock`s the renderer and `vfx`, spies `stepVfx`, and asserts each collaborator is called every frame (`"ages the vfx once per simulation frame"`, `"drives the audio engine every frame"`, `"runs a match with no audio at all"`).
- Hidden-tab/blur: keyboard source listens to `window` `blur`/`focus` and `document` `visibilitychange` (`input/keyboard.ts`) and shows a "click to focus" overlay; the MAX_CATCHUP clamp absorbs a backgrounded tab.

### 3.2 Determinism tests

- **Same seed + same inputs → same hash** (`engine/simulate.test.ts`, `describe("determinism")`): a `scriptedInput(port, frame)` bit-pattern generator; `simulate(frames, seed)` steps from `createInitialState(...)`; `expect(hashState(simulate(600))).toBe(hashState(simulate(600)))` plus `expect(a.frame).toBe(600)`; and a different seed → different hash.
- **Replay-from-snapshot** (`describe("rollback")`): clone at frame 10, re-step 10→20, `hashState(replay) === hashState(live)`.
- **`hashState`** (`engine/hash.ts`): 32-bit FNV-1a (`FNV_OFFSET = 0x811c9dc5`, prime `0x01000193`), built from `mixInt` (byte-wise `Math.imul` — *"a plain `*` produces a double and silently loses the low bits"*), `mixBool`, `mixString`. Rules in its header: **total** (every branchable field mixed in), **order-stable** (never iterate object keys or a `Set`; field order *is* the specification), **cheap**. `hash.test.ts` uses fast-check.
- **Golden matches** (`game/golden.test.ts`, "the strangler's safety net"): scripted CPU-vs-CPU matches of 3,600 frames with stored hashes under `src/game/__golden__/`; regenerating is explicit (`UPDATE_GOLDEN=1`, read at `golden.test.ts` line ~1606). Worth borrowing in miniature: a scripted full level (seed + input list) whose final score/hash is pinned.
- Fixed-point (`engine/fixed.ts`, Q12 ints, `fx(n)`/`toFloat`/`mul`/`div`) exists for cross-machine rollback. **Not needed** for a single-player integer tile-grid game; mention in DECISIONS why it was skipped.

### 3.3 Synthesised audio module — `super-smash/src/audio/`

Structure (5 files + tests; ~1,650 source lines):
- `synth.ts` — primitives. `interface SynthContext { ctx: BaseAudioContext; destination: AudioNode }`, `interface Voice { stop(when?): void; output: GainNode }`, `envelope(param, {when, attack, peak, decay, sustain, hold, release})` (ADSR with **exponential** falling ramps, floor `SILENCE = 0.0001`, explicit `setValueAtTime(0)` after), and the factories `tone({wave, freqStart, freqEnd, duration, attack, decay, gain, when})`, `noise(...)`, `drone(...)`. **Rule in the header: every node a factory creates is disconnected on `onended`**; tests assert it.
- `sfx.ts` — recipes: `lightHit(sc, when?)`, `heavyHit`, `koBlast`, `menuMove/Confirm/Back`, `countdownBeep`, `goStinger`, … each `(sc: SynthContext, when?: number) => void`, with comments explaining *why* the numbers (weight is duration and pitch, not volume; impacts need a transient; receding sounds close a lowpass).
- `index.ts` — `class AudioEngine`: options `{ contextFactory?: () => AudioContext, masterVolume = 0.8, sfxVolume = 1, muted = false }` (factory **injected and deferred so nothing is constructed during SSR**); graph `ctx → sfxBus(gain) → master(gain) → destination`; `resume()`; **`unlockOnGesture(target = globalThis): () => void`** wires one-shot listeners because *"browsers create an AudioContext in the `suspended` state"*; every entry point is a **no-op while suspended** (`ready()` returns null) rather than throwing; `muted/setMuted/toggleMuted`, `setMasterVolume/setSfxVolume` (clamp01, 20 ms `linearRampToValueAtTime` so a gain change doesn't click); `playUi("move"|"confirm"|"back")`, `playCountdown/playGo`; **`handleEvents(events)` consumes the step's event list, never state** (events, not state — a rollback replays 8 frames and state-polling would fire eight times); **dedupe per frame**: at most one of each sound kind per frame, loudest wins (*"two identical sounds on the same frame are the same waveform summed with itself"*); a level-triggered `setShieldHeld(port, held)` for the one sustained sound; `dispose()`. A `try { contextFactory() } catch { return }` makes **silence a supported mode**.
- `mockContext.ts` — a fake Web Audio graph for jsdom (no audio there): `MockAudioParam` records `ParamEvent`s (and throws on `exponentialRamp…(0)` like the real API), manual `advance(seconds)` moves `currentTime` and fires `onended` for sources past their stop time, so tests can assert *the right graph was built* and *it was torn down*. *"Not a `*.test.ts` file because three test files share it."*
- Tests: `index.test.ts` (498 lines), `sfx.test.ts`, `synth.test.ts`. The runner takes audio as the structural interface `MatchAudio { handleEvents(events); setShieldHeld(port, held) }`, so a match runs with no audio at all.
- island-empire's `Settings { music, sound }` toggles exist but no AudioContext is created in island-empire/Risk (grep finds none), so super-smash is the only audio precedent; wire catfish-caper's `Settings.sound/music` to `AudioEngine.setMuted`.

### 3.4 Keyboard / gamepad — `super-smash/src/input/`

- `schemes.ts`: `type GameAction = "left"|"right"|"up"|"down"|"attack"|"special"|"shield"|"jump"|"grab"|"tilt"`; `GAME_ACTIONS` stable order; `ACTION_BUTTON: Record<GameAction, Btn>` (bitfield); `Scheme { id, name, blurb, bindings: Record<GameAction,string> }`; presets `CONFIG_ARROWS`, `CONFIG_WASD`, `CONFIG_LOCAL_P2` (a third, on a disjoint cluster); `detectConflicts` / `assertSchemesCompatible`. **Bindings are `KeyboardEvent.code`, never `.key`** ("names the *physical* key by its position on a US-QWERTY reference board… survives AZERTY/QWERTZ/Dvorak"). Rebinding UI + prefs in `lib/controlPrefs.ts` (localStorage-backed).
- `keyboard.ts` (449 lines): listens on **`window`** (a keydown bubbles whatever has focus; binding to the canvas would lose keys after a HUD click). **Latching**: keeps the held set *and* edges seen since last tick; `drain()` returns `held ∪ pressedSinceLastDrain` for one frame so a sub-16 ms tap isn't lost; `drain()` is destructive and must be called exactly once per tick. Warnings for modifier bindings (`STICKY_KEYS_WARNING`). Click-to-focus overlay host. For Pac-Man this maps to the "queued turn": the latched last-pressed direction is applied at the next junction.
- `gamepad.ts` (678 lines): the Gamepad API is a **pull** model — poll `navigator.getGamepads()` **once per tick** and diff; `radialDeadzone(x, y, 0.18)` applied radially (not per axis) and rescaled; `WALK_THRESHOLD = 0.28`, `DASH_THRESHOLD = 0.72`; W3C "standard" mapping (button indices per action); uses `Math.sqrt` not `Math.hypot` for IEEE determinism; `mergeKeyboardAndPad`; `padJoin.ts` is pure press-to-join seating (a pad claims a seat by pressing A or Start); `padRemap.test.ts`. Property tests with fast-check (§4.2) cover the deadzone.
- Test idioms: `keyboard.test.ts` (305 lines), `gamepad.test.ts` (547) with a fake `navigator.getGamepads`, `schemes.test.ts` conflict analysis. `e2e/controls.spec.ts`, `rebinding.spec.ts`, `padOptions.spec.ts` drive the real listeners (`page.keyboard.down/up`).

---

## 4. Tests

### 4.1 Unit tests — locations, naming, counts

- **Colocated** `X.test.ts(x)` beside `X.ts(x)`; vitest include `src/**/*.test.{ts,tsx}` (Risk adds `scripts/**/*.test.ts`; super-smash `worker/**`). Files by rule area, named for the rule: island-empire `engine/{economy,combat,merge,movement,chest,cityPass,draft…,elimination,turn,undo,serialize,state,validate,prng,immutability,properties,perf,layering}.test.ts`, `render/{camera,sprites/atlas}.test.ts`, `game/{input,hud,session}.test.ts`, `content/levels/levels.test.ts`, `content/{campaign,overworld}.test.ts`, route/page component tests `app/page.test.tsx` (RTL + `userEvent`, `installMemoryLocalStorage()` at top), `components/**/X.test.tsx`.
- Test names are **full sentences**, often with a SPEC reference: `"stays a tap under the 6 px threshold and becomes a pan past it"`, `describe("properties (SPEC §11)")`, `describe("apply never mutates its input (SPEC §4 rule 4)")`, `"200 captures with province re-flood on a 40×40 8-seat map < 200 ms"`.
- Idioms worth copying: **immutability by deep-freeze** (`immutability.test.ts` deep-freezes the state and runs a whole turn, comparing `serializeState` before/after); **perf budgets** in vitest via `node:perf_hooks` (`perf.test.ts`; test files are exempt from the no-`performance.now` rule); **tests of pure classifiers** (`GestureTracker` needs no DOM); **injected clocks** (`now`, `schedule`); `describe("the guard itself")` for any test that polices code.
- Count reporting: island-empire "434 unit and property tests · 25 e2e tests across desktop and mobile Chrome"; Risk "1,882 unit and property tests · 10 end-to-end tests"; super-smash "2,597 unit and property tests · 20 e2e". Format: **bold** the unit figure, thousands separators, e2e count plain, always followed by the build-process sentence ("Built from N parallel research lanes, then M parallel build slices, then K rounds of codex review (X findings, every one fixed)").

### 4.2 Property tests (fast-check ^4.3.0)

Pattern (`island-empire/src/engine/properties.test.ts`):
```ts
import fc from "fast-check";
fc.assert(
  fc.property(fc.integer({ min: 0, max: 1_000_000 }), fc.array(fc.nat({ max: 1000 }), { minLength: 20, maxLength: 60 }), (seed, picks) => {
    let s = createInitialState(arena, seed);
    checkProvinceInvariants(s);                       // exported invariant checker, expects inside
    for (const pick of picks) {
      const legal = legalActions(s);                  // enumerate legal actions from the engine's own queries
      const action = legal.length === 0 || pick % 7 === 0 ? { type: "END_TURN" } : legal[pick % legal.length]!;
      const r = apply(s, action);
      expect(r.error).toBeUndefined();
      s = r.state;
      checkProvinceInvariants(s);
    }
  }),
  { numRuns: 40 },
);
```
i.e. *generate a seed + a list of "picks", walk a random legal play-through, assert invariants after every step* (invariants checked via `expect` inside the property). Second property: *every action the zone queries report legal is accepted, and every accepted action was reported* (legalActions↔validate agreement; Risk adds it after a review round). `numRuns` ranges 40 (heavy sequences) to 2,000 (cheap arithmetic) in Risk. super-smash style for numeric modules: `const unit = fc.double({ min: -1, max: 1, noNaN: true })` then properties like "never reports more than full deflection", "agrees with its own reported magnitude", "treats every direction alike" (`fc.double({min:0,max:6.28})`), and `hash.test.ts`, `knockback.test.ts`, `shield.test.ts`, `kinetic.test.ts` and `hitbox.test.ts` also use fast-check. For catfish-caper: invariants such as "no entity ever occupies a wall tile", "pellets never increase", "score is monotonic", "a tick never throws", "same seed + same inputs ⇒ identical state" (`serializeState` equality twice).

### 4.3 e2e structure

- `e2e/helpers.ts`: re-declared `ROUTES`, `SEL` (data-testid selectors), debug-handle accessors (`readState`, `readUi`, `skipAnimations`, `applyForTest`, `debugInstalled`), flow helpers (`startLevel(page, id, difficulty)` going through the real UI, `waitForHumanTurn`, `dismissTutorial`, `tapTile`). Deep links carry `?fresh=1&debug=1`; a deep link works only where the state is not in a client store (super-smash: *"Deliberately not a deep link — the match configuration lives in a client-side store, so `/play` loaded cold has nothing to run"*, so `startFromTitle` walks the menu).
- Specs by journey: island-empire `campaign.spec.ts` (level 1 to victory on both projects; UNDO), `touch.spec.ts` (`test.skip(({ isMobile }) => !isMobile, "touch gestures are only meaningful on the mobile project")`, synthesized `PointerEvent` pinch), `random.spec.ts`, `editor.spec.ts`, `screenshots.spec.ts`. Risk: `solo.spec.ts`, `pass-and-play.spec.ts`, `online.spec.ts`, `replay.spec.ts`, `screenshots.spec.ts`.
- **Assert simulation truth, not pixels** (header of `super-smash/e2e/gameplay.spec.ts` per the earlier doc: a shipped bug where listeners never attached was only caught by asserting the fighter's *position* moved). Use `expect.poll(async () => …)` rather than sleeping; wait for a hydration flag (`titleReady`: button carries `data-ready="true"` exactly while its key listener exists — a key pressed before hydration is lost; `TitleScreen.test.tsx` pins it).
- **Deterministic real-time e2e** (super-smash `e2e/helpers.ts`): `pauseMatch(page)` → `__smashDebug.pause()`; `stepFrames(page, n)` → `__smashDebug.step(n)`; `stepToFrame(page, target)`; `holdForFrames(page, code, frames)` = `keyboard.down` → `stepFrames` → `keyboard.up`; `startMatch(page, { stepped: true })`; constant `READY_FRAME = 72`. Rationale: *"A loaded machine stretches `waitForTimeout(150)` into fewer simulated frames than 150 ms holds, and a key let go late lands on a different frame each run."* This is the way to write reliable "eat 10 pellets then get caught" playthroughs.
- Click budgets: Risk's helpers `CLICK = { timeout: 20_000 }` and config `actionTimeout: 10_000`, born from a half-hour hang on a covered button.

### 4.4 Screenshot capture spec (`e2e/screenshots.spec.ts`)

```ts
const CAPTURE = process.env.CAPTURE === "1";
test.describe.configure({ mode: "serial" });
test.skip(!CAPTURE, "Screenshot capture only runs with CAPTURE=1");
const shot = (name: string, project: string) =>
  `docs/screenshots/${name}${project === "mobile-chrome" ? "-mobile" : ""}.png`;   // island-empire/Risk form
// run: CAPTURE=1 npx playwright test screenshots --project=desktop-chrome   (Risk: pnpm run test:e2e:capture)
test("title", async ({ page }, info) => {
  await page.goto(ROUTES.title);
  await page.waitForLoadState("networkidle");
  await page.screenshot({ path: shot("title", info.project.name) });
});
```
Conventions: header comment says it is documentation tooling written in Playwright *"so the images in the README are provably of the thing that actually runs, and regenerating them after a visual change is one command"*; **never part of the default suite**; wait for a stable frame before snapping (`waitForTimeout(600)` for pulsing prompts — *"capturing mid-fade photographs a half-transparent word"* — and super-smash's `waitForBothOnStage()` poll on debug-handle truth with a deadline instead of "six seconds in is a coin flip"); pick a level/state that shows many features together (island-empire "Level 07… shows walls, a stone tower, forests and mountains together"); lowercase-kebab names (`title`, `overworld`, `match`, `strength-chart`, `editor`, `challenges`, `random-setup`, `level-intro`); Risk records an honest *Known gap* when a capture flakes (the victory overlay). Screenshots are 1280×800 (island-empire/Risk) or 1280×720 (super-smash); the README shows them at `width="240"`. For catfish-caper a stepped match (`pause/step`) makes the in-game capture deterministic.

### 4.5 Verify/run commands (house wording)

`pnpm install` · `pnpm run dev` (Risk pins 3300; use 3500) · `pnpm run verify` (typecheck + lint + unit) · `pnpm run test:e2e` (production build + Playwright on the pinned port; Risk notes "~5 min") · `pnpm run test:e2e:capture`.

---

## 5. Docs

### 5.1 `README.md` structure (island-empire = 176 lines, Risk = ~290, super-smash = ~480)

In order:
1. `# Name` then **tagline blockquote**: `> **short bold lowercase hook**` — e.g. *"every tile pays one gold a day; every knight eats it"*, *"the engine never rolls a die — the dice are already in the action log"*, *"eight fighters, one keyboard, sixty frames a second"*.
2. Lead paragraph: `A browser rebuild of [Original](url) (developer, year), …` what the rules/numbers were derived from, then *"Anyone who opens the site can play: …"* feature list. (Catfish-caper is **not** a replica of one product — say "a browser game in the lineage of Pac-Man" and be honest, see §7.)
3. **Screenshot tables** — pipe tables, header row = feature names, one row of three `<img src="docs/screenshots/x.png" width="240" alt="…">` cells with *long descriptive alt text*; island-empire/Risk use **two** such tables (6 shots). (The root README uses one 3-col table per project.)
4. **Bold-lead paragraphs**, 3–4 of them, each opening with a bold claim sentence: *"**The game is a square grid, not a hex grid.** …"*, *"**Every number was measured, then the gaps were chosen on purpose.** …"*, *"**The engine is a pure function and a test proves it.** …"* — with inline `code` for exact numbers/identifiers and decision refs "(D39)".
5. The **stats line** paragraph: `Next.js 16 · canvas renderer with code-drawn pixel art · a pure engine with an enforced layering rule · **434 unit and property tests** · 25 e2e tests across desktop and mobile Chrome · … Built from six parallel research lanes, then five parallel build slices, then eight rounds of codex review (41 findings…)`.
6. `## Index` — table `| Path | What it is |`: `SPEC.md`, `DECISIONS.md` ("D1–D41, each with its reasoning and the evidence file it rests on"), `research/NN-research-brief.md` ("read this before touching a rule"), `research/`, then `src/engine/`, `src/render/`, `src/game/`, `src/components/`, `src/content/levels/`, `e2e/`.
7. `## Quick start` — a bash block (`pnpm install` / `pnpm run dev        # http://localhost:3500` / `pnpm run verify     # typecheck + lint + N unit tests` / `pnpm run test:e2e   # production build + Playwright on port 3500`) then a 2–3 sentence "runs with an empty environment; progress/settings live in the browser's localStorage" paragraph.
8. `## The game` — short **bold-lead** paragraphs (`**Rules in one breath.**`, `**Campaign.**`, …).
9. `## Controls` — table `| Action | Mouse / touch | Keyboard |` (super-smash: `| Action | Config 1 | Config 2 |`).
10. `## Architecture` — an ASCII layer diagram (`src/engine   pure: …` / `   ↑ apply(state, action) → { state, events }` / `src/game …`), then the "two published contracts" paragraph, and that game state never enters React.
11. `## Deploying` — *"The project is its own Vercel project (`risk-david`), live at **https://risk-david.vercel.app** and deployed by hand from this directory:"* + `npx vercel deploy --prod --yes`.
12. `## What is verified, and what is not` — bullets **Verified.** / **Not verified.** (Risk adds **Smoke-tested, not asserted.** and **Found by the suite and fixed.**); `UNVERIFIED:` is the in-code marker for numbers no source settles (super-smash D56).
13. `## Known gaps` (Risk/super-smash; optional) and `## What this is` — non-commercial portfolio replica built from research alone; trademark sentence (**RISK is a trademark of Hasbro…**); *"The `research/` folder is the argument for every choice; where the evidence ran out, `DECISIONS.md` says so."*

### 5.2 `SPEC.md` — section list

Header: `# <Name> — Specification`, a paragraph (what, stack, deployment: *"Deployed on Vercel; PGlite locally, Neon in production; no accounts"* → for catfish: "Deployed on Vercel; client-only; localStorage"), *"This document is the contract every build slice works against. Every number is carried from `research/NN-research-brief.md` … unless marked **[SPEC]**… Reasoning and evidence for every non-obvious choice live in `DECISIONS.md`."*, `---` rule between sections. island-empire and Risk share the same 13 numbered `##` sections:

`1. Vocabulary` (term/meaning table) · `2. Scope` (`### In`, `### Out (deliberately)`) · `3. Rules` (numbered `###` subsections with every number) · `4. Architecture` (tree, `4.1 Published contracts` table, `### The engine contract`, `EngineEvent` union, API) · `5. Data flow` · `6. HTTP surface` (catfish: state "none — every route static") · `7. Screens` · `8. Visual design` (palette table, type, "How each element is drawn" table, "Animation list") · `9. Controls` · `10. Efficiency plan` · `11. Testing` (Unit / Property / AI / Integration / Perf / E2E per-spec bullets / the `window.__xDebug` interface) · `12. Work-stream decomposition` (slice table: *Slice | Owns | Depends on | Acceptance criteria*; "Not owned by any slice (the parent integrates them last): README.md, docs/screenshots/, e2e/screenshots.spec.ts, the root README section and the Wikipedia article"; integration order) · `13. Out of scope`.

super-smash's 12-section variant: `1 Vocabulary · 2 Scope · 3 Architecture · 4 Physics and combat · 5 Determinism and netcode · 6 Controls · 7 Roster · 8 Stages · 9 Screens · 10 Visual design · 11 Testing · 12 Out of scope`. For a real-time maze game blend them: swap "Rules" for "Maze, movement and ghost AI", add "Determinism and the fixed step". Evidence tags used in the spec/brief: **[confirmed]**, **[inferred]**, **[decision]**, **[SPEC]**.

### 5.3 `DECISIONS.md` entry format

```md
# <Name> — Decision Log

Every choice this spec makes, with the reasoning and the evidence file it
rests on. Numbered sequentially; entries are never renumbered or reused.

---

## D1 — <full sentence naming the choice and its consequence>

**Decision.** …

**Why.** … (cites `research/NN-….md §x`)

**Consequence.** …

---
```
- `##` headings (Risk, island-empire, dollar-pixels, super-smash; Linear alone uses `###`). Titles are sentences: *"The board is a square grid with 4-neighbour adjacency, not hex"*, *"The engine layering rule is enforced by a test"*. island-empire has 42 decisions, Risk 115, super-smash ~60. Entries are appended through review rounds, so late entries record things that shipped wrong first (super-smash's header says so). Cross-references use `(D39)` inline and, in super-smash, GitHub-style anchors `[D3](DECISIONS.md#d3--the-simulation-is-fixed-point-integers-and-trigonometry-comes-from-a-table)`.
- **Risk D1 is the legal-posture precedent** ("The app is titled 'Risk', and this file records that RISK is a Hasbro trademark used here for a non-commercial portfolio replica with no copied assets"). Catfish-caper should open the same way about Pac-Man/Pokémon: original characters and art only, the genre mechanic is not protectable, no copied sprites/sounds/fonts.

### 5.4 `research/` naming

Numbered lanes, one per parallel research agent, then the brief last:
- island-empire: `00-repo-conventions.md`, `01-core-rules.md`, `02-modes-maps-editor.md`, `03-ux-flow.md`, `04-genealogy-slay-antiyoy-engine.md`, `05-visual-design.md`, **`06-research-brief.md`**, + `research/screenshots/{store,video}/`.
- Risk: `00-repo-conventions.md` … `06-online-play-free-tier.md`, **`07-research-brief.md`**, an `04a-visual-evidence-index.md` sub-lane, `map-data/`, `screenshots/`.
- super-smash: unnumbered topic names (older convention). Linear: `01-…06-…`.
- Lane docs open with an H1 `# <Name> — <Topic> Research`, and when later evidence contradicts a lane the file gets a top blockquote `> **Correction (coordinator, 2026-09-21):** … Read every "hex" below as "tile"; … `06-research-brief.md` overrides this file wherever they differ.` — **corrections are added, wrong text is not deleted**.
- The brief: `# Research Brief — <Name>`; intro naming lanes consolidated + *"Where lanes disagree with the screenshots, the screenshots win."*; tag legend **[confirmed] / [inferred] / [decision]**; `Written <date>.`; an "Evidence files" paragraph; numbered `## N. Title` sections ending `## N. Sources`, including `## Open questions and the defaults taken`.
- The brief is also referenced from SPEC's intro and README's Index.

### 5.5 `docs/`

`docs/screenshots/*.png` only (README + root README embed them). super-smash additionally has `docs/character-art.md` and `docs/superpowers/{plans,specs}/` (its Plan 1–7 workflow files, Oct–Nov 2026). Neither island-empire nor Risk has more than screenshots.

---

## 6. Root README entry and the Wikipedia registration (description only)

### 6.1 Root `README.md` entry

The file opens `# Replicates` + *"Exploring Agentic Software Development through building established software products from scratch in just a few prompts."* + *"Each folder is a self-contained project with its own README, spec, decision log and research notes."* then one `---`-separated section per project, **newest first** (order today: Risk, Island Empire, FL Studio, Linear, super-smash, fake-phone, bet, dollar-pixels, youtube). There is no table of contents to update. A new section goes **first, right after the intro `---`**. Shape (copy of Risk's/island-empire's):

```md
## [Catfish Caper](catfish-caper) — one-line pitch

> **short bold hook**

One short paragraph: what it is, one-line comparison to the original. (super-smash alternative: a `**Live: [x](url)** · …` line under the tagline.)

| Label | Label | Label |
|---|---|---|
| <img src="catfish-caper/docs/screenshots/a.png" width="240" alt="long alt"> | … | … |

3–4 paragraphs, each with a **bold lead sentence**, key numbers in `code`.

Next.js 16 · canvas renderer with code-drawn pixel art · … · **N unit and property tests** · M e2e tests across desktop and mobile Chrome … Built from X parallel research lanes, then Y parallel build slices[, then Z review rounds].

**Live: [catfish-caper-david.vercel.app](https://catfish-caper-david.vercel.app)** ·
**[Read the README →](catfish-caper/README.md)** ·
[Spec](catfish-caper/SPEC.md) · [Decisions](catfish-caper/DECISIONS.md) · [Research](catfish-caper/research)

---
```
(Risk puts `**Live: …**` first in the final links line; island-empire has no live link line; super-smash puts it under the tagline.)

### 6.2 Wikipedia registration (`Wikipedia/` is itself a Next app; never edit it from the game's folder)

Files a replica/game entry touches — taken from `git show --stat` of `00ceae6` ("Wikipedia: Risk (replica) article, project entry and lead image", 6 files) and `1bde16e` (island-empire's, which also carried README/screenshots):
1. `Wikipedia/src/content/projects.ts` — append a `ProjectInfo` to `projects` (**write this first**: `projectSlug(name)` in `meta.ts` *throws* if no project of that name exists). Fields: `name`, `slug` (convention `Name_(replica)` / `Leaders_(game)` / `Fake_Phone`; an original game follows `Leaders_(game)`, so `Catfish_Caper_(game)`), `tagline`, `replicaOf: { name, url }` (for Leaders this points at the game it is modelled on), `folder: "catfish-caper"`, `stack: string[]`, `testStats` (`"1,880 unit and property tests, 18 e2e runs"`), `builtWith` (`"Eight research lanes, seven build slices, six review rounds"`), `liveUrl` (string or `null`), `screenshots: ["catfish-caper/docs/screenshots/….png", …]`.
2. `Wikipedia/src/content/articles/meta.ts` — export `catfishCaperMeta: ArticleMeta = { slug: projectSlug("Catfish Caper"), title, shortDescription, categories: [...], lastEdited: "18 December 2026" }` **and add it to the `articleMetas` array** (registry order).
3. `Wikipedia/src/content/articles/catfish-caper.tsx` — the article body: `const project = projects.find((p) => p.slug === "…")!`; `export const sections: Array<{ id: string; heading: string }>` (`Overview, Rules, Architecture, Development, See_also, References`); `export const catfishCaper: ArticleModule = { meta, body: (<> <Hatnote/> <Infobox title image rows=[Type, Replica of, Developer, Written in, Tests, Built with, Repository, Website]/> <P><B>…</B> lead…</P> <Section heading="…">… <Ref n={1}/> … <Section heading="References"><References refs=[…]/> <Categories categories=[…]/> </>) }`, using primitives from `@/components/wiki`; the Infobox image is `<Image src="/images/<Slug>.png" width={300} height={169} className="h-auto w-full"/>`. Island-empire's is 163 lines, Risk's 253.
4. `Wikipedia/src/content/articles/index.ts` — `import { catfishCaper } from "./catfish-caper";` and `[catfishCaper.meta.slug]: catfishCaper,` in `articles` (2 lines).
5. `Wikipedia/public/images/<slug>.png` — **required by test**: `src/content/__tests__/screenshots.test.ts` asserts `existsSync(public/images/${project.slug}.png)` for every project with screenshots. Existing files are named `Risk_(replica).png` (1600×900, 459 KB), `Island_Empire_(replica).png` (37 KB). So `Catfish_Caper_(game).png`.
6. `Wikipedia/src/content/__tests__/projects.test.ts` — (a) **bump the hard-coded counts**: `expect(projects.filter((p) => p.kind !== "demo")).toHaveLength(12)` → `13` (test title *"registers twelve portfolio apps and eighteen interactive demos"* must be reworded too); (b) if `liveUrl` is non-null, add the slug to `EXPECTED_LIVE` — the stub-guard asserts `liveUrl` is non-null **iff** listed.
The earlier Wikipedia commits touched exactly: `projects.test.ts`, `articles/index.ts`, `articles/meta.ts`, `articles/<name>.tsx`, `projects.ts` (+ the PNG). `sections.test.tsx` lists most articles but **not** island-empire, Risk or Leaders, so it is optional. `Wikipedia/README.md` "Adding a live project link" says to change `projects.ts` + `EXPECTED_LIVE` together and commit all three files at once. Gate: `cd Wikipedia && pnpm run verify` = typecheck + lint + vitest + `test:bundle` (production build, so slow).
Wikipedia is on port 3211; its `lastEdited` strings are `"6 October 2026"`-style; categories seen: `["Software replicas", "Turn-based strategy video games", "Board game adaptations"]`, Leaders `["Browser games", "Turn-based strategy video games", "2026 video games"]`.
Commit style for it: either bundled (`island-empire: README, screenshots, root README section and Wikipedia article`) or separate (`Wikipedia: Risk (replica) article, project entry and lead image`); super-smash used lowercase `wikipedia: …`.

---

## 7. Everything else to copy

### 7.1 Commit messages (from `git log`, 797 commits, all direct to `main`, single branch; author name `David`; `origin/main` tracked)

- Subject = `<folder>: <lowercase sentence describing behaviour>`; 506 of the history's subjects start `super-smash:`, 67 `Risk` (capital R, matches the folder), 18 `island-empire:`, 8 `Wikipedia:`. Subjects are long (mean ~99 characters, max 187) and read as claims about behaviour, not file lists: *"super-smash: a relayed player who never answers is a failed link, not a different version"*, *"super-smash: the online lobby says when it is connecting through the relay"*, *"island-empire: knights pass through their own farms too (D42)"*. → `catfish-caper: …` (the folder is lowercase-kebab).
- Phase commits in island-empire (the template for a new project): `research lanes, brief and Next.js scaffold` → `reviewed spec, decision log and published cross-slice contracts` → `five build slices landed — engine, renderer and runner, 12 levels and menus, persistence/editor/challenges, setup screens` → `integration fixes from the first e2e pass` → `README, screenshots, root README section and Wikipedia article` → `codex round N — <comma-separated findings>` ×8 → `state the codex review outcome accurately` → `README decision range`. Risk uses `Risk(S6): …`, `Risk(fix-r4): …`, `Risk(review-3): … (D115)` scopes, and a dedicated `Risk: final test counts in both READMEs; root README section; the one known capture flake`.
- Body: blank line, prose wrapped ~72 columns, or a dash-bullet list of what changed and why (see island-empire `d67923b`: "e2e build inlines NEXT_PUBLIC_ISLAND_DEBUG so navigated play routes expose the debug handle; webServer starts next directly (pnpm swallowed --port) …"); numbers stated (`434 unit tests green; typecheck and lint clean.`); decision ids named (`(D39)`).
- Trailer: `Co-Authored-By: Claude <model> <noreply@anthropic.com>` appears in all recent commits (159 × Opus 5.5 and 41 × Sonnet 5.5 in the last 200). **For this session the harness-supplied trailer is `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.**
- Docs commits that follow a deploy say so: `super-smash: Plan 7 Phase B is deployed, and D60 records the live run`; `Risk: live URL and current test count in both READMEs`.
- Commit only on request; **stage explicit paths** (tracked `.DS_Store` at root is modified — do not sweep it in).

### 7.2 Honesty conventions the docs enforce

- Wrong earlier notes are **kept with a correction header**, not deleted (island-empire README bold paragraph 1; `01-core-rules.md` top blockquote).
- Extrapolated numbers are **labelled** (`[inferred]`, `[decision]`, `UNVERIFIED:` in code, D3/D4 in island-empire). The README's "What is verified, and what is not" must list real gaps (island-empire: "Level 12's eight-player finale… no scripted player finishes it within 25 rounds"; Risk: a flaky capture).
- Review loops are reported accurately: island-empire's README says eight codex rounds and that a ninth *"was blocked by the Codex workspace running out of credits, so the loop did not end on an explicit clean verdict"* (commit `ffd5dfc` exists solely to fix that sentence). Don't claim a clean final review that did not happen.
- Tests describe what they are *not* doing too (`levels.test.ts` header, `matchRunner.test.ts` header: "assert the drive, not the arithmetic").

### 7.3 Small house details

- `data-testid` on everything the e2e touches; `aria-label` on the canvas (`"Board"`); `role` / `aria-checked` on switches; RTL tests query by role/name.
- `"use client"` first line of every adapter and interactive component; adapters never touch `window` outside a guard.
- Reduced motion: `prefersReducedMotion()` in the session; `RenderUi.reducedMotion`; the loop skips idle bobbing. Settings has a sound/music toggle.
- Colours/typography tokens as CSS variables with a project prefix (`--ie-*`); suggest `--cc-*`. Reusable classes in `@layer components` (`.ie-btn`, `.ie-panel`, `.ie-outline`).
- Text style: white fill + warm-black outline via a four-direction `text-shadow` stack (`--ie-text-outline`); in-canvas text uses the same face via `ctx.font` with stroke.
- DECISIONS D-numbers are cited in code comments and README; SPEC section numbers (`SPEC §4`, `§11`) are cited in code comments too — keep both numbering stable.
- Dev-server badge hidden (`devIndicators: false`) because it overlays the HUD corner; mention what it overlays in the comment.
- `public/` is empty in island-empire; favicon/OG assets are not part of the house (nothing is an asset).

### 7.4 Concrete first-day checklist for the developer

1. Copy §1 configs; `pnpm install`; add `.gitignore`, `pnpm-workspace.yaml`, `vitest.setup.ts` (§1.6), `playwright.config.ts` (port 3500).
2. Publish `src/engine/types.ts` + `src/engine/index.ts` (stubs that throw), `src/engine/layering.test.ts` (extended `BANNED_LAYERS`), `src/engine/prng.ts`, `src/ports/*.ts`, `src/adapters/localStorage/*`, `src/game/debug.ts` (Risk-style flag) — as one commit titled like island-empire's `915bacf`.
3. Write `SPEC.md` / `DECISIONS.md` (D1 = IP/trademark posture) / `research/NN-research-brief.md` first; slices after.
4. Keep a `catfish-caper/.vercel` link local only; deploy with `cd catfish-caper && npx vercel deploy --prod --yes`.
5. At the end: screenshots via `pnpm run test:e2e:capture`, README + root README + Wikipedia (six files + PNG) + counts reconciled (§0.11), then the live URL.
