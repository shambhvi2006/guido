// Opens argv[2] in a new tab of the test Chrome (port 9339).
import { chromium } from "playwright-core";
const b = await chromium.connectOverCDP("http://127.0.0.1:9339");
const p = await b.contexts()[0].newPage(); await p.goto(process.argv[2], { waitUntil: "domcontentloaded" }).catch(() => {}); await p.waitForTimeout(5000);
console.log("opened", p.url().slice(0, 80)); await b.close().catch(() => {});
