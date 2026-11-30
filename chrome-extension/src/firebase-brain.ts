// Optional brain: Firebase AI Logic hybrid inference (Gemini Nano in Chrome first,
// Gemini in the cloud as the fallback), protected by App Check.
//
// Built as a SEPARATE bundle (dist/firebase-brain.js) and loaded only when the user
// picks "Gemini (Firebase)" in Settings, so the default Waylo build stays small.
// Same contract as waylo.ts: plan() → page steps (or a clarifying question), ask() → text.
//
// Privacy is the same as with Waylo: only the task, page title/URL and visible
// control LABELS go into the prompt. Never typed values, passwords or screenshots.
import { initializeApp, type FirebaseApp } from "firebase/app";
import { initializeAppCheck, CustomProvider, ReCaptchaV3Provider } from "firebase/app-check";
import { getAI, getGenerativeModel, GoogleAIBackend, InferenceMode, type GenerativeModel } from "firebase/ai";
import { firebaseConfig, appCheckSiteKey, appCheckDebugToken, cloudModel } from "@firebase-config";
import type { PageElement } from "./messages";
import { type Lang, type PlanStep, planPrompt, parsePlan, planContext } from "./prompts";

const TIMEOUT_MS = 45_000;
let model: GenerativeModel | null = null;
let deviceStarted = false;

export function configured(): boolean {
  return !!firebaseConfig.apiKey && !/REPLACE_ME/.test(`${firebaseConfig.apiKey}${firebaseConfig.projectId}${firebaseConfig.appId}`);
}

function init(): GenerativeModel {
  if (model) return model;
  if (!configured()) throw new Error("Firebase isn't set up in this build (src/firebase-config.ts)");
  const app: FirebaseApp = initializeApp(firebaseConfig);
  // App Check debug provider: a fixed token from the config, or one the SDK prints to this card's console.
  (self as unknown as { FIREBASE_APPCHECK_DEBUG_TOKEN: string | boolean }).FIREBASE_APPCHECK_DEBUG_TOKEN = appCheckDebugToken;
  try {
    // reCAPTCHA can't load inside an extension (CSP): with only a debug token, use a provider that never loads it.
    const provider = appCheckSiteKey && appCheckSiteKey !== "REPLACE_ME"
      ? new ReCaptchaV3Provider(appCheckSiteKey)
      : new CustomProvider({ getToken: () => Promise.reject(new Error("No App Check provider: register the debug token")) });
    initializeAppCheck(app, { provider, isTokenAutoRefreshEnabled: true });
  } catch (e) {
    console.error("WAYLO_FIREBASE App Check init failed", e);
  }
  const ai = getAI(app, { backend: new GoogleAIBackend() });
  model = getGenerativeModel(ai, { mode: InferenceMode.PREFER_ON_DEVICE, inCloudParams: { model: cloudModel } });
  return model;
}

/** Start downloading Gemini Nano. Chrome only allows this inside a user click, so call it from one. */
export async function warmUp(onProgress?: (pct: number) => void): Promise<void> {
  if (deviceStarted || !configured()) return;
  deviceStarted = true;
  const m = init() as unknown as { initializeDeviceModel?: (cb?: (p: number) => void) => Promise<void> };
  if (typeof m.initializeDeviceModel !== "function") return;
  try {
    await m.initializeDeviceModel((p) => onProgress?.(Math.round(p * 100)));
  } catch (e) {
    console.warn("WAYLO_FIREBASE Gemini Nano not available here; the cloud model will answer", e);
  }
}

async function generate(prompt: string, fn: string): Promise<{ text: string; source: "on_device" | "cloud" }> {
  const t0 = performance.now();
  const res = await Promise.race([
    init().generateContent(prompt),
    new Promise<never>((_, rej) => setTimeout(() => rej(new Error(`Gemini took longer than ${TIMEOUT_MS / 1000} s`)), TIMEOUT_MS)),
  ]);
  const raw = (res.response as unknown as { inferenceSource?: string }).inferenceSource;
  const source = raw === "on_device" || raw === "ON_DEVICE" ? "on_device" : "cloud";
  console.info(`WAYLO_FIREBASE fn=${fn} source=${source} latencyMs=${Math.round(performance.now() - t0)}`);
  return { text: res.response.text(), source };
}

export async function plan(task: string, title: string, url: string, els: PageElement[], lang: Lang, opts: { done?: string[]; previous?: string } = {}):
  Promise<{ steps: PlanStep[]; clarify: string; source: "on_device" | "cloud" }> {
  const { text, source } = await generate(planPrompt(task, title, url, els, lang, planContext(opts)), "plan");
  const p = parsePlan(text);
  if (!p) throw new Error("Gemini's plan couldn't be read");
  console.info(`WAYLO_PLAN firebase ${p.steps.length} steps (source=${source}): ${p.steps.map((s) => s.target).join(" → ")}`);
  return { steps: p.steps, clarify: p.clarify, source };
}

export async function ask(question: string): Promise<string> {
  const { text } = await generate(`${question}\nAnswer in plain words for an elderly first-time computer user. Keep it short.`, "ask");
  return text.trim();
}
