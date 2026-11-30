// Records a short demo of Waylo for Chrome in the installed Google Chrome
// (headless, throwaway profile) using the DevTools screencast. A drawn cursor
// and captions are overlaid on the page. Frames → e2e/rec/frames + timings.json.
// Run:  npm run build && node e2e/record.mjs
import { chromium } from "playwright-core";
import { spawn } from "node:child_process";
import { cpSync, mkdtempSync, rmSync, mkdirSync, writeFileSync } from "node:fs";
import http from "node:http"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";

const here = path.dirname(new URL(import.meta.url).pathname);
const out = path.join(here, "rec");
rmSync(out, { recursive: true, force: true }); mkdirSync(path.join(out, "frames"), { recursive: true });
const site = http.createServer((req, res) => {
  const f = path.join(here, "site", req.url.split("?")[0] === "/" ? "/index.html" : req.url.split("?")[0]);
  fs.readFile(f, (e, d) => { res.writeHead(e ? 404 : 200, { "content-type": "text/html; charset=utf-8" }); res.end(e ? "nf" : d); });
}).listen(8765);

const ext = path.join(here, ".ext"); rmSync(ext, { recursive: true, force: true }); cpSync(path.join(here, "..", "dist"), ext, { recursive: true });
const profile = mkdtempSync(path.join(os.tmpdir(), "waylo-rec-"));
const chrome = spawn(process.env.CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", [
  `--user-data-dir=${profile}`, "--remote-debugging-port=9335", "--enable-unsafe-extension-debugging", "--headless=new",
  "--no-first-run", "--no-default-browser-check", "--window-size=1180,740", "--force-device-scale-factor=2", "--hide-scrollbars", "--lang=en-GB", "about:blank"], { stdio: "ignore" });
let browser; for (let i = 0; i < 40 && !browser; i++) { await new Promise((r) => setTimeout(r, 250)); browser = await chromium.connectOverCDP("http://127.0.0.1:9335").catch(() => undefined); }
const { id } = await (await browser.newBrowserCDPSession()).send("Extensions.loadUnpacked", { path: ext });
const ctx = browser.contexts()[0];
let sw = ctx.serviceWorkers().find((w) => w.url().includes(id));
while (!sw) { await ctx.waitForEvent("serviceworker"); sw = ctx.serviceWorkers().find((w) => w.url().includes(id)); }
await sw.evaluate(() => chrome.storage.local.set({ sound: false }));
const page = ctx.pages()[0] ?? await ctx.newPage();
const wait = (ms) => page.waitForTimeout(ms);

// ── Overlay: cursor + caption (re-created on every page load) ─────────────
await page.addInitScript(() => {
  const mk = () => {
    if (document.getElementById("__rec_cur") || !document.body) return;
    const c = document.createElement("div"); c.id = "__rec_cur";
    c.innerHTML = '<svg width="26" height="26" viewBox="0 0 24 24"><path d="M3 2l7 19 2.6-7.6L20 11z" fill="#111" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    Object.assign(c.style, { position: "fixed", left: (window.__cx ?? -50) + "px", top: (window.__cy ?? -50) + "px", zIndex: 2147483647, pointerEvents: "none", transition: "none" });
    const cap = document.createElement("div"); cap.id = "__rec_cap";
    Object.assign(cap.style, { position: "fixed", left: "24px", bottom: "24px", maxWidth: "700px", zIndex: 2147483646, pointerEvents: "none",
      font: "600 19px/1.3 -apple-system,system-ui,sans-serif", color: "#fff", background: "rgba(24,16,48,.88)", padding: "14px 22px",
      borderRadius: "14px", boxShadow: "0 8px 30px rgba(0,0,0,.35)", borderLeft: "5px solid #ff7a3c", opacity: "0", transition: "opacity .35s" });
    document.body.append(c, cap);
  };
  document.addEventListener("DOMContentLoaded", mk); if (document.readyState !== "loading") mk();
});
let cx = 700, cy = 450, caption = "";
const setCursor = (x, y) => page.evaluate(([x, y]) => { window.__cx = x; window.__cy = y; const c = document.getElementById("__rec_cur"); if (c) { c.style.left = x - 3 + "px"; c.style.top = y - 2 + "px"; } }, [x, y]).catch(() => {});
const say = async (text) => { caption = text; await page.evaluate((t) => { const c = document.getElementById("__rec_cap"); if (!c) return; c.style.opacity = t ? "1" : "0"; if (t) c.textContent = t; }, text).catch(() => {}); };
const reapply = async () => { await setCursor(cx, cy); await say(caption); };
async function moveTo(x, y, steps = 22) {
  const sx = cx, sy = cy;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps, e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    cx = sx + (x - sx) * e; cy = sy + (y - sy) * e;
    await page.mouse.move(cx, cy); await setCursor(cx, cy); await wait(14);
  }
}
async function clickAt(x, y) {
  await moveTo(x, y); await wait(150);
  await page.evaluate(([x, y]) => { const r = document.createElement("div"); Object.assign(r.style, { position: "fixed", left: x - 18 + "px", top: y - 18 + "px", width: "36px", height: "36px", borderRadius: "50%", border: "3px solid #ff7a3c", zIndex: 2147483645, pointerEvents: "none", transition: "all .45s", opacity: "1" }); document.body.appendChild(r); requestAnimationFrame(() => { r.style.transform = "scale(1.8)"; r.style.opacity = "0"; }); setTimeout(() => r.remove(), 600); }, [x, y]).catch(() => {});
  await page.mouse.click(x, y); await wait(250);
}
const card = () => page.frames().find((f) => f.url().includes("sidepanel.html"));
async function clickIn(sel) { const b = await card().locator(sel).boundingBox(); await clickAt(b.x + b.width / 2, b.y + b.height / 2); }
async function clickPage(sel) { const b = await page.locator(sel).first().boundingBox(); await clickAt(b.x + b.width / 2, b.y + b.height / 2); }
async function toggleCard() {
  await sw.evaluate(async () => { const [t] = await chrome.tabs.query({ active: true }); await chrome.tabs.sendMessage(t.id, { type: "widget", action: "open" }); });
  await wait(1400);
}

