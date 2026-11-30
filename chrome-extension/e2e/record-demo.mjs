// Records the #BuildHybridAI demo in the RUNNING signed-in test Chrome (port 9339) with
// the DevTools screencast. Real Gemini (Firebase AI Logic), real Google Sheets / AI Studio.
// A drawn cursor and captions are overlaid; this script plays the user (the extension only points).
// Output: e2e/rec-demo/frames/*.jpg + timings.json (+ "fast" ranges to speed up in the edit).
// Run:  node e2e/record-demo.mjs <sheetUrlPart>
import { chromium } from "playwright-core";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

const SHEET = process.argv[2] || "spreadsheets";
const here = path.dirname(new URL(import.meta.url).pathname);
const out = path.join(here, "rec-demo");
rmSync(out, { recursive: true, force: true }); mkdirSync(path.join(out, "frames"), { recursive: true });

const b = await chromium.connectOverCDP("http://127.0.0.1:9339");
const ctx = b.contexts()[0];
let sw;
for (const w of ctx.serviceWorkers()) { const n = await w.evaluate(() => chrome?.runtime?.getManifest?.().name).catch(() => ""); if (/waylo|guido/i.test(n || "")) { sw = w; break; } }
// Fresh start for the video: no remembered plans/picks/recent tasks from test runs.
await sw.evaluate(async () => { await chrome.storage.local.remove(["plans", "picks", "recent"]); await chrome.storage.session.clear(); await chrome.storage.local.set({ sound: false, brain: "firebase", lang: "en-IN" }); });

// ── frames ────────────────────────────────────────────────────────────────
const frames = []; const fast = []; const marks = {}; let cdp = null; let page = null;
const now = () => frames.at(-1)?.t ?? 0;
async function cast(p) {
  if (cdp) { await cdp.send("Page.stopScreencast").catch(() => {}); await cdp.detach().catch(() => {}); }
  page = p; await p.bringToFront();
  cdp = await ctx.newCDPSession(p);
  cdp.on("Page.screencastFrame", (f) => {
    const n = frames.length, file = `f${String(n).padStart(5, "0")}.jpg`;
    writeFileSync(path.join(out, "frames", file), Buffer.from(f.data, "base64"));
    frames.push({ file, t: f.metadata.timestamp });
    cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => {});
  });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 88, everyNthFrame: 1 });
}
const wait = (ms) => page.waitForTimeout(ms);

