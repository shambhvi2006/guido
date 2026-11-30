// Deletes charts added during a test run and puts the cursor back on A1 (test Chrome, 9339).
import { chromium } from "playwright-core";
const b = await chromium.connectOverCDP("http://127.0.0.1:9339");
const p = b.contexts()[0].pages().filter((x) => x.url().includes(process.argv[2])).pop();
await p.bringToFront(); await p.keyboard.press("Escape");
for (let i = 0; i < 4; i++) {
  const box = await p.locator(".waffle-borderless-embedded-object-container").first().boundingBox({ timeout: 2000 }).catch(() => null);
  if (!box) break;
  await p.mouse.click(box.x + box.width / 2, box.y + 12); await p.waitForTimeout(500);
  await p.keyboard.press("Delete"); await p.waitForTimeout(900);
}
console.log("charts left:", await p.locator(".waffle-borderless-embedded-object-container").count());
// Restore the header (an earlier reset typed over it), then leave the cursor on A1.
const goto = async (cell) => { const nb = p.locator("#t-name-box").first(); await nb.click({ timeout: 3000 }); await p.keyboard.press("Meta+A"); await p.keyboard.type(cell); await p.keyboard.press("Enter"); await p.waitForTimeout(400); };
await goto("A1"); await p.keyboard.type("Expense"); await p.keyboard.press("Enter"); await p.waitForTimeout(400);
await goto("A1");
await p.waitForTimeout(600);
await b.close().catch(() => {});
