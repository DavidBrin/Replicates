import { defineConfig, devices } from "@playwright/test";

/**
 * The port is configurable, and that is not a nicety: this package is one of
 * several sibling Next apps in the same repository, and a stray server from
 * one of the others holds a port often enough that it has already happened.
 * 3501, not the dev server's 3500: `reuseExistingServer` would otherwise pick
 * up a running `pnpm run dev`, which has no debug handle inlined.
 */
const PORT = Number(process.env.PORT ?? 3501);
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
  },
  projects: [
    { name: "desktop-chrome", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile-chrome", use: { ...devices["Pixel 7"] } },
  ],
  webServer: {
    /**
     * A production build, not `next dev`: a dev server compiles each route the
     * first time something asks for it, and that cost lands inside whichever
     * assertion is first through a page. `next build` pays it once, up front,
     * and the suite then tests the artifact that actually deploys.
     */
    command: `pnpm run build && pnpm exec next start --port ${PORT}`,
    url: BASE_URL,
    reuseExistingServer: !process.env.CI,
    timeout: 600_000,
    env: {
      // Inlined at build time: installs `window.__catfishDebug` so specs can
      // read engine state and step the simulation deterministically.
      NEXT_PUBLIC_CATFISH_DEBUG: "1",
    },
  },
});