// ── overlay: cursor + caption ─────────────────────────────────────────────
let cx = 700, cy = 420, caption = "";
async function overlay() {
  await page.evaluate(([x, y, text]) => {
    let c = document.getElementById("__rec_cur");
    if (!c) {
      c = document.createElement("div"); c.id = "__rec_cur";
      // No innerHTML: Google Sheets/Docs enforce Trusted Types.
      const NS = "http://www.w3.org/2000/svg", svg = document.createElementNS(NS, "svg"), path = document.createElementNS(NS, "path");
      svg.setAttribute("width", "28"); svg.setAttribute("height", "28"); svg.setAttribute("viewBox", "0 0 24 24");
      path.setAttribute("d", "M3 2l7 19 2.6-7.6L20 11z"); path.setAttribute("fill", "#111"); path.setAttribute("stroke", "#fff"); path.setAttribute("stroke-width", "1.6"); path.setAttribute("stroke-linejoin", "round");
      svg.appendChild(path); c.appendChild(svg);
      Object.assign(c.style, { position: "fixed", zIndex: 2147483647, pointerEvents: "none" });
      document.documentElement.appendChild(c);
      const cap = document.createElement("div"); cap.id = "__rec_cap";
      Object.assign(cap.style, { position: "fixed", left: "50%", transform: "translateX(-50%)", bottom: "22px", maxWidth: "640px", textAlign: "center", zIndex: 2147483646, pointerEvents: "none",
        font: "600 21px/1.3 -apple-system,system-ui,sans-serif", color: "#fff", background: "rgba(20,18,40,.9)", padding: "13px 20px",
        borderRadius: "14px", boxShadow: "0 8px 30px rgba(0,0,0,.35)", borderLeft: "5px solid #ff5a36", transition: "opacity .3s" });
      document.documentElement.appendChild(cap);
    }
    c.style.left = x - 3 + "px"; c.style.top = y - 2 + "px";
    const cap = document.getElementById("__rec_cap"); cap.style.opacity = text ? "1" : "0"; if (text) cap.textContent = text;
  }, [cx, cy, caption]).catch(() => {});
}
const say = async (text) => { caption = text; await overlay(); };
async function moveTo(x, y, steps = 14) {
  const sx = cx, sy = cy;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps, e = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
    cx = sx + (x - sx) * e; cy = sy + (y - sy) * e;
    await page.mouse.move(cx, cy); await overlay(); await wait(12);
  }
}
async function clickAt(x, y) {
  await moveTo(x, y); await wait(120);
  await page.evaluate(([x, y]) => { const r = document.createElement("div"); Object.assign(r.style, { position: "fixed", left: x - 18 + "px", top: y - 18 + "px", width: "36px", height: "36px", borderRadius: "50%", border: "3px solid #ff5a36", zIndex: 2147483645, pointerEvents: "none", transition: "all .45s" }); document.documentElement.appendChild(r); requestAnimationFrame(() => { r.style.transform = "scale(1.8)"; r.style.opacity = "0"; }); setTimeout(() => r.remove(), 600); }, [x, y]).catch(() => {});
  await page.mouse.click(x, y); await wait(300);
}
const card = () => page.frames().find((f) => f.url().includes("sidepanel.html"));
async function openCard() {
  await sw.evaluate(async (u) => {
    const t = (await chrome.tabs.query({})).find((x) => x.url?.includes(u));
    try { await chrome.tabs.sendMessage(t.id, { type: "widget", action: "open" }); }
    catch { await chrome.scripting.executeScript({ target: { tabId: t.id }, files: ["content.js"] }); await new Promise((r) => setTimeout(r, 600)); await chrome.tabs.sendMessage(t.id, { type: "widget", action: "open" }); }
  }, page.url().split("#")[0]);
  for (let i = 0; i < 40 && !card(); i++) await wait(250); // the card iframe loads a moment later
  await wait(900);
  if (!card()) throw new Error("card didn't open on " + page.url());
}
async function clickCard(sel) { const bb = await card().locator(sel).boundingBox(); await clickAt(bb.x + bb.width / 2, bb.y + bb.height / 2); }
async function ask(task) {
  // A run left over from an earlier test is showing: stop it to get the task box back.
  if (await card().locator("#stop").isVisible().catch(() => false)) { await card().locator("#stop").click(); await wait(700); }
  await clickCard("#task");
  await card().locator("#task").pressSequentially(task, { delay: 32 });
  await wait(400); await clickCard("#go");
}
const read = () => card()?.evaluate(() => ({
  text: document.getElementById("result")?.textContent?.trim() || "", type: document.getElementById("typeChip")?.hidden ? "" : document.getElementById("typeChip")?.textContent?.trim() || "",
  guiding: !document.getElementById("guide")?.hidden, hello: document.getElementById("hello")?.textContent?.trim() || "",
})).then((v) => (v.guiding ? v : { ...v, text: v.hello })).catch(() => ({})) ?? {};
const ring = () => page.evaluate(() => { const r = document.querySelector("#waylo-layer .waylo-ring")?.getBoundingClientRect(); return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null; }).catch(() => null);

