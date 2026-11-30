// Opens <url> in the test Chrome, opens the card, taps "Is this page safe?" and reports the verdict.
import { chromium } from "playwright-core";
const b = await chromium.connectOverCDP("http://127.0.0.1:9339"); const ctx = b.contexts()[0];
const p = await ctx.newPage(); const logs = []; p.on("console", (m) => { if (/GUIDO_SAFE|WAYLO_FIREBASE/.test(m.text())) logs.push(m.text()); });
await p.goto(process.argv[2], { waitUntil: "domcontentloaded" }); await p.waitForTimeout(1500);
let sw; for (const w of ctx.serviceWorkers()) { const n = await w.evaluate(() => chrome?.runtime?.getManifest?.().name).catch(() => ""); if (/waylo|guido/i.test(n || "")) { sw = w; break; } }
await sw.evaluate(async (u) => { const t = (await chrome.tabs.query({})).find((x) => x.url?.startsWith(u)); await chrome.tabs.sendMessage(t.id, { type: "widget", action: "open" }); }, process.argv[2]);
await p.waitForTimeout(1500);
const f = p.frames().find((x) => x.url().includes("sidepanel.html"));
await f.click("#safe");
for (let i = 0; i < 60; i++) { await p.waitForTimeout(500); const c = await f.getAttribute("#safeCard", "class"); if (/safe|careful|danger/.test(c || "")) break; }
console.log("verdict:", await f.getAttribute("#safeCard", "class"), "|", (await f.textContent("#safeCard"))?.replace(/\s+/g, " ").slice(0, 200));
console.log("badge:", await f.evaluate(() => document.getElementById("badge")?.hidden ? "-" : document.getElementById("badge")?.textContent));
console.log(logs.join("\n"));
await b.close().catch(() => {});
