// Reloads the test-Chrome tab whose URL contains argv[2].
import { chromium } from "playwright-core";
const b = await chromium.connectOverCDP("http://127.0.0.1:9339");
const p = b.contexts()[0].pages().filter((x) => x.url().includes(process.argv[2])).pop();
await p.reload({ waitUntil: "domcontentloaded" }); await p.waitForTimeout(4000);
console.log("reloaded", p.url().slice(0, 70));
await b.close().catch(() => {});
