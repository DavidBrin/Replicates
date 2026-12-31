// Screenshot a page: node scripts/shot.mjs <url> <out.png> [width] [height] [waitMs] [dpr]
import { chromium } from "@playwright/test";
const [, , url, out, w = "1280", h = "800", wait = "1500", dpr = "1"] = process.argv;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: +dpr });
page.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") console.log(m.type(), m.text()); });
page.on("pageerror", (e) => console.log("pageerror", e.message));
await page.goto(url); await page.waitForTimeout(+wait);
await page.screenshot({ path: out }); await browser.close();
