// Opens a VISIBLE Chrome window with Waylo for Chrome already loaded, for manual
// testing. Uses a separate test profile (your normal Chrome is untouched) and
// serves the demo pages in e2e/site on http://localhost:8765 (or E2E_PORT), e.g. /kyc.html.
// Run:  npm run build && node e2e/open.mjs [profileDir]
// Close the Chrome window to stop.
import { chromium } from "playwright-core";
import { spawn } from "node:child_process";
import { cpSync, mkdirSync, rmSync } from "node:fs";
import http from "node:http"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
// Test-site port: set E2E_PORT if 8765 is taken by something else on your machine.
const PORT = Number(process.env.E2E_PORT || 8765);

const here = path.dirname(new URL(import.meta.url).pathname);
const site = http.createServer((req, res) => {
  const f = path.join(here, "site", req.url.split("?")[0] === "/" ? "/index.html" : req.url.split("?")[0]);
  fs.readFile(f, (e, d) => { res.writeHead(e ? 404 : 200, { "content-type": "text/html; charset=utf-8" }); res.end(e ? "nf" : d); });
}).listen(PORT);

const ext = path.join(here, ".ext"); rmSync(ext, { recursive: true, force: true }); cpSync(path.join(here, "..", "dist"), ext, { recursive: true });
const profile = process.argv[2] || path.join(os.homedir(), ".waylo-chrome-test-profile");
mkdirSync(profile, { recursive: true });
const chrome = spawn(process.env.CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", [
  `--user-data-dir=${profile}`, "--remote-debugging-port=9337", "--enable-unsafe-extension-debugging",
  "--no-first-run", "--no-default-browser-check", "--window-size=1400,900", "about:blank"], { stdio: "ignore" });
let browser; for (let i = 0; i < 60 && !browser; i++) { await new Promise((r) => setTimeout(r, 250)); browser = await chromium.connectOverCDP("http://127.0.0.1:9337").catch(() => undefined); }
if (!browser) { console.error("Chrome didn't start (is another copy using this profile?)"); process.exit(1); }
const { id } = await (await browser.newBrowserCDPSession()).send("Extensions.loadUnpacked", { path: ext });
console.log(`Waylo loaded (extension id ${id}). Test profile: ${profile}`);
const ctx = browser.contexts()[0];
const first = ctx.pages()[0];
await first.goto("https://www.amazon.in/").catch(() => {});
const demo = await ctx.newPage(); await demo.goto(`http://localhost:${PORT}/kyc.html`).catch(() => {});
await first.bringToFront();
console.log("Click the Waylo icon (🧩 → Waylo, or pin it) or press Alt+G on any page. Close the Chrome window to stop.");
chrome.once("exit", () => { site.close(); process.exit(0); });
