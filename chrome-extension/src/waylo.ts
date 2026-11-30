// Waylo backend client for the Chrome extension.
//
// The extension plans with the SAME brain as the Waylo Mac app: POST /plan with
// platform "macos" and a live "screen snapshot" of the page (title, URL and the
// numbered list of visible controls). The backend is web-aware — it reads the
// "Current web page:" line and starts the plan from where the user already is.
// Each step is then found on the page locally (matcher.ts), with no more AI calls.
//
// Privacy: only the task, the page title/URL and the visible control LABELS are
// sent. Never typed values, never passwords, never screenshots.
import type { PageElement } from "./messages";
import type { PlanStep } from "./prompts";

export const DEFAULT_BACKEND = "http://13.234.152.35:3000";
const PLAN_TIMEOUT_MS = 45_000;
const QA_TIMEOUT_MS = 30_000;

/** A Waylo desktop plan step, as returned by POST /plan (platform macos). */
export interface WayloStep {
  index?: number;
  action?: string; // click | type | key | info
  instruction?: string;
  targetLabel?: string;
  accessibleName?: string;
  elementDescription?: string;
  findDescription?: string;
  controlKind?: string;
  awaitURL?: string;
  key?: string | null;
}

export interface WayloPlanResponse {
  steps?: WayloStep[];
  app?: string;
  clarify?: string;
  question?: string;
  cached?: boolean;
  degraded?: boolean;
  code?: string;
  error?: string;
  details?: string;
}

export type FailCode = "quota" | "network" | "server" | "empty" | "mismatch" | "limit";
export class WayloError extends Error {
  constructor(public code: FailCode, message: string) { super(message); }
}

export interface PlanResult { steps: PlanStep[]; clarify: string; cached: boolean; degraded: boolean }

// ── Screen snapshot ──────────────────────────────────────────────────────

function kindWord(e: PageElement): string {
  if (e.field) return "text field";
  const r = (e.role || e.tag || "").toLowerCase();
  if (r === "a" || r === "link") return "link";
  if (r === "select" || r === "combobox" || r === "listbox") return "pop-up menu";
  if (r === "checkbox" || r === "radio" || r === "switch") return r;
  if (r === "tab") return "tab";
  return "button";
}

/** The page as a Waylo "screen snapshot" (same shape the Mac app sends). Capped like the server cap. */
export function screenContext(title: string, url: string, els: PageElement[], max = 2400): string {
  const head = `Frontmost app: Google Chrome\nWindow: ${title}\nCurrent web page: ${url}\nVisible elements on the page:`;
  const lines: string[] = [];
  let used = head.length;
  const seen = new Set<string>();
  for (const e of els) {
    const label = (e.label || "").replace(/\s+/g, " ").trim().slice(0, 60);
    if (!label) continue;
    const line = `- ${kindWord(e)} "${label}"${e.field ? ` (${e.field})` : ""}`;
    if (seen.has(line)) continue;
    if (used + line.length + 1 > max) break;
    seen.add(line);
    lines.push(line);
    used += line.length + 1;
  }
  return `${head}\n${lines.join("\n")}`;
}

// ── Plan mapping: Waylo desktop steps → page steps ────────────────────────

/** Steps that only make sense on the Mac desktop, not inside a web page. */
const DESKTOP_ONLY = /\b(dock|spotlight|finder|launchpad|menu bar|command\s*\+\s*space|cmd\s*\+\s*space)\b/i;
const OPEN_BROWSER = /\b(open|launch|start|click)\b.*\b(google chrome|chrome|safari|firefox|browser)\b/i;

/** The text a "type" step wants typed: the first quoted phrase, else after "type". */
export function typedText(instruction: string): string {
  const q = instruction.match(/[“"']([^“”"']{1,120})[”"']/);
  if (q) return q[1].trim();
  const m = instruction.match(/\btype\s+(?:in\s+)?(.+?)(?:\s+(?:in|into)\s+the\b|[.!]|$)/i);
  return m ? m[1].trim() : "";
}

function kindOf(s: WayloStep, fallback: PlanStep["controlKind"]): PlanStep["controlKind"] {
  const k = (s.controlKind || "").toLowerCase();
  if (/field|text|search|input|combo/.test(k)) return "field";
  if (/link/.test(k)) return "link";
  if (/tab/.test(k)) return "tab";
  if (/check|switch|toggle|radio/.test(k)) return "checkbox";
  if (/slider/.test(k)) return "slider";
  if (/button/.test(k)) return "button";
  return fallback;
}