/** Follow Waylo's steps like a user: look at the dot, then click it. Captions per step via cap(i, text). */
async function follow(cap, stopAt) {
  let last = "";
  for (let step = 1; step <= 10; step++) {
    let s = {};
    const t0 = now();
    for (let i = 0; i < 160; i++) {
      await wait(250); s = await read();
      const thinking = !s.text || /^(thinking|planning|looking|one moment)/i.test(s.text) || s.text.endsWith("…");
      if (!thinking && s.text !== last) break;
    }
    if (now() - t0 > 2.5) fast.push([t0 + 0.8, now() - 0.3]); // long AI wait → sped up in the edit
    await wait(450); await overlay();
    const r = await ring();
    const c = cap(step, s.text); if (c) await say(c);
    if (/anything else/i.test(s.text) || !s.guiding || s.text === last) return s.text;
    last = s.text;
    await wait(1100); // let the viewer see the dot + bubble
    if (stopAt && stopAt.test(s.text)) { await wait(1500); return "stopped"; }
    if (r) { await clickAt(r.x, r.y); if (s.type) { await wait(300); await page.keyboard.type(s.type, { delay: 45 }); } }
    else if (/press (the )?(return|enter)/i.test(s.text)) await page.keyboard.press("Enter");
    await wait(650);
  }
}

// ── Scene 1: Google Sheets pie chart ──────────────────────────────────────
const sheet = ctx.pages().filter((p) => p.url().includes(SHEET)).pop();
await cast(sheet); await wait(300);
await say("Grandpa wants a chart of his expenses in Google Sheets");
await moveTo(1250, 820); await openCard(); await wait(200);
await ask("make a pie chart of my expenses");
await say("Big app, 100+ buttons → Gemini in the cloud via Firebase AI Logic");
await follow((i, text) => i === 1 ? "A red dot lands on the exact thing to click" : /anything else/i.test(text) ? "Done: a pie chart, no phone call to the grandkids 🎉" : null);
await wait(1800);

// ── Scene 2: AI Studio ────────────────────────────────────────────────────
const studio = await ctx.newPage();
await studio.goto("https://aistudio.google.com/prompts/new_chat", { waitUntil: "domcontentloaded" }).catch(() => {});
await cast(studio); await wait(2200); await overlay();
await say("Any website: getting a Gemini API key in AI Studio");
await openCard(); await wait(200);
await ask("get a Gemini API key");
await follow((i) => i === 1 ? "“Get API key”…" : i === 2 ? "…then “Create API key” (we stop here)" : null, /create/i);
await wait(600);

// ── Scene 3: private scam check on Gemini Nano ────────────────────────────
const scam = await ctx.newPage();
await scam.goto("http://localhost:8765/power-bill.html", { waitUntil: "domcontentloaded" });
await cast(scam); await wait(900); await overlay();
await say("“Your electricity will be cut tonight”… (a demo scam page)");
await wait(1500);
await openCard(); await wait(200);
await say("“Is this page safe?” runs on Gemini Nano, on this computer only");
let t0 = now();
await clickCard("#safe");
for (let i = 0; i < 160; i++) { await wait(250); const c = await card().getAttribute("#safeCard", "class").catch(() => ""); if (/safe|careful|danger/.test(c || "")) break; }
if (now() - t0 > 2.5) fast.push([t0 + 0.8, now() - 0.3]);
await wait(400);
await say("Scam caught on-device: nothing was sent to the cloud");
await wait(2600);

// ── Scene 4: an everyday task planned ON-DEVICE (shown beside the Firebase explainer) ──
const ddg = await ctx.newPage();
await ddg.goto("https://duckduckgo.com/", { waitUntil: "domcontentloaded" }).catch(() => {});
await cast(ddg); await wait(1500); await overlay();
marks.ondevice_start = now();
await say("Small page → planned by Gemini Nano on-device");
await openCard(); await wait(200);
await ask("search for diabetes friendly breakfast ideas");
await follow((i, text) => /anything else/i.test(text) ? "Done, planned entirely on this computer" : null);
await wait(1500);
marks.ondevice_end = now();
await say("");
await wait(300);
await cdp.send("Page.stopScreencast").catch(() => {});
writeFileSync(path.join(out, "timings.json"), JSON.stringify({ frames, fast, marks }));
console.log(`frames ${frames.length}, seconds ${(frames.at(-1).t - frames[0].t).toFixed(1)}, fast ranges ${fast.length}`);
await scam.close().catch(() => {}); await ddg.close().catch(() => {});
await b.close().catch(() => {});
