// Run with: npm test  (bundled by esbuild, executed with node's test runner)
import { test } from "node:test";
import assert from "node:assert/strict";
import { nextStepPrompt, parseNextStep, lookAlikeChoices } from "../src/prompts";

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

test("parsePlan keeps a 'Press Enter' step with no target, drops other target-less steps", async () => {
  const { parsePlan } = await import("../src/prompts");
  const p = parsePlan(JSON.stringify({ clarify: "", steps: [
    { instruction: "Type A1:B13 in the Name box.", target: "Name box", controlKind: "field", action: "type", text: "A1:B13" },
    { instruction: "Press Enter.", target: "", controlKind: "other", action: "click", text: "" },
    { instruction: "Click somewhere.", target: "", controlKind: "other", action: "click", text: "" },
    { instruction: "Click Insert.", target: "Insert", controlKind: "button", action: "click", text: "" },
  ] }));
  assert.deepEqual(p?.steps.map((s) => s.target), ["Name box", "", "Insert"]);
});

test("site hints: Sheets explains the Name box, AI Studio the API key page", async () => {
  const { siteHints } = await import("../src/prompts");
  assert.match(siteHints("https://docs.google.com/spreadsheets/d/abc/edit"), /Name box/);
  assert.match(siteHints("https://aistudio.google.com/app/apikey"), /Create API key/);
  assert.equal(siteHints("https://example.com/"), "");
});
