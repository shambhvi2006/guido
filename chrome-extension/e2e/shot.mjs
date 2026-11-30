// Screenshot of the test Chrome tab whose URL contains argv[2] → argv[3].
import { chromium } from "playwright-core";
const b = await chromium.connectOverCDP("http://127.0.0.1:9339");
const p = b.contexts()[0].pages().filter((x) => x.url().includes(process.argv[2])).pop();
await p.screenshot({ path: process.argv[3] });
console.log(p.url());
await b.close().catch(() => {});
