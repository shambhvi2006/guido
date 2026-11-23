// Prompt building + reply parsing for the Chrome side panel (no Firebase here).
import type { PageElement } from "./messages";

export type Lang = "en-IN" | "hi-IN" | "pa-IN";

export function languageRule(lang: Lang): string {
  if (lang === "hi-IN") return "Write the instruction in simple Hindi (Devanagari script).";
  if (lang === "pa-IN") return "Write the instruction in simple Punjabi (Gurmukhi script).";
  return "Write the instruction in simple English.";
}

export function elementList(els: PageElement[]): string {
  return els
    .map((e) => `${e.n}. [${e.role || e.tag}] ${e.label || "(no label)"}`)
    .join("\n");
}

export function nextStepPrompt(task: string, title: string, url: string, els: PageElement[], done: string[], lang: Lang): string {
  return `You help an elderly first-time computer user do one task on a web page, one click at a time.
Task: "${task}"
Page: "${title}" (${url})
Steps already done: ${done.length ? done.map((d, i) => `${i + 1}) ${d}`).join("; ") : "none"}

Numbered clickable elements visible now:
${elementList(els)}

Which ONE element should the user click next? ${languageRule(lang)} Keep it under 12 words.
If two or three elements look equally right, list them in "choices" instead of guessing.
If the task is already finished, use number 0.
Answer ONLY with JSON: {"number": <n or 0>, "choices": [<n>, ...], "instruction": "..."}`;
}

export interface NextStep {
  number: number; // 0 = task done
  choices: number[];
  instruction: string;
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
    return { number, choices: choices.length >= 2 ? choices.slice(0, 4) : [], instruction: String(o.instruction ?? "") };
  } catch {
    return null;
  }
}

export const UI: Record<Lang, Record<string, string>> = {
  "en-IN": { label: "What do you want to do on this page?", go: "Go", stop: "Stop", thinking: "Thinking…", done: "All done!", which: "I see a few options. Click the right one.", fail: "Sorry, I couldn't work that out.", notConfigured: "AI help isn't set up yet.", onDevice: "🔒 On your computer", cloud: "☁️ Cloud help", noPage: "Open a normal web page first." },
  // MACHINE-TRANSLATED — please have a native speaker check.
  "hi-IN": { label: "इस पेज पर आप क्या करना चाहते हैं?", go: "चलें", stop: "रोकें", thinking: "सोच रहा हूँ…", done: "हो गया!", which: "मुझे कुछ विकल्प दिख रहे हैं। सही वाले पर क्लिक करें।", fail: "माफ़ कीजिए, समझ नहीं पाया।", notConfigured: "AI मदद अभी सेट नहीं है।", onDevice: "🔒 आपके कंप्यूटर पर", cloud: "☁️ क्लाउड मदद", noPage: "पहले कोई सामान्य वेब पेज खोलें।" },
  // MACHINE-TRANSLATED — please have a native speaker check.
  "pa-IN": { label: "ਇਸ ਪੰਨੇ ਉੱਤੇ ਤੁਸੀਂ ਕੀ ਕਰਨਾ ਚਾਹੁੰਦੇ ਹੋ?", go: "ਚੱਲੋ", stop: "ਰੋਕੋ", thinking: "ਸੋਚ ਰਿਹਾ ਹਾਂ…", done: "ਹੋ ਗਿਆ!", which: "ਮੈਨੂੰ ਕੁਝ ਵਿਕਲਪ ਦਿਖ ਰਹੇ ਹਨ। ਸਹੀ ਵਾਲੇ ਉੱਤੇ ਕਲਿੱਕ ਕਰੋ।", fail: "ਮਾਫ਼ ਕਰਨਾ, ਸਮਝ ਨਹੀਂ ਆਇਆ।", notConfigured: "AI ਮਦਦ ਹਾਲੇ ਸੈੱਟ ਨਹੀਂ ਹੈ।", onDevice: "🔒 ਤੁਹਾਡੇ ਕੰਪਿਊਟਰ ਉੱਤੇ", cloud: "☁️ ਕਲਾਊਡ ਮਦਦ", noPage: "ਪਹਿਲਾਂ ਕੋਈ ਆਮ ਵੈੱਬ ਪੰਨਾ ਖੋਲ੍ਹੋ।" },
};
