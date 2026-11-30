// Swaps the extension in the running test Chrome (port 9339) for the current dist/:
// uninstalls Waylo/Guido copies loaded earlier, loads a fresh copy from e2e/.ext-demo.
import { chromium } from "playwright-core";
import { cpSync, rmSync } from "node:fs"; import path from "node:path";
const here = path.dirname(new URL(import.meta.url).pathname);
const dir = path.join(here, ".ext-demo"); rmSync(dir, { recursive: true, force: true }); cpSync(path.join(here, "..", "dist"), dir, { recursive: true });
const b = await chromium.connectOverCDP("http://127.0.0.1:9339");
const s = await b.newBrowserCDPSession();
const old = new Set(b.contexts()[0].serviceWorkers().map((w) => new URL(w.url()).host).filter(Boolean));
for (const id of old) { try { await s.send("Extensions.uninstall", { id }); console.log("uninstalled", id); } catch (e) { /* not ours / built-in */ } }
const { id } = await s.send("Extensions.loadUnpacked", { path: dir });
console.log("loaded", id);
await b.close().catch(() => {});
