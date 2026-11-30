// Live smoke test against the REAL Waylo backend and a real website (Wikipedia).
// Run:  npm run build && node e2e/real.mjs   (uses installed Google Chrome, throwaway profile)
import { chromium } from "playwright-core";
import { spawn } from "node:child_process"; import { cpSync, mkdtempSync, rmSync } from "node:fs"; import os from "node:os"; import path from "node:path";
const here = path.dirname(new URL(import.meta.url).pathname);
const ext = path.join(here, ".ext"); rmSync(ext, { recursive: true, force: true }); cpSync(path.join(here, "..", "dist"), ext, { recursive: true });
const profile = mkdtempSync(path.join(os.tmpdir(), "waylo-real-"));
const chrome = spawn(process.env.CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", [`--user-data-dir=${profile}`, "--remote-debugging-port=9334",
  "--enable-unsafe-extension-debugging", "--headless=new", "--no-first-run", "--window-size=1280,900", "about:blank"], { stdio: "ignore" });
let browser; for (let i = 0; i < 40 && !browser; i++) { await new Promise((r) => setTimeout(r, 250)); browser = await chromium.connectOverCDP("http://127.0.0.1:9334").catch(() => undefined); }
const { id } = await (await browser.newBrowserCDPSession()).send("Extensions.loadUnpacked", { path: ext });
const ctx = browser.contexts()[0];
let sw = ctx.serviceWorkers().find((w) => w.url().includes(id)); while (!sw) { await ctx.waitForEvent("serviceworker"); sw = ctx.serviceWorkers().find((w) => w.url().includes(id)); }
await sw.evaluate(() => chrome.storage.local.set({ sound: false }));
const page = await ctx.newPage(); const logs = []; page.on("console", (m) => logs.push(m.text()));
await page.goto("https://en.wikipedia.org/wiki/Main_Page", { waitUntil: "domcontentloaded" });
await page.waitForTimeout(1500);
await sw.evaluate(async () => { const [t] = await chrome.tabs.query({ url: "https://en.wikipedia.org/*" }); await chrome.tabs.sendMessage(t.id, { type: "widget", action: "toggle" }); });
await page.waitForTimeout(2000);
const f = () => page.frames().find((x) => x.url().includes("sidepanel.html"));
await f().fill("#task", process.argv[2] || "search for India on Wikipedia"); await f().click("#go");
await page.waitForTimeout(12000);
console.log("instruction:", (await f()?.textContent("#result"))?.trim());
console.log("badge:", (await f()?.textContent("#badge"))?.trim(), "| status:", (await f()?.textContent("#status"))?.trim());
await page.screenshot({ path: path.join(here, "shots/real-wikipedia.png") });
console.log(logs.filter((l) => /WAYLO/.test(l)).join("\n"));
await browser.close().catch(() => {}); chrome.kill(); await new Promise((r) => chrome.once("exit", r)); rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
