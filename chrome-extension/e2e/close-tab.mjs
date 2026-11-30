// Closes test-Chrome tabs whose URL contains argv[2].
import { chromium } from "playwright-core";
const b = await chromium.connectOverCDP("http://127.0.0.1:9339");
for (const p of b.contexts()[0].pages()) if (p.url().includes(process.argv[2])) { console.log("closing", p.url().slice(0, 70)); await p.close(); }
await b.close().catch(() => {});
