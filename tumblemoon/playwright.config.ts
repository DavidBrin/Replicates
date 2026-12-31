import { defineConfig, devices } from "@playwright/test";

const PORT = Number(process.env.PORT ?? 3601);

export default defineConfig({
  testDir: "./e2e", workers: 5, fullyParallel: true, forbidOnly: !!process.env.CI, reporter: [["list"]], timeout: 45_000,
  use: { baseURL: `http://localhost:${PORT}`, trace: "retain-on-failure" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } } },
    // Held upright the stage lies on its side; turned, it stands straight.
    { name: "phone", use: { ...devices["Pixel 7"] } },
    { name: "phone-turned", use: { ...devices["Pixel 7 landscape"] } },
  ],
  // A build of its own, so the debug handle can never end up in dist/.
  webServer: {
    command: `pnpm exec vite build --outDir dist-e2e --emptyOutDir && pnpm exec vite preview --outDir dist-e2e --port ${PORT} --strictPort`,
    port: PORT, reuseExistingServer: false, timeout: 120_000, env: { VITE_TUMBLEMOON_DEBUG: "1" },
  },
});
