// Run with: npm test  (bundled by esbuild, executed with node's test runner)
import { test } from "node:test";
import assert from "node:assert/strict";
import { nextStepPrompt, parseNextStep } from "../src/prompts";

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
  assert.deepEqual(parseNextStep('```json\n{"number":2,"instruction":"Click Contact us"}\n```', 2), { number: 2, choices: [], instruction: "Click Contact us" });
});

test("done = 0, out of range = null, choices kept", () => {
  assert.equal(parseNextStep('{"number":0,"instruction":"Done"}', 2)?.number, 0);
  assert.equal(parseNextStep('{"number":9}', 2), null);
  assert.deepEqual(parseNextStep('{"number":1,"choices":[1,2],"instruction":"x"}', 2)?.choices, [1, 2]);
  assert.equal(parseNextStep("no json", 2), null);
});
