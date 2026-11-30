// Prompt building + reply parsing for the Chrome side panel (no Firebase here).
import type { PageElement } from "./messages";

export type Lang = "en-IN" | "hi-IN" | "pa-IN";

export function languageName(lang: Lang): string {
  return lang === "hi-IN" ? "Hindi (Devanagari script)" : lang === "pa-IN" ? "Punjabi (Gurmukhi script)" : "English";
}

export function languageRule(lang: Lang): string {
  if (lang === "hi-IN") return "Write the instruction in simple Hindi (Devanagari script).";
  if (lang === "pa-IN") return "Write the instruction in simple Punjabi (Gurmukhi script).";
  return "Write the instruction in simple English.";
}

export function elementList(els: PageElement[]): string {
  if (!els.length) return "(nothing clickable on this page)";
  return els
    .map((e) => `${e.n}. [${e.field ? `text box, ${e.field}` : e.role || e.tag}] ${e.label || "(no label)"}`)
    .join("\n");
}

/**
 * Short facts about big web apps the model can't see from the element list.
 * (Google Sheets draws its cells on a canvas, so cells never appear in the list.)
 */
export function siteHints(url: string): string {
  let host = "", path = "";
  try { const u = new URL(url); host = u.hostname; path = u.pathname; } catch { /* */ }
  if (host === "docs.google.com" && path.startsWith("/spreadsheets")) {
    return `This is Google Sheets. Spreadsheet cells are NOT in the list. To select cells, type the range (for example A1:B13) into the "Name box" text box, then press Enter (a "type" step, then a step with target "" and the instruction "Press Enter").
To add a chart: click "Insert" in the menu bar, then "Chart". The Chart editor opens on the right; its "Chart type" box lets you pick a chart such as "Pie chart" or "Column chart".`;
  }
  if (host === "docs.google.com" && path.startsWith("/document")) {
    return `This is Google Docs. The page text is not in the list. Menus are in the menu bar ("Insert", "Format"…); toolbar buttons have names like "Bold", "Font size", "Insert link".`;
  }
  if (host === "aistudio.google.com") {
    return `This is Google AI Studio. API keys are under "Get API key" (a link or button in the left menu or at the top). On the API keys page, the button is "Create API key".`;
  }
  return "";
}

export function nextStepPrompt(task: string, title: string, url: string, els: PageElement[], done: string[], lang: Lang): string {
  return `You guide an elderly first-time computer user through ONE task on a web page, one small step at a time.
Task: "${task}"
Page: "${title}" (${url})
${siteHints(url)}
Steps already done: ${done.length ? done.map((d, i) => `${i + 1}) ${d}`).join("; ") : "none"}

Numbered elements visible now ("text box, empty" / "text box, filled" tells you if something is typed in it):
${elementList(els)}

Choose the ONE next element.
- If the next step is typing, use "action":"type", put the words to type in "text", and say exactly what to type, e.g. Type "India" in the search box.
- If a text box the user needs is already filled, the next step is usually the button next to it.
- Otherwise use "action":"click" and name the button or link by its label.
- "instruction": one short friendly sentence, under 14 words. ${languageRule(lang)}
- Use "choices" ONLY when 2–4 elements have the SAME or nearly the same label and you truly can't tell which one is right. Otherwise "choices" is [].
- If the task is already finished, use number 0 and say so.

Examples:
{"number":3,"action":"type","text":"India","choices":[],"instruction":"Type India in the search box."}
{"number":4,"action":"click","text":"","choices":[],"instruction":"Now click the Search button."}
{"number":0,"action":"click","text":"","choices":[],"instruction":"Done! The India page is open."}

Answer ONLY with JSON like the examples.`;
}

/** A visible form field (never its value, never password fields). */
export interface FormField { n: number; label: string; placeholder: string; type: string }

export function formPrompt(fields: FormField[], title: string, lang: Lang): string {
  return `An elderly first-time computer user is looking at a form on the page "${title}".
Explain each field in ONE short, simple sentence in ${languageName(lang)}: what to write there. If a field asks for an OTP, PIN, CVV or password, say they should only fill it on their own bank's real website and never share it with anyone.
Fields:
${fields.map((f) => `${f.n}. ${f.label || "(no label)"} — type ${f.type}${f.placeholder ? `, hint "${f.placeholder}"` : ""}`).join("\n")}
Answer ONLY with JSON: {"fields":[{"n":1,"explain":"..."}]}`;
}

