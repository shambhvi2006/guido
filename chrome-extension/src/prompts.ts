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
  return els
    .map((e) => `${e.n}. [${e.field ? `text box, ${e.field}` : e.role || e.tag}] ${e.label || "(no label)"}`)
    .join("\n");
}

export function nextStepPrompt(task: string, title: string, url: string, els: PageElement[], done: string[], lang: Lang): string {
  return `You guide an elderly first-time computer user through ONE task on a web page, one small step at a time.
Task: "${task}"
Page: "${title}" (${url})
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

/** Key for "Which one?" memory: site + step text, normalized. */
export function pickKey(url: string, instruction: string): string {
  let host = "";
  try { host = new URL(url).hostname.replace(/^www\./, ""); } catch { /* keep empty */ }
  return host + "|" + instruction.toLowerCase().replace(/\s+/g, " ").trim();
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
    "label": "What do you want to do on this page?",
    "go": "Go",
    "stop": "Stop",
    "thinking": "Thinking…",
    "done": "All done!",
    "which": "I see a few options. Click the right one.",
    "fail": "Sorry, I couldn't work that out.",
    "notConfigured": "AI help isn't set up yet.",
    "onDevice": "🔒 On your computer",
    "cloud": "☁️ Cloud help",
    "remembered": "⚡ Remembered",
    "noPage": "Open a normal web page first.",
    "again": "🔁 Say it again",
    "sound": "Sound",
    "safe": "🛡️ Is this page safe?",
    "form": "📝 Explain this form",
    "checking": "Checking this page…",
    "safeTitle": "✅ Looks safe",
    "carefulTitle": "⚠️ Be careful",
    "dangerTitle": "⛔ Danger — this may be a scam",
    "carefulLocal": "Be careful: never share this with anyone who calls or messages you.",
    "dangerLocal": "This page talks about {x} in a pushy way. Real banks and companies never ask for this.",
    "dangerBrand": "This page says {x}, but the website is {y}. It may be a fake website.",
    "dangerCard": "This website asks for your card number and CVV, and Guido doesn't recognise it.",
    "dangerOtp": "This website ({y}) asks for an OTP. Only type an OTP on your own bank's real website.",
    "dangerDo": "Do not type anything. Close this page and ask a family member.",
    "unknown": "I couldn't check this page. Never type an OTP, PIN or card details on a page you don't trust.",
    "noFields": "I don't see a form on this page.",
    "formTitle": "This form asks for:",
    "family": "👪 Family",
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
    "label": "इस पेज पर आप क्या करना चाहते हैं?",
    "go": "चलें",
    "stop": "रोकें",
    "thinking": "सोच रहा हूँ…",
    "done": "हो गया!",
    "which": "मुझे कुछ विकल्प दिख रहे हैं। सही वाले पर क्लिक करें।",
    "fail": "माफ़ कीजिए, समझ नहीं पाया।",
    "notConfigured": "AI मदद अभी सेट नहीं है।",
    "onDevice": "🔒 आपके कंप्यूटर पर",
    "cloud": "☁️ क्लाउड मदद",
    "remembered": "⚡ याद है",
    "noPage": "पहले कोई सामान्य वेब पेज खोलें।",
    "again": "🔁 फिर से बोलो",
    "sound": "आवाज़",
    "safe": "🛡️ क्या यह पेज सुरक्षित है?",
    "form": "📝 यह फ़ॉर्म समझाओ",
    "checking": "यह पेज जाँच रहा हूँ…",
    "safeTitle": "✅ सुरक्षित लगता है",
    "carefulTitle": "⚠️ सावधान रहें",
    "dangerTitle": "⛔ खतरा — यह धोखा हो सकता है",
    "carefulLocal": "सावधान रहें: जो भी आपको फ़ोन या मैसेज करे, उसके साथ यह कभी साझा न करें।",
    "dangerLocal": "यह पेज {x} के लिए दबाव डाल रहा है। असली बैंक और कंपनियाँ यह कभी नहीं माँगतीं।",
    "dangerBrand": "यह पेज {x} का नाम लेता है, पर वेबसाइट {y} है। यह नकली वेबसाइट हो सकती है।",
    "dangerCard": "यह वेबसाइट आपका कार्ड नंबर और CVV माँग रही है, और गाइडो इसे नहीं पहचानता।",
    "dangerOtp": "यह वेबसाइट ({y}) OTP माँग रही है। OTP सिर्फ़ अपने बैंक की असली वेबसाइट पर लिखें।",
    "dangerDo": "कुछ भी न लिखें। यह पेज बंद करें और परिवार के किसी सदस्य से पूछें।",
    "unknown": "मैं यह पेज जाँच नहीं पाया। जिस पेज पर भरोसा न हो, वहाँ OTP, PIN या कार्ड की जानकारी कभी न लिखें।",
    "noFields": "इस पेज पर मुझे कोई फ़ॉर्म नहीं दिख रहा।",
    "formTitle": "यह फ़ॉर्म माँग रहा है:",
    "family": "👪 परिवार",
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
    "label": "ਇਸ ਪੰਨੇ ਉੱਤੇ ਤੁਸੀਂ ਕੀ ਕਰਨਾ ਚਾਹੁੰਦੇ ਹੋ?",
    "go": "ਚੱਲੋ",
    "stop": "ਰੋਕੋ",
    "thinking": "ਸੋਚ ਰਿਹਾ ਹਾਂ…",
    "done": "ਹੋ ਗਿਆ!",
    "which": "ਮੈਨੂੰ ਕੁਝ ਵਿਕਲਪ ਦਿਖ ਰਹੇ ਹਨ। ਸਹੀ ਵਾਲੇ ਉੱਤੇ ਕਲਿੱਕ ਕਰੋ।",
    "fail": "ਮਾਫ਼ ਕਰਨਾ, ਸਮਝ ਨਹੀਂ ਆਇਆ।",
    "notConfigured": "AI ਮਦਦ ਹਾਲੇ ਸੈੱਟ ਨਹੀਂ ਹੈ।",
    "onDevice": "🔒 ਤੁਹਾਡੇ ਕੰਪਿਊਟਰ ਉੱਤੇ",
    "cloud": "☁️ ਕਲਾਊਡ ਮਦਦ",
    "remembered": "⚡ ਯਾਦ ਹੈ",
    "noPage": "ਪਹਿਲਾਂ ਕੋਈ ਆਮ ਵੈੱਬ ਪੰਨਾ ਖੋਲ੍ਹੋ।",
    "again": "🔁 ਫਿਰ ਬੋਲੋ",
    "sound": "ਆਵਾਜ਼",
    "safe": "🛡️ ਕੀ ਇਹ ਪੰਨਾ ਸੁਰੱਖਿਅਤ ਹੈ?",
    "form": "📝 ਇਹ ਫ਼ਾਰਮ ਸਮਝਾਓ",
    "checking": "ਇਹ ਪੰਨਾ ਜਾਂਚ ਰਿਹਾ ਹਾਂ…",
    "safeTitle": "✅ ਸੁਰੱਖਿਅਤ ਲੱਗਦਾ ਹੈ",
    "carefulTitle": "⚠️ ਸਾਵਧਾਨ ਰਹੋ",
    "dangerTitle": "⛔ ਖ਼ਤਰਾ — ਇਹ ਧੋਖਾ ਹੋ ਸਕਦਾ ਹੈ",
    "carefulLocal": "ਸਾਵਧਾਨ ਰਹੋ: ਜੋ ਵੀ ਤੁਹਾਨੂੰ ਫ਼ੋਨ ਜਾਂ ਮੈਸੇਜ ਕਰੇ, ਉਸ ਨਾਲ ਇਹ ਕਦੇ ਸਾਂਝਾ ਨਾ ਕਰੋ।",
    "dangerLocal": "ਇਹ ਪੰਨਾ {x} ਲਈ ਦਬਾਅ ਪਾ ਰਿਹਾ ਹੈ। ਅਸਲੀ ਬੈਂਕ ਅਤੇ ਕੰਪਨੀਆਂ ਇਹ ਕਦੇ ਨਹੀਂ ਮੰਗਦੀਆਂ।",
    "dangerBrand": "ਇਹ ਪੰਨਾ {x} ਦਾ ਨਾਂ ਲੈਂਦਾ ਹੈ, ਪਰ ਵੈੱਬਸਾਈਟ {y} ਹੈ। ਇਹ ਨਕਲੀ ਵੈੱਬਸਾਈਟ ਹੋ ਸਕਦੀ ਹੈ।",
    "dangerCard": "ਇਹ ਵੈੱਬਸਾਈਟ ਤੁਹਾਡਾ ਕਾਰਡ ਨੰਬਰ ਅਤੇ CVV ਮੰਗ ਰਹੀ ਹੈ, ਅਤੇ ਗਾਈਡੋ ਇਸ ਨੂੰ ਨਹੀਂ ਪਛਾਣਦਾ।",
    "dangerOtp": "ਇਹ ਵੈੱਬਸਾਈਟ ({y}) OTP ਮੰਗ ਰਹੀ ਹੈ। OTP ਸਿਰਫ਼ ਆਪਣੇ ਬੈਂਕ ਦੀ ਅਸਲੀ ਵੈੱਬਸਾਈਟ ਉੱਤੇ ਲਿਖੋ।",
    "dangerDo": "ਕੁਝ ਵੀ ਨਾ ਲਿਖੋ। ਇਹ ਪੰਨਾ ਬੰਦ ਕਰੋ ਅਤੇ ਪਰਿਵਾਰ ਦੇ ਕਿਸੇ ਜੀਅ ਨੂੰ ਪੁੱਛੋ।",
    "unknown": "ਮੈਂ ਇਹ ਪੰਨਾ ਜਾਂਚ ਨਹੀਂ ਸਕਿਆ। ਜਿਸ ਪੰਨੇ ਤੇ ਭਰੋਸਾ ਨਾ ਹੋਵੇ, ਉੱਥੇ OTP, PIN ਜਾਂ ਕਾਰਡ ਦੀ ਜਾਣਕਾਰੀ ਕਦੇ ਨਾ ਲਿਖੋ।",
    "noFields": "ਮੈਨੂੰ ਇਸ ਪੰਨੇ ਉੱਤੇ ਕੋਈ ਫ਼ਾਰਮ ਨਹੀਂ ਦਿਸਦਾ।",
    "formTitle": "ਇਹ ਫ਼ਾਰਮ ਮੰਗ ਰਿਹਾ ਹੈ:",
    "family": "👪 ਪਰਿਵਾਰ",
    "familyHelp": "ਆਪਣੇ ਫ਼ੋਨ ਉੱਤੇ ਗਾਈਡੋ ਦਾ 6 ਅੰਕਾਂ ਵਾਲਾ ਕੋਡ ਲਿਖੋ (ਸੈਟਿੰਗਾਂ → ਪਰਿਵਾਰ ਦੇ ਜੀਅ ਨੂੰ ਜੋੜੋ)।",
    "link": "ਜੋੜੋ",
    "linked": "ਜੁੜ ਗਿਆ: ਤੁਹਾਡਾ ਪਰਿਵਾਰ ਤੁਹਾਡੇ ਕੰਮ ਵੇਖ ਸਕਦਾ ਹੈ (ਤੁਹਾਡੀ ਸਕ੍ਰੀਨ ਨਹੀਂ)।",
    "unlink": "ਹਟਾਓ",
    "codeBad": "ਕਿਰਪਾ ਕਰਕੇ ਫ਼ੋਨ ਵਾਲੇ 6 ਅੰਕ ਲਿਖੋ।",
    "codeExpired": "ਇਹ ਕੋਡ ਨਹੀਂ ਚੱਲਿਆ ਜਾਂ ਪੁਰਾਣਾ ਹੋ ਗਿਆ। ਫ਼ੋਨ ਉੱਤੇ ਨਵਾਂ ਕੋਡ ਬਣਾਓ।",
    "familyFailed": "ਹੁਣੇ ਜੁੜ ਨਹੀਂ ਸਕੇ।",
  },
};
