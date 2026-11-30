// End-to-end smoke test: loads dist/ into Chromium (Chrome for Testing) with a
// throwaway profile, serves e2e/site on localhost, fakes the AI answers, and
// runs: open widget → 3-step task across 3 pages → 🎉; scam page → red;
// form helper (password field skipped); minimise to bubble.
// Screenshots go to e2e/shots/. Run:  npm run e2e   (see README).
import { chromium } from "playwright-core";
import { cpSync, rmSync, mkdirSync, mkdtempSync } from "node:fs";
import { spawn } from "node:child_process"; import os from "node:os";
import http from "node:http"; import fs from "node:fs"; import path from "node:path";
const here = path.dirname(new URL(import.meta.url).pathname);
const dir = path.join(here, "site");
mkdirSync(path.join(here, "shots"), { recursive: true });
const server = http.createServer((req, res) => {
  const f = path.join(dir, (req.url.split("?")[0] === "/" ? "/index.html" : req.url.split("?")[0]));
  fs.readFile(f, (e, d) => { res.writeHead(e ? 404 : 200, { "content-type": "text/html; charset=utf-8" }); res.end(e ? "nf" : d); });
}).listen(8765);
// Load dist/ into the installed Google Chrome (throwaway profile, headless) via
// CDP Extensions.loadUnpacked — branded Chrome ignores --load-extension, and
// this avoids downloading Chrome for Testing. Set CHROME_PATH to override.
const ext = path.join(here, ".ext");
rmSync(ext, { recursive: true, force: true });
cpSync(path.join(here, "..", "dist"), ext, { recursive: true });
const profile = mkdtempSync(path.join(os.tmpdir(), "guido-e2e-"));
const chromeProc = spawn(process.env.CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", [`--user-data-dir=${profile}`,
  "--remote-debugging-port=9340", "--enable-unsafe-extension-debugging", "--headless=new", "--no-first-run", "--no-default-browser-check", "--window-size=1280,900", "about:blank"], { stdio: "ignore" });
