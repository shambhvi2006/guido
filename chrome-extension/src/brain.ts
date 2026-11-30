// Which AI plans the task. One interface, two brains:
//   - "firebase" (DEFAULT): Firebase AI Logic hybrid inference (firebase-brain.ts),
//     Gemini Nano in Chrome first, cloud Gemini as the fallback, with App Check.
//   - "waylo" (optional, Settings → AI): the Waylo backend (waylo.ts), relayed through the background worker.
// The Firebase code is a separate bundle, imported only when that brain is chosen.
import type { PageElement } from "./messages";
import type { Lang, PlanStep } from "./prompts";
import * as waylo from "./waylo";

export type BrainName = "waylo" | "firebase";
export type Source = "cloud" | "remembered" | "on_device" | "firebase_cloud";
export interface BrainPlan { steps: PlanStep[]; clarify: string; source: Source }

type FirebaseBrain = typeof import("./firebase-brain");
let fb: Promise<FirebaseBrain> | null = null;

/** Load dist/firebase-brain.js once (an ES module next to the card's script). */
function firebase(): Promise<FirebaseBrain> {
  fb ??= import(/* @vite-ignore */ chrome.runtime.getURL("firebase-brain.js")) as Promise<FirebaseBrain>;
  return fb;
}

export async function current(): Promise<BrainName> {
  try {
    return (await chrome.storage.local.get("brain")).brain === "waylo" ? "waylo" : "firebase";
  } catch {
    return "firebase";
  }
}

/** Errors from the Firebase brain look like a Waylo network/server failure, so the card falls back the same way. */
function asWayloError(e: unknown): waylo.WayloError {
  console.warn("WAYLO_FIREBASE failed", e);
  return e instanceof waylo.WayloError ? e : new waylo.WayloError("server", (e as Error)?.message || "Gemini didn't answer");
}

export async function plan(task: string, title: string, url: string, els: PageElement[], lang: Lang, opts: { done?: string[]; previous?: string } = {}): Promise<BrainPlan> {
  if ((await current()) === "firebase") {
    try {
      const r = await (await firebase()).plan(task, title, url, els, lang, opts);
      if (!r.clarify && !r.steps.length) throw new waylo.WayloError("empty", "No steps for this page");
      return { steps: r.steps, clarify: r.clarify, source: r.source === "on_device" ? "on_device" : "firebase_cloud" };
    } catch (e) {
      throw asWayloError(e);
    }
  }
  const r = await waylo.plan(task, title, url, els, opts);
  return { steps: r.steps, clarify: r.clarify, source: r.cached ? "remembered" : "cloud" };
}

export async function ask(question: string): Promise<string> {
  if ((await current()) === "firebase") {
    try { return await (await firebase()).ask(question); } catch (e) { throw asWayloError(e); }
  }
  return waylo.ask(question);
}

/** Call from inside a user click: starts the Gemini Nano download when the Firebase brain is on. */
export async function warmUp(onProgress?: (pct: number) => void): Promise<void> {
  if ((await current()) !== "firebase") return;
  try { await (await firebase()).warmUp(onProgress); } catch (e) { console.warn("WAYLO_FIREBASE warm-up failed", e); }
}

/** For Settings: is the chosen brain usable? */
export async function health(): Promise<boolean> {
  if ((await current()) === "firebase") {
    try { return (await firebase()).configured(); } catch { return false; }
  }
  return waylo.health();
}

/** Scam check on Gemini Nano only (never the cloud). Null when not available or the Waylo brain is chosen. */
export async function checkPrivately(prompt: string): Promise<string | null> {
  if ((await current()) !== "firebase") return null;
  try { return await (await firebase()).checkPrivately(prompt); } catch (e) { console.warn("WAYLO_FIREBASE private check failed", e); return null; }
}
