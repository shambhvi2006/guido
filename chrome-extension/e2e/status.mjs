import { chromium } from "playwright-core";
const b = await chromium.connectOverCDP("http://127.0.0.1:9339").catch(() => null);
if (!b) { console.log("test Chrome not running"); process.exit(0); }
const ctx = b.contexts()[0];
console.log("tabs:", ctx.pages().map((p) => new URL(p.url()).host || p.url()).join(", "));
const ext = ctx.pages().find((p) => p.url().startsWith("chrome-extension://")) ?? await ctx.newPage();
if (!ext.url().startsWith("chrome-extension://")) await ext.goto("chrome://version");
const nano = await ext.evaluate(async () => typeof LanguageModel === "undefined" ? "no API here" : await LanguageModel.availability()).catch((e) => "err " + e.message);
console.log("nano:", nano);
const signedIn = (await ctx.cookies("https://accounts.google.com")).some((c) => c.name === "SID" || c.name === "__Secure-1PSID");
console.log("google signed in:", signedIn);
if (!ext.url().startsWith("chrome-extension://")) await ext.close();
await b.close().catch(() => {}); // disconnects only (CDP), Chrome keeps running
