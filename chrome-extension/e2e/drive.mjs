// Plays the user in the RUNNING signed-in test Chrome (port 9339; see nano-download.mjs /
// reload-demo.mjs): opens the card on the tab whose URL contains <urlPart>, types <task>,
// then follows each step (click the ring, type the shown text, press Enter) like live.mjs.
// Run: node e2e/drive.mjs <urlPart> "<task>" [maxSteps]     (the extension never clicks; this script does)
import { chromium } from "playwright-core";
import path from "node:path"; import { mkdirSync } from "node:fs";
const [part, task, maxArg] = process.argv.slice(2);
const MAX = Number(maxArg || 10);
const here = path.dirname(new URL(import.meta.url).pathname); mkdirSync(path.join(here, "shots"), { recursive: true });
const b = await chromium.connectOverCDP("http://127.0.0.1:9339");
const ctx = b.contexts()[0];
const page = ctx.pages().filter((x) => x.url().includes(part)).pop();
if (!page) { console.log("no tab with", part); process.exit(1); }
await page.bringToFront();
const logs = []; page.on("console", (m) => { if (/WAYLO|GUIDO|rror|failed/.test(m.text())) logs.push(m.text().slice(0, 300)); });
let sw;
for (const w of ctx.serviceWorkers()) {
  if (!/background\.js$/.test(w.url())) continue;
  const ours = await w.evaluate(() => !!chrome?.storage?.local && chrome.runtime.getManifest().name).catch(() => false);
  if (ours && /waylo|guido/i.test(ours)) { sw = w; break; }
}
if (!sw) { console.log("extension service worker not found"); process.exit(1); }
await sw.evaluate(() => chrome.storage.local.set({ sound: false, brain: "firebase" }));
const f = () => page.frames().find((x) => x.url().includes("sidepanel.html"));
for (let i = 0; i < 6 && !f(); i++) {
  await sw.evaluate(async (part) => { const t = (await chrome.tabs.query({})).find((x) => x.url?.includes(part)); try { await chrome.tabs.sendMessage(t.id, { type: "widget", action: "open" }); } catch { await chrome.scripting.executeScript({ target: { tabId: t.id }, files: ["content.js"] }); } }, part);
  await page.waitForTimeout(1500);
}
if (!f()) { console.log("card didn't open"); process.exit(1); }
await f().fill("#task", task); await f().click("#go");
const read = () => f()?.evaluate(() => ({
  text: document.getElementById("result")?.textContent?.trim() || "", type: document.getElementById("typeChip")?.hidden ? "" : document.getElementById("typeChip")?.textContent?.trim() || "",
  badge: document.getElementById("badge")?.hidden ? "" : document.getElementById("badge")?.textContent?.trim() || "", status: document.getElementById("status")?.textContent?.trim() || "",
  guiding: !document.getElementById("guide")?.hidden, hello: document.getElementById("hello")?.textContent?.trim() || "",
})).then((v) => (v.guiding ? v : { ...v, text: v.hello })).catch(() => ({})) ?? {};
const ring = () => page.evaluate(() => { const r = document.querySelector("#waylo-layer .waylo-ring")?.getBoundingClientRect(); return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height } : null; }).catch(() => null);
let last = "";
for (let step = 1; step <= MAX; step++) {
  let s = {};
  for (let i = 0; i < 120; i++) {
    await page.waitForTimeout(500); s = await read();
    const thinking = !s.text || /^(thinking|looking|planning|one moment)/i.test(s.text) || s.text?.endsWith("…");
    if (!thinking && s.text !== last) break;
    if (!s.guiding && /anything else|sorry|couldn|can't/i.test(`${s.text} ${s.status}`)) break;
  }
  await page.waitForTimeout(900);
  const r = await ring();
  console.log(`STEP ${step}: ${s.text}${s.type ? `  [type: ${s.type}]` : ""}  {${s.badge || "-"}}${r ? `  ring ${Math.round(r.w)}x${Math.round(r.h)} @${Math.round(r.x)},${Math.round(r.y)}` : "  (no ring)"}`);
  await page.screenshot({ path: path.join(here, "shots", `drive-${step}.png`) }).catch(() => {});
  if (/anything else/i.test(`${s.text} ${s.status}`) || !s.guiding || s.text === last) break;
  last = s.text;
  if (process.env.WATCH) continue; // only show the first step
  // Never perform an irreversible final action (e.g. actually creating an API key): stop pointed at it.
  if (process.env.STOP_AT && new RegExp(process.env.STOP_AT, "i").test(s.text)) { console.log("(stopping before this step: STOP_AT)"); break; }
  if (r) { await page.mouse.click(r.x, r.y); if (s.type) { await page.waitForTimeout(300); await page.keyboard.type(s.type, { delay: 40 }); } }
  else if (/press (the )?(return|enter)/i.test(s.text)) await page.keyboard.press("Enter");
  else await f()?.click("#did").catch(() => {});
  await page.waitForTimeout(2500);
}
console.log(logs.join("\n"));
await b.close().catch(() => {});