/** Parse the form explanation. Unknown numbers are dropped; missing ones are left out. */
export function parseFormExplain(text: string, max: number): { n: number; explain: string }[] {
  const s = text.indexOf("{"), e = text.lastIndexOf("}");
  if (s < 0 || e <= s) return [];
  try {
    const o = JSON.parse(text.slice(s, e + 1));
    if (!Array.isArray(o.fields)) return [];
    return o.fields
      .map((f: { n?: unknown; explain?: unknown }) => ({ n: Number(f.n), explain: String(f.explain ?? "").trim() }))
      .filter((f: { n: number; explain: string }) => Number.isInteger(f.n) && f.n >= 1 && f.n <= max && f.explain);
  } catch { return []; }
}

/** "Explain this page": a short, simple summary of the visible text. */
export function explainPagePrompt(title: string, url: string, text: string, lang: Lang): string {
  return `Explain this web page to an elderly first-time computer user in simple ${languageName(lang)}.
Say what the page is, the most important thing on it, and what they can do here. At most 4 short sentences.
If it asks for an OTP, PIN, card or bank details, add one sentence warning them.
Page: "${title}" (${url})
Visible text:
"""
${text.slice(0, 4000)}
"""`;
}

/** Key for "Which one?" memory: site + step text, normalized. */
export function pickKey(url: string, instruction: string): string {
  let host = "";
  try { host = new URL(url).hostname.replace(/^www\./, ""); } catch { /* keep empty */ }
  return host + "|" + instruction.toLowerCase().replace(/\s+/g, " ").trim();
}

/** One step of a whole-task plan (Waylo's plan format, trimmed for the web). */
export interface PlanStep {
  instruction: string;
  /** The target's visible label, exactly as on screen (or as it will likely appear on the next page). */
  target: string;
  controlKind: "button" | "link" | "field" | "tab" | "checkbox" | "slider" | "other";
  action: "click" | "type";
  text: string;
}
export interface Plan { clarify: string; steps: PlanStep[] }

/**
 * Plan the WHOLE task in one call (Waylo's plan-once flow): later steps are
 * then found on the page locally, without asking the AI again. If the task is
 * too vague to plan, the model asks ONE short question instead ("clarify").
 * [previous] = the task the user just finished here, so follow-ups like
 * "now open the second one" make sense.
 */
export function planPrompt(task: string, title: string, url: string, els: PageElement[], lang: Lang, previous = ""): string {
  return `You guide an elderly first-time computer user through a task on a website, one small step at a time.
Task: "${task}"
${previous ? `They just finished this task on the same site: "${previous}". The new task may follow on from it.\n` : ""}Page now: "${title}" (${url})
${siteHints(url)}
Elements visible now ("text box, empty/filled" tells you if something is typed in it):
${elementList(els)}

Write the full list of steps from this page to the end of the task (at most 8).
For each step:
- "instruction": one short friendly sentence, under 14 words. ${languageRule(lang)}
- "target": the label of the thing to click or type into, copied EXACTLY as it appears in the list above. For steps on later pages, use the label it will most likely have. Use "" ONLY for a step with nothing to click, such as "Press Enter".
- "controlKind": button, link, field, tab, checkbox, slider or other.
- "action": "type" when the user must type, then "text" = the words to type; otherwise "click" and "text" = "".
If the task is too unclear to plan (for example "send it" with no idea what or to whom), return no steps and ask ONE short question in "clarify" (in the same language).
Answer ONLY with JSON:
{"clarify":"","steps":[{"instruction":"Type India in the search box.","target":"Search Wikipedia","controlKind":"field","action":"type","text":"India"},{"instruction":"Click the Search button.","target":"Search","controlKind":"button","action":"click","text":""}]}`;
}

const KINDS = new Set(["button", "link", "field", "tab", "checkbox", "slider", "other"]);

