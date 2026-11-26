import { test } from "node:test";
import assert from "node:assert/strict";
import { findElement, scoreElement, usSpelling } from "../src/matcher";
import type { PageElement } from "../src/messages";

let n = 0;
const el = (label: string, tag = "button", role = "", extra: Partial<PageElement> = {}): PageElement =>
  ({ n: ++n, tag, role, label, x: n * 100, y: 50, w: 80, h: 30, ...extra });

const page = [
  el("Search Wikipedia", "input", "", { field: "empty", w: 300 }),
  el("Search", "button"),
  el("Read in another language", "a"),
  el("Profile", "a"),
  el("File a complaint", "a"),
  el("Colour settings", "button"),
];

test("exact label wins", () => {
  assert.equal(findElement("Search", page, "button")?.best.label, "Search");
});

test("a field step finds the search box, not the Search button", () => {
  assert.equal(findElement("Search Wikipedia", page, "field")?.best.label, "Search Wikipedia");
});

test("whole words beat substrings: 'file' does not match 'Profile'", () => {
  assert.ok(scoreElement(page[4], "File") > scoreElement(page[3], "File"));
  assert.equal(findElement("File", page)?.best.label, "File a complaint");
});

test("US/UK spelling", () => {
  assert.equal(usSpelling("colour centre"), "color center");
  assert.equal(findElement("Color settings", page, "button")?.best.label, "Colour settings");
});

test("reverse coverage: planner says 'Empty Trash', button says 'Empty'", () => {
  const els = [el("Empty"), el("Settings")];
  assert.equal(findElement("Empty Trash", els, "button")?.best.label, "Empty");
});

test("nothing confident → null (fall back to the AI)", () => {
  assert.equal(findElement("Download the brochure", page), null);
});

test("near-tied, far-apart look-alikes come back as alternates", () => {
  const els = [el("Read more", "a"), el("Read more", "a"), el("Home", "a")];
  const m = findElement("Read more", els, "link");
  assert.equal(m?.alternates.length, 1);
});

test("Hindi labels match", () => {
  const els = [el("खोजें", "button"), el("मुखपृष्ठ", "a")];
  assert.equal(findElement("खोजें", els, "button")?.best.label, "खोजें");
});

import { parsePlan, planPrompt, planKey } from "../src/prompts";

test("plan parses steps and drops junk", () => {
  const p = parsePlan('```json\n{"clarify":"","steps":[{"instruction":"Type India.","target":"Search Wikipedia","controlKind":"field","action":"type","text":"India"},{"instruction":"","target":"x"},{"instruction":"Click Search.","target":"Search","controlKind":"weird"}]}\n```');
  assert.equal(p?.steps.length, 2);
  assert.equal(p?.steps[0].action, "type");
  assert.equal(p?.steps[1].controlKind, "other");
});

test("clarify question when no steps", () => {
  assert.equal(parsePlan('{"clarify":"Who do you want to send it to?","steps":[]}')?.clarify, "Who do you want to send it to?");
  assert.equal(parsePlan("no idea"), null);
});

test("plan prompt includes follow-up context and language", () => {
  const p = planPrompt("now open the second one", "Results", "https://x.test", [], "hi-IN", "search for India");
  assert.match(p, /just finished this task on the same site: "search for India"/);
  assert.match(p, /Hindi/);
});

test("learned-plan key is per site, task and language", () => {
  assert.equal(planKey("https://www.irctc.co.in/a", "Book  Ticket", "en-IN"), "irctc.co.in|book ticket|en-IN");
});
