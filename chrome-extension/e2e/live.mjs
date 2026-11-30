// Live walk-through: the REAL Waylo backend on a REAL website, followed step by step
// the way a user would (click the ringed element, type the shown text, press Enter).
// The script plays the user; the extension itself never clicks or types.
//
// Run:  npm run build && node e2e/live.mjs <url> "<task>" [maxSteps]
//   e.g. node e2e/live.mjs https://www.youtube.com "search for cooking videos"
// Screenshots: e2e/shots/live-<host>-<step>.png. Set HEADED=1 to watch it,
// BRAIN=firebase to plan with Gemini via Firebase AI Logic instead of Waylo.
import { chromium } from "playwright-core";
import { spawn } from "node:child_process";
import { cpSync, mkdtempSync, rmSync, mkdirSync } from "node:fs";
import os from "node:os";
import path from "node:path";

const [url, task, maxArg] = process.argv.slice(2);
if (!url || !task) { console.error('usage: node e2e/live.mjs <url> "<task>" [maxSteps]'); process.exit(2); }
const MAX = Number(maxArg || 8);
const here = path.dirname(new URL(import.meta.url).pathname);
mkdirSync(path.join(here, "shots"), { recursive: true });
// Copy the build to the system temp folder, not into the repo: synced folders
// (Dropbox, iCloud Desktop) lock new files and the cleanup then fails with EPERM.
const ext = mkdtempSync(path.join(os.tmpdir(), "waylo-live-ext-"));
cpSync(path.join(here, "..", "dist"), ext, { recursive: true });
const profile = mkdtempSync(path.join(os.tmpdir(), "waylo-live-"));
const port = 9400 + Math.floor(Math.random() * 400);
const chrome = spawn(process.env.CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", [
  `--user-data-dir=${profile}`, `--remote-debugging-port=${port}`, "--enable-unsafe-extension-debugging",
  ...(process.env.HEADED ? [] : ["--headless=new"]), "--no-first-run", "--no-default-browser-check", "--lang=en-IN", "--user-agent=Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36", "--window-size=1280,900", "about:blank",
], { stdio: "ignore" });
const cleanup = async () => {
  await browser?.close().catch(() => {});
  chrome.kill();
  for (const dir of [profile, ext]) {
    try { rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
    catch (e) { console.warn(`couldn't delete ${dir}: ${e.code}`); }
  }
};
let browser;
try {
  for (let i = 0; i < 40 && !browser; i++) { await new Promise((r) => setTimeout(r, 250)); browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`).catch(() => undefined); }
  if (!browser) throw new Error("Chrome didn't start");
  const { id } = await (await browser.newBrowserCDPSession()).send("Extensions.loadUnpacked", { path: ext });
  const ctx = browser.contexts()[0];
  let sw = ctx.serviceWorkers().find((w) => w.url().includes(id));
  while (!sw) { await ctx.waitForEvent("serviceworker"); sw = ctx.serviceWorkers().find((w) => w.url().includes(id)); }
  await sw.evaluate(({ b, brain }) => chrome.storage.local.set({ sound: false, brain, ...(b ? { backend: b } : {}) }),
    { b: process.env.WAYLO_BACKEND || "", brain: process.env.BRAIN === "firebase" ? "firebase" : "waylo" });

  const page = await ctx.newPage();
  const logs = [];
  page.on("console", (m) => { if (/WAYLO|GUIDO/.test(m.text())) logs.push(m.text()); });
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(2500);
  const host = new URL(page.url()).hostname.replace(/^www\./, "");
  const f = () => page.frames().find((x) => x.url().includes("sidepanel.html"));
  // Open the card the way the toolbar icon does (injects the content script if it isn't there yet).
  for (let i = 0; i < 8 && !f(); i++) {
    const err = await sw.evaluate(async (h) => {
      const t = (await chrome.tabs.query({})).find((x) => x.url && x.url.includes(h));
      if (!t) return "no tab";
      try { await chrome.tabs.sendMessage(t.id, { type: "widget", action: "open" }); return ""; }
      catch (e) {
        await chrome.scripting.executeScript({ target: { tabId: t.id }, files: ["content.js"] }).catch(() => {});
        return String(e);
      }
    }, host);
    await page.waitForTimeout(1500);
    if (err && i === 7) console.log("open failed:", err);
  }
  if (!f()) throw new Error("the Waylo card didn't open on " + page.url());
  await f().fill("#task", task);
  await f().click("#go");

  const read = async () => {
    const fr = f();
    if (!fr) return {};
    return fr.evaluate(() => ({
      text: document.getElementById("result")?.textContent?.trim() || "",
      type: document.getElementById("typeChip")?.hidden ? "" : document.getElementById("typeChip")?.textContent?.trim() || "",
      badge: document.getElementById("badge")?.hidden ? "" : document.getElementById("badge")?.textContent?.trim() || "",
      status: document.getElementById("status")?.textContent?.trim() || "",
      guiding: !document.getElementById("guide")?.hidden,
      hello: document.getElementById("hello")?.textContent?.trim() || "",
    })).then((v) => (v.guiding ? v : { ...v, text: v.hello })).catch(() => ({}));
  };
  const ring = () => page.evaluate(() => {
    const r = document.querySelector("#waylo-layer .waylo-ring")?.getBoundingClientRect();
    return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height } : null;
  }).catch(() => null);

  let last = "";
  let outcome = "ran out of steps";
  for (let step = 1; step <= MAX; step++) {
    // Wait for a new instruction (or the end).
    let s = {};
    for (let i = 0; i < 90; i++) {
      await page.waitForTimeout(500);
      s = await read();
      const thinking = !s.text || /^(thinking|looking|planning|one moment)/i.test(s.text) || s.text.endsWith("…");
      if (s.text === undefined) continue; // the card is reloading with the page
      if (!thinking && s.text !== last) break;
      if (!s.guiding && /anything else|sorry|couldn|can't/i.test(`${s.text} ${s.status}`)) break;
    }
    await page.waitForTimeout(900); // the dot is drawn after the scroll settles
    const r = await ring();
    console.log(`STEP ${step}: ${s.text}${s.type ? `  [type: ${s.type}]` : ""}  {${s.badge || "-"}}${r ? `  ring ${Math.round(r.w)}x${Math.round(r.h)}` : "  (no ring)"}`);
    await page.screenshot({ path: path.join(here, "shots", `live-${host}-${step}.png`) }).catch(() => {});
    if (/anything else/i.test(s.text) || /anything else/i.test(s.status)) { outcome = "finished"; break; }
    if (!s.guiding || s.text === last) { outcome = `stopped: ${s.text} ${s.status}`.trim(); break; }
    last = s.text;
    // Play the user.
    if (r) {
      await page.mouse.click(r.x, r.y);
      if (s.type) { await page.waitForTimeout(300); await page.keyboard.type(s.type, { delay: 40 }); }
    } else if (/press (return|enter)/i.test(s.text)) {
      await page.keyboard.press("Enter");
    } else {
      await f()?.click("#did").catch(() => {});
    }
    await page.waitForTimeout(2500);
  }
  console.log(`RESULT ${host}: ${outcome} — now at ${page.url()}`);
  console.log(logs.join("\n"));
} catch (e) {
  console.error("FAILED:", e?.message || e);
  process.exitCode = 1;
} finally {
  await cleanup();
}
