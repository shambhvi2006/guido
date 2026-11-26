// Local element matching — no AI call per step.
// Ported from Yash's Waylo macOS ElementFinder.swift (itself a port of the
// Android ElementFinder.kt) and adapted to web pages: the planner names each
// step's target by its visible label, and this finds it on the page.
import type { PageElement } from "./messages";

/** Below this a match is rejected; between MIN and CONFIDENT it's "low confidence" (not used). */
export const MIN_SCORE = 40;
export const CONFIDENT_SCORE = 55;

/** Words that appear in almost every step description and carry no signal. */
const STOP_WORDS = new Set([
  "the", "a", "an", "in", "on", "at", "of", "to", "for", "and", "or", "with", "your", "you",
  "click", "tap", "select", "press", "open", "button", "menu", "item", "field", "input", "text",
  "tab", "icon", "toolbar", "bar", "top", "bottom", "left", "right", "this", "that", "into", "from",
  "is", "it", "box", "link", "type", "enter", "then", "page", "go",
]);

/** British → American spelling on both sides, so "Colour" matches "color" (Waylo's usSpelling). */
const UK_US: [string, string][] = [
  ["centre", "center"], ["colour", "color"], ["grey", "gray"], ["favourite", "favorite"],
  ["customise", "customize"], ["licence", "license"], ["catalogue", "catalog"],
  ["organise", "organize"], ["cancelled", "canceled"], ["enrol", "enroll"], ["programme", "program"],
];
export function usSpelling(s: string): string {
  let t = s;
  for (const [uk, us] of UK_US) t = t.split(uk).join(us);
  return t;
}

const words = (s: string) => s.toLowerCase().split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean);
const wordSet = (s: string) => new Set(words(s));

/** What kind of control a page element is, in the planner's vocabulary. */
export function kindOf(el: PageElement): string {
  const role = el.role.toLowerCase();
  if (el.field) return "field";
  if (role === "slider" || el.tag === "range") return "slider";
  if (role === "tab") return "tab";
  if (role === "checkbox" || role === "radio") return "checkbox";
  if (el.tag === "a" || role === "link") return "link";
  if (el.tag === "button" || role === "button" || role === "menuitem" || el.tag === "summary") return "button";
  if (el.tag === "select") return "field";
  return "other";
}

/** Score one element against a step's target text (higher = better). */
export function scoreElement(el: PageElement, target: string, controlKind = ""): number {
  const query = usSpelling(target.toLowerCase().trim());
  if (!query) return 0;
  const keywords = words(query).filter((w) => !STOP_WORDS.has(w)).map(usSpelling);
  const title = usSpelling(el.label.toLowerCase().trim());
  if (!title) return 0;
  const titleWords = wordSet(title);
  let score = 0;

  // Exact full match — strongest signal; then the whole query inside the label.
  if (title === query) score += 120;
  else if (title.includes(query)) score += 80;

  // Keyword hits: whole words beat substrings ("file" must not match "profile").
  let titleWordHits = 0;
  for (const w of keywords) {
    if (titleWords.has(w)) { score += 35; titleWordHits++; }
    else if (w.length >= 3 && title.includes(w)) score += 16;
  }
  // Full coverage: every keyword is a whole word of the label.
  if (keywords.length && titleWordHits === keywords.length) score += 40;
  // Reverse coverage: the planner's label is often LONGER than the real one
  // ("Empty Trash" vs a button that just says "Empty").
  const kind = kindOf(el);
  if (titleWords.size > 0 && titleWords.size <= 3 && [...titleWords].some((w) => keywords.includes(w)) &&
      [...titleWords].every((w) => keywords.includes(w) || STOP_WORDS.has(w))) {
    score += 25;
  }
  // Intent words in the step.
  if (/\bbutton\b/.test(query) && kind === "button") score += 15;
  if (/\blink\b/.test(query) && kind === "link") score += 15;
  if (/\b(field|box|input|search)\b/.test(query) && kind === "field") score += 15;
  if (/\btab\b/.test(query) && kind === "tab") score += 15;
  // Prefer control-sized elements over big containers.
  const area = el.w * el.h;
  if (area > 0 && area < 40_000) score += 8;
  // The planner said what kind of control it is: matching kinds win big.
  if (controlKind && controlKind !== "other") {
    if (kindOf(el) === controlKind) score += 45;
    else if (controlKind === "field" || kind === "field") score -= 30; // don't type into a button / click a box for a button step
  }
  return score;
}

export interface Match { best: PageElement; score: number; alternates: PageElement[] }

/**
 * Best confident match plus near-tied, spatially distinct alternates (so we can
 * ask "Which one?" instead of guessing). Null when nothing is confident.
 */
export function findElement(target: string, els: PageElement[], controlKind = ""): Match | null {
  const scored = els
    .map((el) => ({ el, score: scoreElement(el, target, controlKind) }))
    .filter((s) => s.score >= MIN_SCORE)
    .sort((a, b) => b.score - a.score || a.el.w * a.el.h - b.el.w * b.el.h);
  const top = scored[0];
  if (!top || top.score < CONFIDENT_SCORE) return null;
  const alternates: PageElement[] = [];
  for (const c of scored.slice(1)) {
    if (c.score < CONFIDENT_SCORE || top.score - c.score > 12) break;
    const distinct = [top.el, ...alternates].every((e) => Math.hypot(e.x - c.el.x, e.y - c.el.y) > 40);
    if (distinct) alternates.push(c.el);
    if (alternates.length >= 3) break;
  }
  return { best: top.el, score: top.score, alternates };
}
