// End-to-end smoke test: loads dist/ into Chromium (Chrome for Testing) with a
// throwaway profile, serves e2e/site on localhost, fakes the AI answers, and
// runs: open widget → 3-step task across 3 pages → 🎉; scam page → red;
// form helper (password field skipped); minimise to bubble.
// Screenshots go to e2e/shots/. Run:  npm run e2e   (see README).
import { chromium } from "playwright-core";
import { cpSync, rmSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import http from "node:http"; import fs from "node:fs"; import path from "node:path";
const here = path.dirname(new URL(import.meta.url).pathname);
const dir = path.join(here, "site");
mkdirSync(path.join(here, "shots"), { recursive: true });
const server = http.createServer((req, res) => {
  const f = path.join(dir, (req.url.split("?")[0] === "/" ? "/index.html" : req.url.split("?")[0]));
  fs.readFile(f, (e, d) => { res.writeHead(e ? 404 : 200, { "content-type": "text/html; charset=utf-8" }); res.end(e ? "nf" : d); });
}).listen(8765);
// Copy dist/ and relax minimum_chrome_version for the bundled test Chromium.
const ext = path.join(here, ".ext");
rmSync(ext, { recursive: true, force: true });
cpSync(path.join(here, "..", "dist"), ext, { recursive: true });
const mf = JSON.parse(readFileSync(path.join(ext, "manifest.json"), "utf8"));
mf.minimum_chrome_version = "130";
writeFileSync(path.join(ext, "manifest.json"), JSON.stringify(mf));
const ctx = await chromium.launchPersistentContext("", {
  headless: false, // extensions need the full browser; on macOS this opens a window briefly
  args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`, "--headless=new"],
  viewport: { width: 1280, height: 800 },
});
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
    else if (body.includes("Click India in the results")) text = '{"number":0,"action":"click","text":"","choices":[],"instruction":"Done! The India page is open."}';
    else if (body.includes("Steps already done: none")) text = '{"number":1,"action":"click","text":"","choices":[],"instruction":"Click the search box."}';
    else if (body.includes("1) Click the search box") && !body.includes("2) Type")) text = '{"number":1,"action":"type","text":"India","choices":[],"instruction":"Type India in the search box."}';
    else if (body.includes("2) Type India") && !body.includes("Results")) text = '{"number":2,"action":"click","text":"","choices":[],"instruction":"Click the Search button."}';
    else if (body.includes("Results") && !body.includes("Click India")) text = '{"number":1,"action":"click","text":"","choices":[],"instruction":"Click India in the results."}';
    else text = '{"number":0,"action":"click","text":"","choices":[],"instruction":"Done! The India page is open."}';
    console.log("MOCK", aiCalls, body.match(/Page: [^(]*/)?.[0], "->", text.slice(0, 50));
    return route.fulfill({ json: { candidates: [{ content: { role: "model", parts: [{ text }] }, finishReason: "STOP" }] } });
  }
  return route.fulfill({ json: {} });
});
let [sw] = ctx.serviceWorkers();
if (!sw) sw = await ctx.waitForEvent("serviceworker");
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
// Start a task by typing (like a user)
await f.fill("#task", "find india");
await f.click("#go");
await page.waitForTimeout(1500);
await page.screenshot({ path: path.join(here, "shots/2-step1.png") });
const instr = async () => (await frame()?.textContent("#result"))?.trim();
console.log("step1:", await instr());
// 1) "Click the search box" — just clicking into it must count
await page.click("input[name=q]");
await page.waitForTimeout(2200);
console.log("step2 after clicking the box:", await instr(), "| type chip:", await frame()?.textContent("#typeChip"));
// 2) Type the word WITHOUT pressing Enter — must count once typed
await page.type("input[name=q]", "India", { delay: 60 });
await page.waitForTimeout(2600);
console.log("step3 after typing:", await instr());
await page.screenshot({ path: path.join(here, "shots/3-step3.png") });
// 3) Click the Search button → navigates to results
await page.click("button");
await page.waitForURL(/results/);
await page.waitForTimeout(2600);
f = frame();
console.log("after nav, widget present:", !!f, "| step:", await f?.textContent("#stepChip"), await instr());
// 4) Results page swallows clicks (stopImmediatePropagation) — must still count
await page.click("text=India");
await page.waitForURL(/india/);
await page.waitForTimeout(2600);
await page.screenshot({ path: path.join(here, "shots/4-done.png") });
f = frame();
if (f) console.log("done hello:", await f.textContent("#hello"));
console.log("toast:", await page.evaluate(() => document.querySelector(".waylo-toast")?.textContent ?? "no toast"));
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
await ctx.close(); server.close();
