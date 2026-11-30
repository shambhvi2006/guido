// End-to-end test: loads dist/ into Chromium (Chrome for Testing) with a
// throwaway profile, serves e2e/site on localhost, and runs a FAKE Waylo backend
// (same response shapes as the real POST /plan, /qa, /health). Scenarios:
//   1. cloud plan → 3 steps across 3 pages → 🎉 (click+type merged, "Press Return" step)
//   2. same task again → remembered plan, zero /plan calls
//   3. vague task → clarifying question
//   4. AI out of quota (429) → on-device guide finishes the search
//   5. scam page → red; form helper (password skipped) + /qa; explain page; Hindi
// Screenshots go to e2e/shots/. Run:  npm run e2e   (see README).
import { chromium } from "playwright-core";
import { cpSync, rmSync, mkdirSync, mkdtempSync } from "node:fs";
import { spawn } from "node:child_process"; import os from "node:os";
import http from "node:http"; import fs from "node:fs"; import path from "node:path";
// Test-site port: set E2E_PORT if 8765 is taken by something else on your machine.
const PORT = Number(process.env.E2E_PORT || 8765);
const here = path.dirname(new URL(import.meta.url).pathname);
const dir = path.join(here, "site");
mkdirSync(path.join(here, "shots"), { recursive: true });
const site = http.createServer((req, res) => {
  const f = path.join(dir, (req.url.split("?")[0] === "/" ? "/index.html" : req.url.split("?")[0]));
  fs.readFile(f, (e, d) => { res.writeHead(e ? 404 : 200, { "content-type": "text/html; charset=utf-8" }); res.end(e ? "nf" : d); });
}).listen(PORT);

// ── Fake Waylo backend ────────────────────────────────────────────────────
let planCalls = 0, qaCalls = 0, quota = false;
const seen = [];
const backend = http.createServer((req, res) => {
  let body = "";
  req.on("data", (c) => (body += c));
  req.on("end", () => {
    const send = (code, j) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(j)); };
    if (req.url === "/health") return send(200, { status: "ok" });
    const j = body ? JSON.parse(body) : {};
    if (req.url === "/qa") { qaCalls++; return send(200, { answer: "This is Mini Wiki, a small encyclopedia. You can search for articles here." }); }
    if (req.url !== "/plan") return send(404, {});
    planCalls++;
    seen.push({ task: j.task, platform: j.platform, hasSnapshot: !!j.screenContext, url: (j.screenContext || "").match(/Current web page: (\S+)/)?.[1] });
    if (quota) return send(429, { success: false, error: "AI service is temporarily busy.", code: "quota_exceeded" });
    if (j.task === "send it") return send(200, { clarify: "What do you want to send, and to whom?", steps: [] });
    return send(200, { task: j.task, app: "Google Chrome", steps: [
      { index: 1, action: "click", instruction: "Click Google Chrome in the Dock", targetLabel: "Google Chrome", controlKind: "dockItem" },
      { index: 2, action: "click", instruction: "Click the Search Mini Wiki box", targetLabel: "Search Mini Wiki", controlKind: "searchField" },
      { index: 3, action: "type", instruction: 'Type "India"', targetLabel: "" },
      { index: 4, action: "key", instruction: "Press Return to search", key: "return", targetLabel: "" },
      { index: 5, action: "click", instruction: "Click India in the results", targetLabel: "India", controlKind: "link" },
    ] });
  });
}).listen(8766);

// Load dist/ into the installed Google Chrome (throwaway profile, headless) through
// the DevTools protocol: branded Chrome ignores --load-extension, but
// Extensions.loadUnpacked works with --enable-unsafe-extension-debugging.
// Set CHROME_PATH to use another Chrome/Chromium binary.
const ext = path.join(here, ".ext");
rmSync(ext, { recursive: true, force: true });
cpSync(path.join(here, "..", "dist"), ext, { recursive: true });
const chromePath = process.env.CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const profile = mkdtempSync(path.join(os.tmpdir(), "waylo-e2e-"));
const chromeProc = spawn(chromePath, [`--user-data-dir=${profile}`, "--remote-debugging-port=9333", "--enable-unsafe-extension-debugging",
  "--headless=new", "--no-first-run", "--no-default-browser-check", "--window-size=1280,900", "about:blank"], { stdio: "ignore" });
