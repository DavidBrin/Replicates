import { defineConfig } from "vitest/config";
import { viteSingleFile } from "vite-plugin-singlefile";

export default defineConfig({
  base: "./",
  // One self-contained HTML file: fonts, styles and code inlined.
  plugins: [viteSingleFile()],
  build: { target: "es2022", assetsInlineLimit: 10_000_000 },
  test: { environment: "jsdom", include: ["src/**/*.test.ts"], testTimeout: 60_000 },
});
