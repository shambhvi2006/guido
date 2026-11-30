// Bigger window + close Sheets' Gemini panel / promo popups (test Chrome on 9339).
import { chromium } from "playwright-core";
const b = await chromium.connectOverCDP("http://127.0.0.1:9339");
const p = b.contexts()[0].pages().filter((x) => x.url().includes(process.argv[2] || "spreadsheets")).pop();
const s = await b.contexts()[0].newCDPSession(p);
const { windowId } = await s.send("Browser.getWindowForTarget");
await s.send("Browser.setWindowBounds", { windowId, bounds: { left: 40, top: 40, width: 1400, height: 880, windowState: "normal" } });
await p.bringToFront(); await p.waitForTimeout(800);
for (const sel of ['[aria-label="Close"]', '[aria-label="Close side panel"]', '[aria-label="Dismiss"]', 'button:has-text("Got it")', 'button:has-text("No thanks")']) {
  for (const el of await p.locator(sel).all()) { if (await el.isVisible().catch(() => false)) await el.click({ timeout: 1500 }).catch(() => {}); }
}
await p.keyboard.press("Escape");
await p.waitForTimeout(800);
console.log("prepped", p.url().slice(0, 80));
await b.close().catch(() => {});