let browser;
for (let i = 0; i < 40 && !browser; i++) {
  await new Promise((r) => setTimeout(r, 250));
  browser = await chromium.connectOverCDP("http://127.0.0.1:9333").catch(() => undefined);
}
if (!browser) throw new Error("Chrome didn't start");
const { id: extId } = await (await browser.newBrowserCDPSession()).send("Extensions.loadUnpacked", { path: ext });
const ctx = browser.contexts()[0];
const logs = [];
const results = [];
const check = (name, ok, detail = "") => { results.push({ name, ok }); console.log(`${ok ? "✅" : "❌"} ${name}${detail ? ` — ${detail}` : ""}`); };

let sw = ctx.serviceWorkers().find((w) => w.url().includes(extId));
while (!sw) sw = (await ctx.waitForEvent("serviceworker")).url().includes(extId) ? ctx.serviceWorkers().find((w) => w.url().includes(extId)) : undefined;
await sw.evaluate(() => chrome.storage.local.set({ brain: "waylo", backend: "http://localhost:8766", sound: false }));
const page = await ctx.newPage();
page.on("console", (m) => logs.push(`[page] ${m.type()} ${m.text()}`));
page.on("pageerror", (e) => logs.push(`[page] ERROR ${e.message}`));
const openWidget = async (action = "toggle") => {
  await sw.evaluate(async ({ action, port }) => {
    const [tab] = await chrome.tabs.query({ url: `http://localhost:${port}/*` });
    await chrome.tabs.sendMessage(tab.id, { type: "widget", action });
  }, { action, port: PORT });
  await page.waitForTimeout(1500);
};
const frame = () => page.frames().find((f) => f.url().includes("sidepanel.html"));
const instr = async () => (await frame()?.textContent("#result"))?.trim();
const shot = (n) => page.screenshot({ path: path.join(here, `shots/${n}.png`) });

// ── 1. Cloud plan ────────────────────────────────────────────────────────
await page.goto(`http://localhost:${PORT}/`);
await page.waitForTimeout(600);
await openWidget();
let f = frame();
if (!f) throw new Error("widget iframe not found");
await shot("1-widget-open");
check("widget opens with Waylo header", (await f.textContent("h1"))?.trim() === "Waylo");
await f.fill("#task", "find india");
await f.click("#go");
await page.waitForTimeout(1500);
await shot("2-step1-type");
check("plan request carries the live page snapshot", seen[0]?.hasSnapshot && seen[0]?.url === `http://localhost:${PORT}/` && seen[0]?.platform === "macos", JSON.stringify(seen[0]));
check("step 1 = type India in the search box (Dock step dropped)", /India/.test((await instr()) ?? "") && (await frame()?.textContent("#typeChip")) === "India", await instr());
const dot = await page.evaluate(() => !!document.querySelector("#waylo-layer"));
check("a pointer is drawn on the page", dot);
await page.type("input[name=q]", "India", { delay: 50 });
await page.waitForTimeout(2400);
check("step 2 = Press Return (instruction-only)", /Return/.test((await instr()) ?? ""), await instr());
await shot("3-step2-return");
await page.press("input[name=q]", "Enter");
await page.waitForURL(/results/);
await page.waitForTimeout(2600);
check("after the page loads, step 3 = click India", /India/.test((await instr()) ?? "") && (await frame()?.textContent("#stepChip"))?.trim() === "3 of 3", `${await frame()?.textContent("#stepChip")} | ${await instr()}`);
await shot("4-step3-results");
await page.click("text=India");
await page.waitForURL(/india/);
await page.waitForTimeout(2400);
check("task finishes with 'Anything else?'", /Anything else/.test((await frame()?.textContent("#hello")) ?? ""), await frame()?.textContent("#hello"));
check("one /plan call for the whole task", planCalls === 1, `planCalls=${planCalls}`);

