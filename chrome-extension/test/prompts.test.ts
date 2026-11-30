// Run with: npm test  (bundled by esbuild, executed with node's test runner)
import { test } from "node:test";
import assert from "node:assert/strict";
import { nextStepPrompt, parseNextStep, lookAlikeChoices, planContext, planPrompt } from "../src/prompts";

const els = [
  { n: 1, tag: "a", role: "", label: "Home", x: 0, y: 0, w: 10, h: 10 },
  { n: 2, tag: "button", role: "", label: "Contact us", x: 0, y: 0, w: 10, h: 10 },
];

test("prompt includes task, numbered elements and language rule", () => {
  const p = nextStepPrompt("contact them", "Acme", "https://acme.test", els, [], "pa-IN");
  assert.match(p, /contact them/);
  assert.match(p, /2\. \[button\] Contact us/);
  assert.match(p, /Gurmukhi/);
});

test("parses fenced JSON", () => {
  assert.deepEqual(parseNextStep('```json\n{"number":2,"instruction":"Click Contact us"}\n```', 2), { number: 2, choices: [], instruction: "Click Contact us", action: "click", text: "" });
});

test("done = 0, out of range = null, choices kept", () => {
  assert.equal(parseNextStep('{"number":0,"instruction":"Done"}', 2)?.number, 0);
  assert.equal(parseNextStep('{"number":9}', 2), null);
  assert.deepEqual(parseNextStep('{"number":1,"choices":[1,2],"instruction":"x"}', 2)?.choices, [1, 2]);
  assert.equal(parseNextStep("no json", 2), null);
});

const wiki = [
  { n: 1, tag: "input", role: "", label: "Search Wikipedia", x: 0, y: 0, w: 10, h: 10, field: "filled" as const },
  { n: 2, tag: "button", role: "", label: "Search", x: 0, y: 0, w: 10, h: 10 },
  { n: 3, tag: "a", role: "", label: "Read more", x: 0, y: 0, w: 10, h: 10 },
  { n: 4, tag: "a", role: "", label: "Read more", x: 0, y: 0, w: 10, h: 10 },
];

test("prompt says whether a text box is empty or filled (never its text)", () => {
  const p = nextStepPrompt("find india", "Wikipedia", "https://www.wikipedia.org", wiki, [], "en-IN");
  assert.match(p, /1\. \[text box, filled\] Search Wikipedia/);
  assert.match(p, /"action":"type"/);
});

test("type steps are parsed", () => {
  const s = parseNextStep('{"number":1,"action":"type","text":"India","choices":[],"instruction":"Type India in the search box."}', 4);
  assert.equal(s?.action, "type");
  assert.equal(s?.text, "India");
});

test("no Which one? for a search box vs a Search button the instruction names", () => {
  const s = { number: 2, choices: [1, 2], instruction: "Click the 'Search' button to see results.", action: "click" as const };
  assert.deepEqual(lookAlikeChoices(s, wiki), []);
});

test("no Which one? when the options don't look alike", () => {
  assert.deepEqual(lookAlikeChoices({ number: 2, choices: [2, 3], instruction: "Click it" }, wiki), []);
});

test("Which one? kept for two identical 'Read more' links", () => {
  assert.deepEqual(lookAlikeChoices({ number: 3, choices: [3, 4], instruction: "Open the article" }, wiki), [3, 4]);
});

test("Firebase brain: re-plans say what's done, follow-ups name the previous task", () => {
  assert.match(planContext({ done: ["Typed India", "Pressed Return"] }), /Typed India; Pressed Return \(already done/);
  assert.equal(planContext({ previous: "find india" }), "find india");
  assert.equal(planContext({}), "");
  const p = planPrompt("search for India", "Wikipedia", "https://en.wikipedia.org", [], "hi-IN", planContext({ previous: "open the main page" }));
  assert.match(p, /They just finished this task on the same site: "open the main page"/);
  assert.match(p, /Hindi/);
});

test("hybrid routing: small pages on-device first, big app UIs cloud first", async () => {
  const { routeFor } = await import("../src/prompts");
  assert.equal(routeFor("https://en.wikipedia.org/wiki/Main_Page", 40), "device");
  assert.equal(routeFor("https://docs.google.com/spreadsheets/d/x/edit", 30), "cloud");
  assert.equal(routeFor("https://aistudio.google.com/app/apikey", 20), "cloud");
  assert.equal(routeFor("https://example.com/", 120), "cloud");
});

test("parsePlan trims a small model's loop at the first repeated target", async () => {
  const { parsePlan } = await import("../src/prompts");
  const p = parsePlan(JSON.stringify({ clarify: "", steps: ["Insert", "Chart", "Chart type", "Insert", "Filter views"].map((t) => ({ instruction: `Click ${t}.`, target: t, controlKind: "button", action: "click", text: "" })) }));
  assert.deepEqual(p?.steps.map((s) => s.target), ["Insert", "Chart", "Chart type"]);
});
