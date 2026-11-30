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
import { type Lang, type PlanStep, planPrompt, parsePlan, planContext, routeFor } from "./prompts";

const TIMEOUT_MS = 45_000;
let model: GenerativeModel | null = null;
let privateModel: GenerativeModel | null = null;
let cloudFirstModel: GenerativeModel | null = null; // PREFER_IN_CLOUD: big app UIs (Sheets, Docs…) // ONLY_ON_DEVICE: for page text that must not leave the computer
let aiInstance: ReturnType<typeof getAI> | null = null;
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
  aiInstance = ai;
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

function modelFor(route: "device" | "cloud"): GenerativeModel {
  if (route === "device") return init();
  init();
  cloudFirstModel ??= getGenerativeModel(aiInstance!, { mode: InferenceMode.PREFER_IN_CLOUD, inCloudParams: { model: cloudModel } });
  return cloudFirstModel;
}

async function generate(prompt: string, fn: string, route: "device" | "cloud" = "device"): Promise<{ text: string; source: "on_device" | "cloud" }> {
  const t0 = performance.now();
  const res = await Promise.race([
    modelFor(route).generateContent(prompt),
    new Promise<never>((_, rej) => setTimeout(() => rej(new Error(`Gemini took longer than ${TIMEOUT_MS / 1000} s`)), TIMEOUT_MS)),
  ]);
  const raw = (res.response as unknown as { inferenceSource?: string }).inferenceSource;
  const source = raw === "on_device" || raw === "ON_DEVICE" ? "on_device" : "cloud";
  console.info(`WAYLO_FIREBASE fn=${fn} route=${route} source=${source} latencyMs=${Math.round(performance.now() - t0)}`);
  return { text: res.response.text(), source };
}

export async function plan(task: string, title: string, url: string, els: PageElement[], lang: Lang, opts: { done?: string[]; previous?: string } = {}):
  Promise<{ steps: PlanStep[]; clarify: string; source: "on_device" | "cloud" }> {
  const route = routeFor(url, els.length);
  const { text, source } = await generate(planPrompt(task, title, url, els, lang, planContext(opts)), "plan", route);
  const p = parsePlan(text);
  if (!p) throw new Error("Gemini's plan couldn't be read");
  console.info(`WAYLO_PLAN firebase ${p.steps.length} steps (source=${source}): ${p.steps.map((s) => s.target).join(" → ")}`);
  return { steps: p.steps, clarify: p.clarify, source };
}

export async function ask(question: string): Promise<string> {
  const { text } = await generate(`${question}\nAnswer in plain words for an elderly first-time computer user. Keep it short.`, "ask");
  return text.trim();
}

/**
 * Private scam check: the page's text is sensitive, so this runs ONLY on the
 * device (Gemini Nano via Firebase AI Logic, InferenceMode.ONLY_ON_DEVICE) and is
 * never sent to the cloud. Returns null when Nano isn't available here; the
 * caller then relies on the local rules alone.
 */
export async function checkPrivately(prompt: string): Promise<string | null> {
  if (!configured()) return null;
  init();
  privateModel ??= getGenerativeModel(aiInstance!, { mode: InferenceMode.ONLY_ON_DEVICE });
  const t0 = performance.now();
  try {
    const res = await Promise.race([
      privateModel.generateContent(prompt),
      new Promise<never>((_, rej) => setTimeout(() => rej(new Error("on-device check timed out")), TIMEOUT_MS)),
    ]);
    console.info(`WAYLO_FIREBASE fn=safety source=on_device latencyMs=${Math.round(performance.now() - t0)}`);
    return res.response.text();
  } catch (e) {
    console.info("WAYLO_FIREBASE fn=safety on-device model not available; local rules only", e);
    return null;
  }
}