// ── Screencast ────────────────────────────────────────────────────────────
const frames = []; let cdp;
async function startCast() {
  cdp = await ctx.newCDPSession(page);
  cdp.on("Page.screencastFrame", async (f) => {
    const n = frames.length; writeFileSync(path.join(out, "frames", `f${String(n).padStart(5, "0")}.jpg`), Buffer.from(f.data, "base64"));
    frames.push({ file: `f${String(n).padStart(5, "0")}.jpg`, t: f.metadata.timestamp });
    cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => {});
  });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 90, everyNthFrame: 1 });
}
async function goto(url) {
  await page.goto(url, { waitUntil: "domcontentloaded" }); await wait(900); await reapply();
}
// keep the cursor/caption alive across navigations the user causes
page.on("load", () => void reapply());

// ── Scene 1: real Wikipedia, guided search ────────────────────────────────
await goto("https://en.wikipedia.org/wiki/Main_Page");
await page.evaluate(() => document.querySelectorAll(".vector-dropdown-content, #siteNotice, .cdx-message").forEach((e) => e.remove()));
await startCast();
await wait(800);
await say("Waylo for Chrome: a friendly guide for anyone who finds websites confusing");
await wait(2200);
await say("Open Waylo on any website (toolbar icon or Alt+G)");
await moveTo(1080, 110); await toggleCard(); await wait(900);
await say("Tell it what you want to do, in plain words");
await clickIn("#task");
await card().locator("#task").pressSequentially("search for India on Wikipedia", { delay: 70 });
await wait(400);
await clickIn("#go");
await wait(2600);
await say("A red dot lands on the exact box, and Waylo tells you what to type");
await wait(2600);
await clickPage("#searchInput, input[name=search]");
await page.keyboard.type("India", { delay: 160 });
await wait(2600);
await say("Then the dot moves to the next thing to click");
await wait(2200);
const btn = page.locator("#searchform button, button.cdx-search-input__end-button, button:has-text('Search')").first();
const bb = await btn.boundingBox();
await clickAt(bb.x + bb.width / 2, bb.y + bb.height / 2);
await page.waitForURL(/wiki\/India/, { timeout: 15000 }).catch(() => {});
await wait(1200); await reapply();
await say("Done, with no phone call to the grandkids 🎉");
await wait(3200);

// ── Scene 2: is this page safe? (real page) ───────────────────────────────
await say("Not sure about a page? Ask: “Is this page safe?”");
await clickIn("#safe");
await wait(3200);

// ── Scene 3: demo scam page ───────────────────────────────────────────────
await say("Now a fake “KYC update” page (a demo page, served locally)");
await goto("http://localhost:8765/kyc.html");
await cdp.send("Page.stopScreencast").catch(() => {}); await startCast();
await wait(1800);
await toggleCard(); await wait(400);
await say("One tap checks it, right on this computer, with nothing sent anywhere");
await clickIn("#safe");
await wait(3800);
await say("“Explain this form” lists what it asks for, and never reads the password box");
await clickIn("#form");
await wait(3600);

// ── Scene 4: languages ────────────────────────────────────────────────────
await goto("https://en.wikipedia.org/wiki/Main_Page");
await cdp.send("Page.stopScreencast").catch(() => {}); await startCast();
await toggleCard(); await wait(500);
await say("Works in English, Hindi and Punjabi");
await clickIn('#langs button[data-lang="hi-IN"]'); await wait(2200);
await clickIn('#langs button[data-lang="pa-IN"]'); await wait(2200);
await clickIn('#langs button[data-lang="en-IN"]'); await wait(1200);
await say("Waylo for Chrome: points, speaks, protects");
await wait(2500);
await cdp.send("Page.stopScreencast").catch(() => {});

writeFileSync(path.join(out, "timings.json"), JSON.stringify(frames));
console.log(`frames: ${frames.length}, seconds: ${(frames.at(-1).t - frames[0].t).toFixed(1)}`);
await browser.close().catch(() => {}); chrome.kill(); await new Promise((r) => chrome.once("exit", r));
rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); site.close();
