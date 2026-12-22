import { existsSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import manifest from "./manifest";

describe("the web app manifest", () => {
  it("lists install-sized 192 and 512 icons, each backed by a static icon route", () => {
    const icons = manifest().icons ?? [];
    for (const px of [192, 512]) {
      const icon = icons.find((i) => i.sizes === `${px}x${px}`);
      expect(icon, `${px}px icon`).toBeDefined();
      expect(icon?.type).toBe("image/png");
      expect(icon?.src).toBe(`/icon-${px}/icon`);
      expect(existsSync(join(process.cwd(), "src", "app", `icon-${px}`, "icon.tsx"))).toBe(true);
    }
  });
});