// ── 2. Remembered plan ───────────────────────────────────────────────────
await page.goto(`http://localhost:${PORT}/`);
await page.waitForTimeout(1500);
f = frame();
const before = planCalls;
await f.fill("#task", "find india");
await f.click("#go");
await page.waitForTimeout(1500);
check("same task again → Remembered, no /plan call", (await frame()?.textContent("#badge"))?.trim() === "Remembered" && planCalls === before, `badge=${await frame()?.textContent("#badge")} calls=${planCalls - before}`);
await frame()?.click("#stop");
await page.waitForTimeout(400);

// ── 3. Clarify ───────────────────────────────────────────────────────────
f = frame();
await f.fill("#task", "send it");
await f.click("#go");
await page.waitForTimeout(1200);
check("vague task → Waylo asks a question", (await f.textContent("#hello"))?.includes("What do you want to send"), await f.textContent("#hello"));

// ── 4. AI out of quota → on-device guide ─────────────────────────────────
quota = true;
const qBefore = planCalls;
await page.goto(`http://localhost:${PORT}/`);
await page.waitForTimeout(1500);
f = frame();
await f.fill("#task", "search for Japan");
await f.click("#go");
await page.waitForTimeout(1800);
await shot("5-offline-step1");
check("quota → cache retry, then on-device guide types the query", planCalls - qBefore === 2 && /Japan/.test((await instr()) ?? "") && (await frame()?.textContent("#badge"))?.trim() === "On your computer", `calls=${planCalls - qBefore} | ${await instr()} | ${await frame()?.textContent("#badge")}`);
check("offline notice is shown", /busy/.test((await frame()?.textContent("#status")) ?? ""), await frame()?.textContent("#status"));
await page.type("input[name=q]", "Japan", { delay: 40 });
await page.waitForTimeout(2400);
check("offline step 2 = click Search", /Search/.test((await instr()) ?? ""), await instr());
await page.click("form button");
await page.waitForURL(/results/);
await page.waitForTimeout(2600);
check("offline search finishes on the results page", /Anything else/.test((await frame()?.textContent("#hello")) ?? ""), await frame()?.textContent("#hello"));
quota = false;

// ── 5. Scam page, form helper, explain page, Hindi ───────────────────────
await page.goto(`http://localhost:${PORT}/scam.html`);
await page.waitForTimeout(1500);
f = frame();
await f.click("#safe");
await page.waitForTimeout(800);
check("scam page → red (checked on this computer)", (await f.getAttribute("#safeCard", "class"))?.includes("danger"), (await f.textContent("#safeCard"))?.replace(/\s+/g, " "));
await shot("6-scam");
await f.click("#form");
await page.waitForTimeout(1200);
const fields = await f.$$eval("#formList li", (els) => els.map((e) => e.textContent));
check("form helper lists fields, never the password box", fields.length > 0 && !fields.some((x) => /password/i.test(x ?? "")), JSON.stringify(fields));
await page.goto(`http://localhost:${PORT}/`);
await page.waitForTimeout(1500);
f = frame();
const qa0 = qaCalls;
await f.click("#explain");
await page.waitForTimeout(1200);
check("explain page → Waylo /qa answer", qaCalls === qa0 + 1 && /Mini Wiki/.test((await f.textContent("#safeCard")) ?? ""), (await f.textContent("#safeCard"))?.trim());
await f.click('#langs button[data-lang="hi-IN"]');
await page.waitForTimeout(500);
check("Hindi UI", /[ऀ-ॿ]/.test((await f.textContent("#hello")) ?? ""), await f.textContent("#hello"));
await shot("7-hindi");
await openWidget("minimize");
await shot("8-bubble");

const errors = logs.filter((l) => /ERROR|Uncaught/.test(l));
check("no page errors", errors.length === 0, errors.slice(0, 5).join(" | "));
console.log(logs.filter((l) => /WAYLO/.test(l)).slice(0, 30).join("\n"));
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} checks passed`);
await browser.close().catch(() => {}); chromeProc.kill(); await new Promise((r) => chromeProc.once("exit", r)); rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); site.close(); backend.close();
process.exit(failed ? 1 : 0);
