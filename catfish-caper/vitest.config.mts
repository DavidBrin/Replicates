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
    // The winnability tests run whole levels with a bot driving the engine at
    // 60 steps a simulated second; a cold run can take longer than 5 s.
    testTimeout: 60_000,
    hookTimeout: 30_000,
  },
});