/**
 * Convert a Waylo plan into page steps:
 * - "click a text field" + "type X" → ONE typing step on that field (the page dot sits on the field)
 * - a "type" step with no field before it → typing step on the most likely text box
 * - "key" (Press Return) and "info"/navigation steps → instruction-only steps (target ""),
 *   which advance when the page changes or the user says "I did it"
 * - Mac-only steps (Dock, Spotlight, "open Chrome") are dropped: the user is already in the browser.
 */
export function toPageSteps(steps: WayloStep[]): PlanStep[] {
  const out: PlanStep[] = [];
  for (const s of steps) {
    const instruction = (s.instruction || "").trim();
    if (!instruction) continue;
    const action = (s.action || "click").toLowerCase();
    const label = (s.targetLabel || s.accessibleName || "").trim();
    if (DESKTOP_ONLY.test(`${instruction} ${label}`)) continue;
    if (out.length === 0 && OPEN_BROWSER.test(instruction) && !s.awaitURL) continue;

    if (action === "type") {
      const text = typedText(instruction);
      const prev = out[out.length - 1];
      if (prev && prev.action === "click" && prev.controlKind === "field" && prev.target) {
        // Merge with the click that focused the field.
        const where = /\b(in|into)\b/i.test(instruction) ? instruction : `${instruction.replace(/[.!]\s*$/, "")} in the “${prev.target.slice(0, 40)}” box.`;
        out[out.length - 1] = { ...prev, action: "type", text, instruction: where };
      } else {
        const hint = label || (s.elementDescription || s.findDescription || "").replace(/^the\s+/i, "") || "search";
        out.push({ instruction, target: hint, controlKind: "field", action: "type", text });
      }
      continue;
    }
    if (action === "key" || action === "info" || !label) {
      out.push({ instruction, target: "", controlKind: "other", action: "click", text: "", awaitURL: (s.awaitURL || "").trim() });
      continue;
    }
    out.push({ instruction, target: label, controlKind: kindOf(s, "button"), action: "click", text: "" });
  }
  // A closing "info" step that only describes the result ("Here are the nearby hospitals")
  // has nothing to do: drop it so the task finishes on its own instead of waiting for "I did it".
  while (out.length > 1) {
    const last = out[out.length - 1];
    const src = steps.filter((s) => (s.instruction || "").trim() === last.instruction).pop();
    if (last.target || last.awaitURL || (src?.action || "").toLowerCase() !== "info") break;
    out.pop();
  }
  return out;
}

// ── Polarity guard (ported from the Mac prototype) ───────────────────────
// Under quota pressure the backend may serve a near-match cached plan
// ("turn on dark mode" for "turn on light mode"). Refuse a plan that says the
// opposite of what was asked.
const OPPOSITES: [string, string][] = [
  ["light", "dark"], ["on", "off"], ["enable", "disable"], ["show", "hide"], ["increase", "decrease"],
  ["bigger", "smaller"], ["larger", "smaller"], ["mute", "unmute"], ["lock", "unlock"], ["open", "close"],
  ["add", "remove"], ["subscribe", "unsubscribe"], ["follow", "unfollow"], ["login", "logout"], ["sign in", "sign out"],
];

export function words(s: string): Set<string> {
  return new Set(s.toLowerCase().split(/[^a-zऀ-੿]+/).filter(Boolean));
}

function has(text: string, ws: Set<string>, term: string): boolean {
  return term.includes(" ") ? text.toLowerCase().includes(term) : ws.has(term);
}

/** True when the plan clearly goes the opposite way to the task. */
export function conflicts(task: string, planText: string): boolean {
  const tw = words(task), pw = words(planText);
  for (const [a, b] of OPPOSITES) {
    for (const [want, other] of [[a, b], [b, a]] as const) {
      if (has(task, tw, want) && !has(task, tw, other) && has(planText, pw, other) && !has(planText, pw, want)) return true;
    }
  }
  return false;
}

// ── HTTP ─────────────────────────────────────────────────────────────────

