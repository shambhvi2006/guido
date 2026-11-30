import { test } from "node:test";
import assert from "node:assert/strict";
import { screenContext, toPageSteps, typedText, conflicts, type WayloStep } from "../src/waylo";
import { localNextStep, searchQuery } from "../src/localguide";
import { findElement } from "../src/matcher";
import type { PageElement } from "../src/messages";

const el = (n: number, label: string, extra: Partial<PageElement> = {}): PageElement =>
  ({ n, tag: "button", role: "", label, x: 0, y: 0, w: 10, h: 10, ...extra });

const wiki: PageElement[] = [
  el(1, "Main page", { tag: "a" }),
  el(2, "Search Wikipedia", { tag: "input", field: "empty" }),
  el(3, "Search"),
  el(4, "Random article", { tag: "a" }),
];

test("screen snapshot has the page URL line the planner reads, labels only", () => {
  const s = screenContext("Wikipedia", "https://en.wikipedia.org/wiki/Main_Page", wiki);
  assert.match(s, /^Frontmost app: Google Chrome\n/);
  assert.match(s, /Current web page: https:\/\/en\.wikipedia\.org\/wiki\/Main_Page/);
  assert.match(s, /- text field "Search Wikipedia" \(empty\)/);
  assert.match(s, /- link "Random article"/);
  assert.ok(screenContext("t", "u", Array.from({ length: 500 }, (_, i) => el(i + 1, `Button number ${i}`))).length <= 2400);
});

test("typedText pulls the words to type from an instruction", () => {
  assert.equal(typedText('Type "India" in the search box.'), "India");
  assert.equal(typedText("Type “hello world” and press Enter"), "hello world");
  assert.equal(typedText("Type India into the search box"), "India");
});

test("Waylo desktop plan → page steps: merge click+type, keep Return as an instruction, drop Mac-only steps", () => {
  const steps: WayloStep[] = [
    { action: "click", instruction: "Click Google Chrome in the Dock", targetLabel: "Google Chrome" },
    { action: "click", instruction: "Click the Search Wikipedia box", targetLabel: "Search Wikipedia", controlKind: "searchField" },
    { action: "type", instruction: 'Type "India"', targetLabel: "" },
    { action: "key", instruction: "Press Return", key: "return", targetLabel: "" },
    { action: "click", instruction: "Click the India article", targetLabel: "India", controlKind: "link" },
  ];
  const out = toPageSteps(steps);
  assert.deepEqual(out.map((s) => [s.action, s.target, s.text]), [
    ["type", "Search Wikipedia", "India"],
    ["click", "", ""],
    ["click", "India", ""],
  ]);
  assert.equal(out[0].controlKind, "field");
  assert.equal(out[2].controlKind, "link");
  // …and the merged typing step is found on the real page.
  assert.equal(findElement(out[0].target, wiki, out[0].controlKind)?.best.n, 2);
});

test("navigation steps keep their awaitURL", () => {
  const out = toPageSteps([{ action: "info", instruction: "Go to youtube.com", awaitURL: "youtube.com" }]);
  assert.equal(out[0].target, "");
  assert.equal(out[0].awaitURL, "youtube.com");
});

test("polarity guard refuses an opposite cached plan", () => {
  assert.ok(conflicts("turn on light mode", "Click Appearance. Click Dark."));
  assert.ok(!conflicts("turn on dark mode", "Click Appearance. Click Dark."));
  assert.ok(conflicts("unsubscribe from this channel", "Click Subscribe"));
  assert.ok(!conflicts("search for India", "Type India. Press Return."));
});

test("offline guide: search tasks type the query, then press the search button", () => {
  assert.equal(searchQuery("search for India on Wikipedia"), "India");
  assert.equal(searchQuery("find cheap flights to Goa"), "cheap flights to Goa");
  assert.equal(searchQuery("open my email"), "");
  assert.equal(searchQuery("search for a pressure cooker"), "pressure cooker");
  const s1 = localNextStep("search for India on Wikipedia", wiki, []);
  assert.deepEqual([s1?.number, s1?.action, s1?.text], [2, "type", "India"]);
  const filled = wiki.map((e) => (e.n === 2 ? { ...e, field: "filled" as const } : e));
  const s2 = localNextStep("search for India on Wikipedia", filled, ["typed"]);
  assert.deepEqual([s2?.number, s2?.action], [3, "click"]);
});

test("offline guide: clicks the one element that matches the task, never guesses", () => {
  assert.equal(localNextStep("open a random article", wiki, [])?.number, 4);
  assert.equal(localNextStep("do my taxes", wiki, []), null);
  const twins = [el(1, "Contact us"), el(2, "Contact sales")];
  assert.equal(localNextStep("contact", twins, []), null); // tie → ask the cloud / the user, don't guess
});

test("a closing info step that only describes the result is dropped", () => {
  const steps = toPageSteps([
    { action: "click", instruction: "Click the search box", targetLabel: "Search Google Maps", controlKind: "searchField" },
    { action: "type", instruction: "Type 'hospitals near me'" },
    { action: "key", instruction: "Press Return to search", key: "return" },
    { action: "info", instruction: "Here are the nearby hospitals shown on Google Maps." },
  ]);
  assert.deepEqual(steps.map((s) => s.instruction), ["Type 'hospitals near me' in the “Search Google Maps” box.", "Press Return to search"]);
});

test("offline guide speaks Hindi and Punjabi, and understands their search tasks", () => {
  assert.equal(searchQuery("भारत के बारे में खोजो"), "भारत");
  assert.equal(searchQuery("ਭਾਰਤ ਲੱਭੋ"), "ਭਾਰਤ");
  const els: PageElement[] = [{ n: 1, tag: "input", role: "", label: "Search Wikipedia", x: 0, y: 0, w: 200, h: 30, field: "empty" }];
  assert.equal(localNextStep("भारत खोजो", els, [], "hi-IN")?.instruction, "“Search Wikipedia” बॉक्स में \"भारत\" लिखें।");
  assert.equal(localNextStep("ਭਾਰਤ ਲੱਭੋ", els, [], "pa-IN")?.instruction, "“Search Wikipedia” ਬਾਕਸ ਵਿੱਚ \"ਭਾਰਤ\" ਲਿਖੋ।");
  assert.equal(localNextStep("search for India", els, [])?.instruction, "Type \"India\" in the “Search Wikipedia” box.");
});
