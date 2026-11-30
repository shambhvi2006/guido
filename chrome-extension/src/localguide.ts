// Offline guide: picks the next step on the page with NO AI call.
// Used when Waylo's cloud is unreachable or out of quota, and as the
// per-step fallback when a planned target isn't on the current page.
// Deliberately conservative: it only answers when one element clearly fits.
import type { PageElement } from "./messages";
import type { Lang } from "./prompts";

// The guide's own sentences, in the user's language (machine-translated: please have
// a native speaker check the Hindi and Punjabi).
const SAY: Record<Lang, { typeIn: (q: string, box: string) => string; typeSearch: (q: string) => string; clickNow: (l: string) => string; enter: string; click: (l: string) => string }> = {
  "en-IN": {
    typeIn: (q, box) => `Type "${q}" in the “${box}” box.`,
    typeSearch: (q) => `Type "${q}" in the search box.`,
    clickNow: (l) => `Now click “${l}”.`,
    enter: "Now press Enter on your keyboard to search.",
    click: (l) => `Click “${l}”.`,
  },
  "hi-IN": {
    typeIn: (q, box) => `“${box}” बॉक्स में "${q}" लिखें।`,
    typeSearch: (q) => `खोज बॉक्स में "${q}" लिखें।`,
    clickNow: (l) => `अब “${l}” पर क्लिक करें।`,
    enter: "अब खोजने के लिए कीबोर्ड पर Enter दबाएँ।",
    click: (l) => `“${l}” पर क्लिक करें।`,
  },
  "pa-IN": {
    typeIn: (q, box) => `“${box}” ਬਾਕਸ ਵਿੱਚ "${q}" ਲਿਖੋ।`,
    typeSearch: (q) => `ਖੋਜ ਬਾਕਸ ਵਿੱਚ "${q}" ਲਿਖੋ।`,
    clickNow: (l) => `ਹੁਣ “${l}” ਉੱਤੇ ਕਲਿੱਕ ਕਰੋ।`,
    enter: "ਹੁਣ ਖੋਜਣ ਲਈ ਕੀਬੋਰਡ ਉੱਤੇ Enter ਦਬਾਓ।",
    click: (l) => `“${l}” ਉੱਤੇ ਕਲਿੱਕ ਕਰੋ।`,
  },
};

export interface LocalStep {
  /** 1-based element number; 0 = instruction only (e.g. "Press Enter"). */
  number: number;
  action: "click" | "type";
  text: string;
  instruction: string;
}

const STOP = new Set(("a an the to in on at of for and or my me i please can you how do want would like go " +
  "open click find page website site web this that it is with from into up").split(" "));

const SEARCH_FIELD = /\b(search|find|query|look ?up|what are you looking for)\b/i;
const SEARCH_BUTTON = /^(search|go|find|submit|ok|🔍)$/i;

/** "search for India on Wikipedia" → "India". Empty when the task isn't a search. */
export function searchQuery(task: string): string {
  // Hindi / Punjabi: "भारत के बारे में खोजो", "ਭਾਰਤ ਲੱਭੋ" (the verb comes last).
  const ind = task.trim().match(/^(.+?)\s+(?:के बारे में\s+|ਬਾਰੇ\s+)?(?:खोजें|खोजो|खोजिए|ढूँढें|ढूंढें|ढूँढो|ढूंढो|सर्च करें|सर्च करो|ਲੱਭੋ|ਖੋਜੋ|ਸਰਚ ਕਰੋ)[।.!]?$/);
  if (ind) return ind[1].replace(/\s+(?:के बारे में|ਬਾਰੇ)$/, "").trim();
  const m = task.match(/\b(?:search|find|look\s*up|look\s+for)\s+(?:for\s+)?(.+)$/i);
  if (!m) return "";
  return m[1]
    .replace(/\s+(?:on|in|at|using)\s+(?:the\s+)?[\w.-]+(?:\s+(?:website|site|page))?\s*$/i, "")
    .replace(/^["“']|["”'.!?]$/g, "")
    .replace(/^(?:a|an|the|some)\s+/i, "")
    .trim();
}

function tokens(s: string): string[] {
  return s.toLowerCase().split(/[^a-z0-9ऀ-੿]+/).filter((w) => w.length > 1 && !STOP.has(w));
}

export function localNextStep(task: string, els: PageElement[], done: string[], lang: Lang = "en-IN"): LocalStep | null {
  const say = SAY[lang] ?? SAY["en-IN"];
  const q = searchQuery(task);
  if (q) {
    const fields = els.filter((e) => e.field);
    const field = fields.find((e) => SEARCH_FIELD.test(e.label)) ?? (fields.length === 1 ? fields[0] : undefined);
    if (field && field.field === "empty") {
      return { number: field.n, action: "type", text: q, instruction: field.label ? say.typeIn(q, field.label.slice(0, 30)) : say.typeSearch(q) };
    }
    if (field && field.field === "filled") {
      const btn = els.find((e) => !e.field && SEARCH_BUTTON.test(e.label.trim()));
      if (btn) return { number: btn.n, action: "click", text: "", instruction: say.clickNow(btn.label.trim()) };
      return { number: 0, action: "click", text: "", instruction: say.enter };
    }
  }

  // Click the one element whose label best matches the task's words.
  const want = tokens(task);
  if (!want.length) return null;
  const already = new Set(done.map((d) => d.toLowerCase()));
  let best: PageElement | null = null, bestScore = 0, tie = false;
  for (const e of els) {
    if (e.field || !e.label) continue;
    const lw = tokens(e.label);
    if (!lw.length || lw.length > 8) continue;
    const hits = want.filter((w) => lw.includes(w)).length;
    if (!hits) continue;
    const score = hits / lw.length + (lw.length === hits ? 0.5 : 0);
    if ([...already].some((d) => d.includes(e.label.toLowerCase()))) continue;
    if (score > bestScore + 1e-9) { best = e; bestScore = score; tie = false; }
    else if (Math.abs(score - bestScore) < 1e-9 && best && best.label.toLowerCase() !== e.label.toLowerCase()) tie = true;
  }
  if (!best || tie || bestScore < 0.5) return null;
  return { number: best.n, action: "click", text: "", instruction: say.click(best.label.trim().slice(0, 40)) };
}