export async function backendUrl(): Promise<string> {
  try {
    const v = (await chrome.storage.local.get("backend")).backend as string | undefined;
    return (v && /^https?:\/\//.test(v) ? v : DEFAULT_BACKEND).replace(/\/+$/, "");
  } catch {
    return DEFAULT_BACKEND;
  }
}

/** HTTP via the background service worker (see background.ts: avoids mixed-content blocking). */
async function relay<T>(url: string, method: "GET" | "POST", body: unknown, timeoutMs: number): Promise<{ status: number; json: T }> {
  type R = { status: number; json: T } | { error: string } | undefined;
  let r: R;
  try {
    r = (await chrome.runtime.sendMessage({ type: "waylo", url, method, body, timeoutMs })) as R;
  } catch {
    r = undefined;
  }
  if (!r || "error" in r) throw new WayloError("network", `Can't reach Waylo (${r && "error" in r ? r.error : "no relay"})`);
  return r;
}

async function post<T>(path: string, body: unknown, timeoutMs: number): Promise<{ status: number; json: T }> {
  return relay<T>((await backendUrl()) + path, "POST", body, timeoutMs);
}

function fail(status: number, j: WayloPlanResponse): never {
  if (status === 429 || j.code === "quota_exceeded") throw new WayloError("quota", j.error || "Waylo's AI is busy");
  if (status === 402 || j.code === "limit_reached") throw new WayloError("limit", j.details || j.error || "Free tasks used up");
  throw new WayloError("server", j.error || `Waylo server error ${status}`);
}

/**
 * Plan a task for the page the user is on.
 * 1. Grounded plan (task + live page snapshot [+ what's already done]).
 * 2. If the AI is out of quota: the shared semantic plan cache (no snapshot), which
 *    the server serves even when the model is throttled.
 * A plan that contradicts the task (light vs dark…) is refused.
 */
export async function plan(task: string, title: string, url: string, els: PageElement[], opts: { done?: string[]; previous?: string } = {}): Promise<PlanResult> {
  const userContext = [
    opts.done?.length ? `Already done on this website: ${opts.done.slice(-6).join("; ")}. Plan ONLY the remaining steps from the page shown now.` : "",
    opts.previous ? `The previous task on this tab was: "${opts.previous}".` : "",
  ].filter(Boolean).join(" ");
  const body = { task, platform: "macos", client: "chrome-extension", screenContext: screenContext(title, url, els), ...(userContext ? { userContext } : {}) };

  let { status, json } = await post<WayloPlanResponse>("/plan", body, PLAN_TIMEOUT_MS);
  if (status === 429 || json.code === "quota_exceeded") {
    console.warn("WAYLO_PLAN quota — trying the shared plan cache");
    ({ status, json } = await post<WayloPlanResponse>("/plan", { task, platform: "macos", client: "chrome-extension" }, PLAN_TIMEOUT_MS));
  }
  if (status >= 400 || json.code) fail(status, json);

  const clarify = (json.clarify || json.question || "").trim();
  const steps = toPageSteps(json.steps ?? []);
  if (!clarify && conflicts(task, (json.steps ?? []).map((s) => `${s.instruction} ${s.targetLabel}`).join(" "))) {
    throw new WayloError("mismatch", "The saved plan doesn't match what you asked");
  }
  if (!clarify && steps.length === 0) throw new WayloError("empty", "No steps for this page");
  console.info(`WAYLO_PLAN ${steps.length} page steps (cached=${!!json.cached} degraded=${!!json.degraded}): ${steps.map((s) => s.target || "·").join(" → ")}`);
  return { steps, clarify, cached: !!json.cached, degraded: !!json.degraded };
}

/** Short plain-language answer (Waylo's /qa). */
export async function ask(question: string): Promise<string> {
  const { status, json } = await post<{ answer?: string; error?: string; code?: string }>("/qa", { question, appName: "Google Chrome" }, QA_TIMEOUT_MS);
  if (status >= 400 || !json.answer) fail(status, json as WayloPlanResponse);
  return json.answer.trim();
}

/** Quick reachability check for the settings screen. */
export async function health(): Promise<boolean> {
  try {
    const r = await relay<unknown>((await backendUrl()) + "/health", "GET", undefined, 6000);
    return r.status >= 200 && r.status < 300;
  } catch {
    return false;
  }
}
