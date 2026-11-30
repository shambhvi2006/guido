// Creates the demo spreadsheet ("My monthly expenses") in the signed-in test Chrome (port 9339).
import { chromium } from "playwright-core";
const b = await chromium.connectOverCDP("http://127.0.0.1:9339");
const ctx = b.contexts()[0];
const p = await ctx.newPage();
await p.goto("https://sheets.new", { waitUntil: "domcontentloaded" });
await p.waitForSelector(".docs-title-input, #docs-title-widget input", { timeout: 30000 });
await p.waitForTimeout(3000);
const title = p.locator(".docs-title-input").first();
await title.click(); await p.keyboard.press("Meta+A"); await p.keyboard.type("My monthly expenses", { delay: 30 }); await p.keyboard.press("Enter");
await p.waitForTimeout(800);
await p.keyboard.press("Escape");
// Focus the grid at A1 via the Name box, then type the table.
const nameBox = p.locator("#t-name-box, input[aria-label='Name box']").first();
await nameBox.click(); await p.keyboard.type("A1", { delay: 20 }); await p.keyboard.press("Enter");
await p.waitForTimeout(500);
const rows = [["Expense", "Amount (₹)"], ["Rent", "8000"], ["Groceries", "6000"], ["Medicines", "3500"], ["Electricity", "1800"], ["Travel", "1200"], ["Phone & internet", "900"]];
for (const [a, c] of rows) { await p.keyboard.type(a, { delay: 15 }); await p.keyboard.press("Tab"); await p.keyboard.type(c, { delay: 15 }); await p.keyboard.press("Enter"); }
await p.waitForTimeout(800);
await nameBox.click(); await p.keyboard.type("A1", { delay: 20 }); await p.keyboard.press("Enter");
await p.waitForTimeout(1500);
console.log("sheet:", p.url());
await b.close().catch(() => {});