/** Lenient plan parser. Null if the reply isn't a usable plan or question. */
export function parsePlan(text: string): Plan | null {
  const a = text.indexOf("{"), b = text.lastIndexOf("}");
  if (a < 0 || b <= a) return null;
  try {
    const o = JSON.parse(text.slice(a, b + 1));
    const clarify = typeof o.clarify === "string" ? o.clarify.trim() : "";
    const steps: PlanStep[] = (Array.isArray(o.steps) ? o.steps : [])
      .map((x: Record<string, unknown>) => ({
        instruction: String(x.instruction ?? "").trim(),
        target: String(x.target ?? x.findDescription ?? "").trim(),
        controlKind: (KINDS.has(String(x.controlKind)) ? x.controlKind : "other") as PlanStep["controlKind"],
        action: x.action === "type" ? "type" : "click",
        text: typeof x.text === "string" ? x.text.slice(0, 80) : "",
      }))
      // A step with no target is allowed only when there's nothing to click ("Press Enter", "Wait…").
      .filter((x: PlanStep) => x.instruction && (x.target || /\b(press|enter|return|wait|हिट|दबा|ਦਬਾ)\b|दबाएँ|ਦਬਾਓ/i.test(x.instruction)))
      .slice(0, 8);
    if (!steps.length && !clarify) return null;
    return { clarify: steps.length ? "" : clarify, steps };
  } catch { return null; }
}

/** Key for a learned plan: site + task + language. */
export function planKey(url: string, task: string, lang: Lang): string {
  let host = "";
  try { host = new URL(url).hostname.replace(/^www\./, ""); } catch { /* */ }
  return `${host}|${task.toLowerCase().replace(/\s+/g, " ").trim()}|${lang}`;
}

export interface NextStep {
  number: number; // 0 = task done
  choices: number[];
  instruction: string;
  action?: "click" | "type";
  text?: string;
}

const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/**
 * "Which one?" only for look-alikes: keep the choices whose label matches the
 * chosen element's label (same, or one contains the other). If the
 * instruction names the chosen element, or fewer than 2 look-alikes remain,
 * there's nothing to ask: point at [step.number].
 */
export function lookAlikeChoices(step: NextStep, els: PageElement[]): number[] {
  if (step.choices.length < 2) return [];
  const main = step.number >= 1 ? step.number : step.choices[0];
  const mainLabel = norm(els[main - 1]?.label ?? "");
  if (mainLabel.length >= 3 && norm(step.instruction).includes(mainLabel)) return [];
  const similar = (n: number) => {
    const l = norm(els[n - 1]?.label ?? "");
    return l === mainLabel || (l.length >= 3 && mainLabel.length >= 3 && (l.includes(mainLabel) || mainLabel.includes(l)));
  };
  const keep = step.choices.filter(similar);
  return keep.length >= 2 ? keep.slice(0, 4) : [];
}

/** Parse the model's reply. Returns null if it isn't usable. */
export function parseNextStep(text: string, max: number): NextStep | null {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    const o = JSON.parse(text.slice(start, end + 1));
    const number = Number.isInteger(o.number) ? o.number : parseInt(o.number, 10);
    const choices: number[] = Array.isArray(o.choices)
      ? o.choices.map((c: unknown) => Number(c)).filter((c: number) => Number.isInteger(c) && c >= 1 && c <= max)
      : [];
    if (!Number.isInteger(number) || number < 0 || number > max) {
      return choices.length >= 2 ? { number: choices[0], choices: choices.slice(0, 4), instruction: String(o.instruction ?? "") } : null;
    }
    const action = o.action === "type" ? "type" : "click";
    const toType = typeof o.text === "string" ? o.text.slice(0, 80) : "";
    return { number, choices: choices.length >= 2 ? choices.slice(0, 4) : [], instruction: String(o.instruction ?? ""), action, text: toType };
  } catch {
    return null;
  }
}

