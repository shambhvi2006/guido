// Starts (or checks) the one-time Gemini Nano download in the test profile.
// Chrome only downloads the model after a user gesture, so we click a button.
import { chromium } from "playwright-core";
import { spawn } from "node:child_process"; import { cpSync, rmSync } from "node:fs"; import os from "node:os"; import path from "node:path";
const here = path.dirname(new URL(import.meta.url).pathname);
const ext = path.join(here, ".ext"); rmSync(ext, { recursive: true, force: true }); cpSync(path.join(here, "..", "dist"), ext, { recursive: true });
const profile = process.env.PROFILE || path.join(os.homedir(), ".waylo-chrome-test-profile");
const chrome = spawn(process.env.CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", [`--user-data-dir=${profile}`,
  "--remote-debugging-port=9339", "--enable-unsafe-extension-debugging", "--no-first-run", "--window-size=700,400", "about:blank"], { stdio: "ignore" });
let b; for (let i = 0; i < 60 && !b; i++) { await new Promise((r) => setTimeout(r, 250)); b = await chromium.connectOverCDP("http://127.0.0.1:9339").catch(() => undefined); }
const { id } = await (await b.newBrowserCDPSession()).send("Extensions.loadUnpacked", { path: ext });
const p = await b.contexts()[0].newPage();
p.on("console", (m) => console.log(m.text()));
await p.goto(`chrome-extension://${id}/sidepanel.html`);
await p.evaluate(() => {
  const btn = document.createElement("button"); btn.id = "nano"; btn.textContent = "download"; document.body.prepend(btn);
  btn.onclick = async () => {
    console.log("availability before: " + await LanguageModel.availability());
    const s = await LanguageModel.create({ monitor(m) { m.addEventListener("downloadprogress", (e) => console.log(`progress ${Math.round(e.loaded * 100)}%`)); } });
    console.log("availability after: " + await LanguageModel.availability());
    console.log("test reply: " + (await s.prompt("Say hello in 3 words.")).slice(0, 60));
  };
});
await p.click("#nano");
for (let i = 0; i < 720; i++) {   // up to 1 hour
  await p.waitForTimeout(5000);
  const a = await p.evaluate(() => LanguageModel.availability()).catch(() => "?");
  if (a === "available") { await p.waitForTimeout(8000); console.log("NANO READY"); break; }
}
await b.close().catch(() => {}); chrome.kill();