// Never leave a headless Chrome behind (a stale one on this port breaks the next run).
const killChrome = () => { try { chromeProc.kill(); } catch { /* */ } };
process.on("exit", killChrome);
process.on("uncaughtException", (e) => { console.error(e); killChrome(); process.exit(1); });
process.on("unhandledRejection", (e) => { console.error(e); killChrome(); process.exit(1); });
let browser;
for (let i = 0; i < 40 && !browser; i++) { await new Promise((r) => setTimeout(r, 250)); browser = await chromium.connectOverCDP("http://127.0.0.1:9340").catch(() => undefined); }
if (!browser) throw new Error("Chrome didn't start");
const { id: extId } = await (await browser.newBrowserCDPSession()).send("Extensions.loadUnpacked", { path: ext });
const ctx = browser.contexts()[0];
const logs = [];
let aiCalls = 0;
await ctx.route(/googleapis\.com/, async (route) => {
  const u = route.request().url();
  if (u.includes("exchangeDebugToken") || u.includes("exchangeRecaptcha")) return route.fulfill({ json: { token: "fake-app-check", ttl: "3600s" } });
  if (u.includes("generateContent")) {
    aiCalls++;
    const body = route.request().postData() || "";
    let text;
    if (body.includes("protect an elderly person")) text = '{"risk":"safe","reason":"This looks like a normal page.","do":""}';
    else if (body.includes("Explain this web page")) text = "This is Mini Wiki, a small encyclopedia. You can search for articles here.";
    else if (body.includes("Write the full list of steps") && body.includes('Task: \\"send it\\"')) text = '{"clarify":"What do you want to send, and to whom?","steps":[]}';
    else if (body.includes("Write the full list of steps") && body.includes('Task: \\"search japan\\"')) text = JSON.stringify({ clarify: "", steps: [
      { instruction: "Type Japan in the search box.", target: "Search Mini Wiki", controlKind: "field", action: "type", text: "Japan" },
      { instruction: "Press Enter.", target: "", controlKind: "other", action: "click", text: "" },
      { instruction: "Click India in the results.", target: "India", controlKind: "link", action: "click", text: "" },
    ] });
    else if (body.includes("Write the full list of steps")) text = JSON.stringify({ clarify: "", steps: [
      { instruction: "Type India in the search box.", target: "Search Mini Wiki", controlKind: "field", action: "type", text: "India" },
      { instruction: "Click the Search button.", target: "Search", controlKind: "button", action: "click", text: "" },
      { instruction: "Click India in the results.", target: "India", controlKind: "link", action: "click", text: "" },
    ] });
    else text = '{"number":0,"action":"click","text":"","choices":[],"instruction":"Done!"}';
    return route.fulfill({ json: { candidates: [{ content: { role: "model", parts: [{ text }] }, finishReason: "STOP" }] } });
  }
  return route.fulfill({ json: {} });
});
let sw = ctx.serviceWorkers().find((w) => w.url().includes(extId));
while (!sw) { await ctx.waitForEvent("serviceworker"); sw = ctx.serviceWorkers().find((w) => w.url().includes(extId)); }
const page = await ctx.newPage();
page.on("console", (m) => logs.push(`[page] ${m.type()} ${m.text()}`));
page.on("pageerror", (e) => logs.push(`[page] ERROR ${e.message}`));
page.on("frameattached", () => {});
await page.goto("http://localhost:8765/");
await page.waitForTimeout(600);
// "click the toolbar icon": same message the background sends
await sw.evaluate(async () => {
  const [tab] = await chrome.tabs.query({ url: "http://localhost:8765/*" });
  await chrome.tabs.sendMessage(tab.id, { type: "widget", action: "toggle" });
});
await page.waitForTimeout(1500);
const frame = () => page.frames().find((f) => f.url().includes("sidepanel.html"));
let f = frame();
if (!f) throw new Error("widget iframe not found");
f.on?.("console", () => {});
await page.screenshot({ path: path.join(here, "shots/1-widget-open.png") });
const hello = await f.textContent("#hello");
console.log("hello:", hello);
console.log("chips:", await f.$$eval(".chip", (els) => els.map((e) => e.textContent)));
const instr = async () => (await frame()?.textContent("#result"))?.trim();
// Start the real task
await f.fill("#task", "find india");
await f.click("#go");
await page.waitForTimeout(1500);
await page.screenshot({ path: path.join(here, "shots/2-step1.png") });
console.log("step1:", await frame()?.textContent("#stepChip"), "|", await instr(), "| type:", await frame()?.textContent("#typeChip"));
await page.type("input[name=q]", "India", { delay: 60 });
await page.waitForTimeout(2400);
console.log("step2:", await frame()?.textContent("#stepChip"), "|", await instr());
await page.screenshot({ path: path.join(here, "shots/3-step2.png") });
await page.click("button");
await page.waitForURL(/results/);
await page.waitForTimeout(2400);
f = frame();
console.log("step3 (after nav):", await f?.textContent("#stepChip"), "|", await instr());
await page.click("text=India");
await page.waitForURL(/india/);
await page.waitForTimeout(2400);
f = frame();
console.log("done hello:", await f?.textContent("#hello"));
const callsFirstRun = aiCalls;
// Same task again from the start page → learned plan, zero AI calls
await page.goto("http://localhost:8765/");
await page.waitForTimeout(1500);
f = frame();
await f.fill("#task", "find india");
await f.click("#go");
await page.waitForTimeout(1500);
console.log("rerun badge:", await frame()?.textContent("#badge"), "| AI calls during rerun start:", aiCalls - callsFirstRun);
await frame()?.click("#stop");
await page.waitForTimeout(400);
console.log("after Stop: card back to home =", await frame()?.$eval("#guide", (e) => e.hidden), "| home hidden =", await frame()?.$eval("#home", (e) => e.hidden), "| hello:", await frame()?.textContent("#hello"));
// A vague task → Guido asks a question first (Waylo's clarify)
f = frame();
await f.fill("#task", "send it");
await f.click("#go");
await page.waitForTimeout(1200);
console.log("clarify question:", await f.textContent("#hello"), "| placeholder:", await f.getAttribute("#task", "placeholder"));
// "Press Enter" step (nothing to click): completes on Enter / the page load
await page.goto("http://localhost:8765/");
await page.waitForTimeout(1500);
f = frame();
await f.fill("#task", "search japan");
await f.click("#go");
await page.waitForTimeout(1500);
await page.type("input[name=q]", "Japan", { delay: 50 });
await page.waitForTimeout(2400);
console.log("enter step:", await frame()?.textContent("#stepChip"), "|", await instr());
await page.press("input[name=q]", "Enter");
await page.waitForURL(/results/);
await page.waitForTimeout(2600);
console.log("after Enter:", await frame()?.textContent("#stepChip"), "|", await instr());
await frame()?.click("#stop");
await page.waitForTimeout(300);
// Explain page + safety on scam page
await page.goto("http://localhost:8765/scam.html");
await page.waitForTimeout(1500);
f = frame();
console.log("widget after manual nav:", !!f);
if (f) {
  await f.click("#safe");
  await page.waitForTimeout(800);
  console.log("safe card:", (await f.textContent("#safeCard"))?.replace(/\s+/g, " "), "| class:", await f.getAttribute("#safeCard", "class"));
  await page.screenshot({ path: path.join(here, "shots/5-scam.png") });
  await f.click("#form");
  await page.waitForTimeout(800);
  console.log("form fields:", await f.$$eval("#formList li", (els) => els.map((e) => e.textContent)));
  await page.screenshot({ path: path.join(here, "shots/6-form.png") });
}
// minimize to bubble
await page.goto("http://localhost:8765/");
await page.waitForTimeout(1200);
await sw.evaluate(async () => {
  const [tab] = await chrome.tabs.query({ url: "http://localhost:8765/*" });
  await chrome.tabs.sendMessage(tab.id, { type: "widget", action: "minimize" });
});
await page.waitForTimeout(600);
await page.screenshot({ path: path.join(here, "shots/7-bubble.png") });
// Hindi: tap the हिंदी pill
await sw.evaluate(async () => {
  const [tab] = await chrome.tabs.query({ url: "http://localhost:8765/*" });
  await chrome.tabs.sendMessage(tab.id, { type: "widget", action: "open" });
});
await page.waitForTimeout(1200);
f = frame();
if (f) {
  await f.click('#langs button[data-lang="hi-IN"]');
  await page.waitForTimeout(500);
  console.log("hindi hello:", await f.textContent("#hello"));
  await page.screenshot({ path: path.join(here, "shots/8-hindi.png") });
}
console.log("AI calls:", aiCalls);
console.log(logs.filter((l) => /ERROR|error|GUIDO/.test(l)).slice(0, 30).join("\n"));
await browser.close().catch(() => {}); chromeProc.kill(); await new Promise((r) => chromeProc.once("exit", r)); rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); server.close();