export const UI: Record<Lang, Record<string, string>> = {
  "en-IN": {
    "lost": "I lost that button. Press “I did it” or Stop.",
    "stepOf": "of",
    "clarifyHint": "Type your answer",
    "planning": "Planning the steps…",
    "recentL": "Recent:",
    "stepWord": "Step",
    "hello": "What do you want to do on this page?",
    "placeholder": "e.g. find the contact page",
    "goBtn": "Go",
    "safeShort": "Is this page safe?",
    "formShort": "Explain this form",
    "explainShort": "Explain this page",
    "did": "I did it",
    "settings": "Settings",
    "soundL": "Sound",
    "slowL": "Speak slowly",
    "openPanel": "Open as side panel",
    "anything": "Anything else?",
    "s1": "Search this site",
    "s2": "Find the contact page",
    "s3": "Log in",
    "s4": "Go to the home page",
    "listening": "Listening… speak now",
    "micOff": "Voice typing isn't available here — please type.",
    "reading": "Reading the page…",
    "explainEmpty": "This page has very little text to explain.",
    "stopped": "Stopped. What would you like to do?",
    "celebrate": "Done",
    "label": "What do you want to do on this page?",
    "go": "Go",
    "stop": "Stop",
    "thinking": "Thinking…",
    "done": "All done!",
    "which": "I see a few options. Click the right one.",
    "fail": "Sorry, I couldn't work that out.",
    "notConfigured": "AI help isn't set up yet.",
    "onDevice": "On your computer",
    "cloud": "Cloud",
    "remembered": "Remembered",
    "noPage": "Open a normal web page first.",
    "again": "Repeat",
    "sound": "Sound",
    "safe": "🛡️ Is this page safe?",
    "form": "📝 Explain this form",
    "checking": "Checking this page…",
    "safeTitle": "Looks safe",
    "carefulTitle": "Be careful",
    "dangerTitle": "This may be a scam",
    "carefulLocal": "Be careful: never share this with anyone who calls or messages you.",
    "dangerLocal": "This page talks about {x} in a pushy way. Real banks and companies never ask for this.",
    "dangerBrand": "This page says {x}, but the website is {y}. It may be a fake website.",
    "dangerCard": "This website asks for your card number and CVV, and Guido doesn't recognise it.",
    "dangerOtp": "This website ({y}) asks for an OTP. Only type an OTP on your own bank's real website.",
    "dangerDo": "Do not type anything. Close this page and ask a family member.",
    "unknown": "I couldn't check this page. Never type an OTP, PIN or card details on a page you don't trust.",
    "noFields": "I don't see a form on this page.",
    "formTitle": "This form asks for:",
    "family": "Family",
    "familyHelp": "Type the 6-digit code from Guido on your phone (Settings → Connect a family member).",
    "link": "Connect",
    "linked": "Connected: your family can see your tasks (not your screen).",
    "unlink": "Disconnect",
    "codeBad": "Please type the 6 numbers from the phone.",
    "codeExpired": "That code didn't work or has expired. Make a new one on the phone.",
    "familyFailed": "Couldn't connect right now.",
  },
  // MACHINE-TRANSLATED — please have a native speaker check.
  "hi-IN": {
    "lost": "वह बटन नहीं मिला। “मैंने कर दिया” या रोकें दबाएँ।",
    "stepOf": "/",
    "clarifyHint": "अपना जवाब लिखें",
    "planning": "कदम तय कर रहा हूँ…",
    "recentL": "हाल में:",
    "stepWord": "चरण",
    "hello": "इस पेज पर आप क्या करना चाहते हैं?",
    "placeholder": "जैसे: संपर्क पेज ढूँढो",
    "goBtn": "चलें",
    "safeShort": "क्या यह पेज सुरक्षित है?",
    "formShort": "यह फ़ॉर्म समझाओ",
    "explainShort": "यह पेज समझाओ",
    "did": "मैंने कर दिया",
    "settings": "सेटिंग्स",
    "soundL": "आवाज़",
    "slowL": "धीरे बोलो",
    "openPanel": "साइड पैनल में खोलें",
    "anything": "और कुछ?",
    "s1": "इस साइट पर खोजें",
    "s2": "संपर्क पेज ढूँढो",
    "s3": "लॉग इन करें",
    "s4": "होम पेज पर जाएँ",
    "listening": "सुन रहा हूँ… अब बोलिए",
    "micOff": "यहाँ बोलकर लिखना उपलब्ध नहीं है — कृपया लिखें।",
    "reading": "पेज पढ़ रहा हूँ…",
    "explainEmpty": "इस पेज पर समझाने लायक ज़्यादा लिखा नहीं है।",
    "stopped": "रोक दिया। आप क्या करना चाहते हैं?",
    "celebrate": "हो गया",
    "label": "इस पेज पर आप क्या करना चाहते हैं?",
    "go": "चलें",
    "stop": "रोकें",
    "thinking": "सोच रहा हूँ…",
    "done": "हो गया!",
    "which": "मुझे कुछ विकल्प दिख रहे हैं। सही वाले पर क्लिक करें।",
    "fail": "माफ़ कीजिए, समझ नहीं पाया।",
    "notConfigured": "AI मदद अभी सेट नहीं है।",
    "onDevice": "आपके कंप्यूटर पर",
    "cloud": "क्लाउड",
    "remembered": "याद है",
    "noPage": "पहले कोई सामान्य वेब पेज खोलें।",
    "again": "फिर बोलो",
    "sound": "आवाज़",
    "safe": "🛡️ क्या यह पेज सुरक्षित है?",
    "form": "📝 यह फ़ॉर्म समझाओ",
    "checking": "यह पेज जाँच रहा हूँ…",
    "safeTitle": "सुरक्षित लगता है",
    "carefulTitle": "सावधान रहें",
    "dangerTitle": "यह धोखा हो सकता है",
    "carefulLocal": "सावधान रहें: जो भी आपको फ़ोन या मैसेज करे, उसके साथ यह कभी साझा न करें।",
    "dangerLocal": "यह पेज {x} के लिए दबाव डाल रहा है। असली बैंक और कंपनियाँ यह कभी नहीं माँगतीं।",
    "dangerBrand": "यह पेज {x} का नाम लेता है, पर वेबसाइट {y} है। यह नकली वेबसाइट हो सकती है।",
    "dangerCard": "यह वेबसाइट आपका कार्ड नंबर और CVV माँग रही है, और गाइडो इसे नहीं पहचानता।",
    "dangerOtp": "यह वेबसाइट ({y}) OTP माँग रही है। OTP सिर्फ़ अपने बैंक की असली वेबसाइट पर लिखें।",
    "dangerDo": "कुछ भी न लिखें। यह पेज बंद करें और परिवार के किसी सदस्य से पूछें।",
    "unknown": "मैं यह पेज जाँच नहीं पाया। जिस पेज पर भरोसा न हो, वहाँ OTP, PIN या कार्ड की जानकारी कभी न लिखें।",
    "noFields": "इस पेज पर मुझे कोई फ़ॉर्म नहीं दिख रहा।",
    "formTitle": "यह फ़ॉर्म माँग रहा है:",
    "family": "परिवार",
    "familyHelp": "अपने फ़ोन पर गाइडो का 6 अंकों वाला कोड लिखें (सेटिंग्स → परिवार के सदस्य को जोड़ें)।",
    "link": "जोड़ें",
    "linked": "जुड़ गया: आपका परिवार आपके काम देख सकता है (आपकी स्क्रीन नहीं)।",
    "unlink": "हटाएँ",
    "codeBad": "कृपया फ़ोन वाले 6 अंक लिखें।",
    "codeExpired": "यह कोड नहीं चला या पुराना हो गया। फ़ोन पर नया कोड बनाएँ।",
    "familyFailed": "अभी जुड़ नहीं पाए।",
  },
  // MACHINE-TRANSLATED — please have a native speaker check.
  "pa-IN": {
    "lost": "ਉਹ ਬਟਨ ਨਹੀਂ ਮਿਲਿਆ। “ਮੈਂ ਕਰ ਦਿੱਤਾ” ਜਾਂ ਰੋਕੋ ਦਬਾਓ।",
    "stepOf": "/",
    "clarifyHint": "ਆਪਣਾ ਜਵਾਬ ਲਿਖੋ",
    "planning": "ਕਦਮ ਤੈਅ ਕਰ ਰਿਹਾ ਹਾਂ…",
    "recentL": "ਹਾਲ ਵਿੱਚ:",
    "stepWord": "ਕਦਮ",
    "hello": "ਇਸ ਪੰਨੇ ਉੱਤੇ ਤੁਸੀਂ ਕੀ ਕਰਨਾ ਚਾਹੁੰਦੇ ਹੋ?",
    "placeholder": "ਜਿਵੇਂ: ਸੰਪਰਕ ਪੰਨਾ ਲੱਭੋ",
    "goBtn": "ਚੱਲੋ",
    "safeShort": "ਕੀ ਇਹ ਪੰਨਾ ਸੁਰੱਖਿਅਤ ਹੈ?",
    "formShort": "ਇਹ ਫ਼ਾਰਮ ਸਮਝਾਓ",
    "explainShort": "ਇਹ ਪੰਨਾ ਸਮਝਾਓ",
    "did": "ਮੈਂ ਕਰ ਦਿੱਤਾ",
    "settings": "ਸੈਟਿੰਗਾਂ",
    "soundL": "ਆਵਾਜ਼",
    "slowL": "ਹੌਲੀ ਬੋਲੋ",
    "openPanel": "ਸਾਈਡ ਪੈਨਲ ਵਿੱਚ ਖੋਲ੍ਹੋ",
    "anything": "ਹੋਰ ਕੁਝ?",
    "s1": "ਇਸ ਸਾਈਟ ਉੱਤੇ ਖੋਜੋ",
    "s2": "ਸੰਪਰਕ ਪੰਨਾ ਲੱਭੋ",
    "s3": "ਲੌਗ ਇਨ ਕਰੋ",
    "s4": "ਹੋਮ ਪੰਨੇ ਉੱਤੇ ਜਾਓ",
    "listening": "ਸੁਣ ਰਿਹਾ ਹਾਂ… ਹੁਣ ਬੋਲੋ",
    "micOff": "ਇੱਥੇ ਬੋਲ ਕੇ ਲਿਖਣਾ ਉਪਲਬਧ ਨਹੀਂ — ਕਿਰਪਾ ਕਰਕੇ ਲਿਖੋ।",
    "reading": "ਪੰਨਾ ਪੜ੍ਹ ਰਿਹਾ ਹਾਂ…",
    "explainEmpty": "ਇਸ ਪੰਨੇ ਉੱਤੇ ਸਮਝਾਉਣ ਲਈ ਜ਼ਿਆਦਾ ਲਿਖਿਆ ਨਹੀਂ।",
    "stopped": "ਰੋਕ ਦਿੱਤਾ। ਤੁਸੀਂ ਕੀ ਕਰਨਾ ਚਾਹੁੰਦੇ ਹੋ?",
    "celebrate": "ਹੋ ਗਿਆ",
    "label": "ਇਸ ਪੰਨੇ ਉੱਤੇ ਤੁਸੀਂ ਕੀ ਕਰਨਾ ਚਾਹੁੰਦੇ ਹੋ?",
    "go": "ਚੱਲੋ",
    "stop": "ਰੋਕੋ",
    "thinking": "ਸੋਚ ਰਿਹਾ ਹਾਂ…",
    "done": "ਹੋ ਗਿਆ!",
    "which": "ਮੈਨੂੰ ਕੁਝ ਵਿਕਲਪ ਦਿਖ ਰਹੇ ਹਨ। ਸਹੀ ਵਾਲੇ ਉੱਤੇ ਕਲਿੱਕ ਕਰੋ।",
    "fail": "ਮਾਫ਼ ਕਰਨਾ, ਸਮਝ ਨਹੀਂ ਆਇਆ।",
    "notConfigured": "AI ਮਦਦ ਹਾਲੇ ਸੈੱਟ ਨਹੀਂ ਹੈ।",
    "onDevice": "ਤੁਹਾਡੇ ਕੰਪਿਊਟਰ ਉੱਤੇ",
    "cloud": "ਕਲਾਊਡ",
    "remembered": "ਯਾਦ ਹੈ",
    "noPage": "ਪਹਿਲਾਂ ਕੋਈ ਆਮ ਵੈੱਬ ਪੰਨਾ ਖੋਲ੍ਹੋ।",
    "again": "ਫਿਰ ਬੋਲੋ",
    "sound": "ਆਵਾਜ਼",
    "safe": "🛡️ ਕੀ ਇਹ ਪੰਨਾ ਸੁਰੱਖਿਅਤ ਹੈ?",
    "form": "📝 ਇਹ ਫ਼ਾਰਮ ਸਮਝਾਓ",
    "checking": "ਇਹ ਪੰਨਾ ਜਾਂਚ ਰਿਹਾ ਹਾਂ…",
    "safeTitle": "ਸੁਰੱਖਿਅਤ ਲੱਗਦਾ ਹੈ",
    "carefulTitle": "ਸਾਵਧਾਨ ਰਹੋ",
    "dangerTitle": "ਇਹ ਧੋਖਾ ਹੋ ਸਕਦਾ ਹੈ",
    "carefulLocal": "ਸਾਵਧਾਨ ਰਹੋ: ਜੋ ਵੀ ਤੁਹਾਨੂੰ ਫ਼ੋਨ ਜਾਂ ਮੈਸੇਜ ਕਰੇ, ਉਸ ਨਾਲ ਇਹ ਕਦੇ ਸਾਂਝਾ ਨਾ ਕਰੋ।",
    "dangerLocal": "ਇਹ ਪੰਨਾ {x} ਲਈ ਦਬਾਅ ਪਾ ਰਿਹਾ ਹੈ। ਅਸਲੀ ਬੈਂਕ ਅਤੇ ਕੰਪਨੀਆਂ ਇਹ ਕਦੇ ਨਹੀਂ ਮੰਗਦੀਆਂ।",
    "dangerBrand": "ਇਹ ਪੰਨਾ {x} ਦਾ ਨਾਂ ਲੈਂਦਾ ਹੈ, ਪਰ ਵੈੱਬਸਾਈਟ {y} ਹੈ। ਇਹ ਨਕਲੀ ਵੈੱਬਸਾਈਟ ਹੋ ਸਕਦੀ ਹੈ।",
    "dangerCard": "ਇਹ ਵੈੱਬਸਾਈਟ ਤੁਹਾਡਾ ਕਾਰਡ ਨੰਬਰ ਅਤੇ CVV ਮੰਗ ਰਹੀ ਹੈ, ਅਤੇ ਗਾਈਡੋ ਇਸ ਨੂੰ ਨਹੀਂ ਪਛਾਣਦਾ।",
    "dangerOtp": "ਇਹ ਵੈੱਬਸਾਈਟ ({y}) OTP ਮੰਗ ਰਹੀ ਹੈ। OTP ਸਿਰਫ਼ ਆਪਣੇ ਬੈਂਕ ਦੀ ਅਸਲੀ ਵੈੱਬਸਾਈਟ ਉੱਤੇ ਲਿਖੋ।",
    "dangerDo": "ਕੁਝ ਵੀ ਨਾ ਲਿਖੋ। ਇਹ ਪੰਨਾ ਬੰਦ ਕਰੋ ਅਤੇ ਪਰਿਵਾਰ ਦੇ ਕਿਸੇ ਜੀਅ ਨੂੰ ਪੁੱਛੋ।",
    "unknown": "ਮੈਂ ਇਹ ਪੰਨਾ ਜਾਂਚ ਨਹੀਂ ਸਕਿਆ। ਜਿਸ ਪੰਨੇ ਤੇ ਭਰੋਸਾ ਨਾ ਹੋਵੇ, ਉੱਥੇ OTP, PIN ਜਾਂ ਕਾਰਡ ਦੀ ਜਾਣਕਾਰੀ ਕਦੇ ਨਾ ਲਿਖੋ।",
    "noFields": "ਮੈਨੂੰ ਇਸ ਪੰਨੇ ਉੱਤੇ ਕੋਈ ਫ਼ਾਰਮ ਨਹੀਂ ਦਿਸਦਾ।",
    "formTitle": "ਇਹ ਫ਼ਾਰਮ ਮੰਗ ਰਿਹਾ ਹੈ:",
    "family": "ਪਰਿਵਾਰ",
    "familyHelp": "ਆਪਣੇ ਫ਼ੋਨ ਉੱਤੇ ਗਾਈਡੋ ਦਾ 6 ਅੰਕਾਂ ਵਾਲਾ ਕੋਡ ਲਿਖੋ (ਸੈਟਿੰਗਾਂ → ਪਰਿਵਾਰ ਦੇ ਜੀਅ ਨੂੰ ਜੋੜੋ)।",
    "link": "ਜੋੜੋ",
    "linked": "ਜੁੜ ਗਿਆ: ਤੁਹਾਡਾ ਪਰਿਵਾਰ ਤੁਹਾਡੇ ਕੰਮ ਵੇਖ ਸਕਦਾ ਹੈ (ਤੁਹਾਡੀ ਸਕ੍ਰੀਨ ਨਹੀਂ)।",
    "unlink": "ਹਟਾਓ",
    "codeBad": "ਕਿਰਪਾ ਕਰਕੇ ਫ਼ੋਨ ਵਾਲੇ 6 ਅੰਕ ਲਿਖੋ।",
    "codeExpired": "ਇਹ ਕੋਡ ਨਹੀਂ ਚੱਲਿਆ ਜਾਂ ਪੁਰਾਣਾ ਹੋ ਗਿਆ। ਫ਼ੋਨ ਉੱਤੇ ਨਵਾਂ ਕੋਡ ਬਣਾਓ।",
    "familyFailed": "ਹੁਣੇ ਜੁੜ ਨਹੀਂ ਸਕੇ।",
  },
};
