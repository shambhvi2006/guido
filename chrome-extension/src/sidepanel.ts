// Waylo side panel: task box → numbered element list + task go to the model
// (Firebase AI Logic hybrid: Gemini Nano in Chrome first, cloud fallback) →
// red dot on the element + spoken instruction → user clicks → next step.
import { initializeApp } from "firebase/app";
import { initializeAppCheck, ReCaptchaV3Provider } from "firebase/app-check";
import { getAI, getGenerativeModel, GoogleAIBackend, InferenceMode, type GenerativeModel } from "firebase/ai";
import { appCheckDebugToken, appCheckSiteKey, cloudModel, firebaseConfig } from "@firebase-config";
import type { FromContent, PageElement, ToContent } from "./messages";
import { type Lang, nextStepPrompt, parseNextStep, UI } from "./prompts";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const langSel = $<HTMLSelectElement>("lang");
const taskBox = $<HTMLTextAreaElement>("task");
const goBtn = $<HTMLButtonElement>("go");
const stopBtn = $<HTMLButtonElement>("stop");
const result = $<HTMLDivElement>("result");
const badge = $<HTMLSpanElement>("badge");
const status = $<HTMLDivElement>("status");

const configured = !String(firebaseConfig.apiKey).startsWith("REPLACE");
let model: GenerativeModel | null = null;
let deviceModelStarted = false;

// State of the running task.
let running = false;
let task = "";
let done: string[] = [];
let tabId: number | null = null;
let lastElements: PageElement[] = [];
let lastInstruction = "";
const MAX_STEPS = 15;
let nextTimer: ReturnType<typeof setTimeout> | undefined;

/** Click + page-load events can both fire for one step: keep only the last request. */
function scheduleNext(ms: number) {
  clearTimeout(nextTimer);
  nextTimer = setTimeout(() => void nextStep(), ms);
}

function lang(): Lang { return langSel.value as Lang; }
function t(key: string): string { return UI[lang()][key] ?? UI["en-IN"][key]; }

function applyLanguage() {
  $("taskLabel").textContent = t("label");
  goBtn.textContent = t("go");
  stopBtn.textContent = t("stop");
  document.documentElement.lang = lang().slice(0, 2);
  chrome.storage.local.set({ lang: lang() });
}

function speak(text: string) {
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = lang();
  const voice = speechSynthesis.getVoices().find((v) => v.lang.replace("_", "-").startsWith(lang().slice(0, 2)));
  if (voice) u.voice = voice;
  else console.warn(`WAYLO_LANG: no ${lang()} voice installed, using the default voice`);
  speechSynthesis.speak(u);
}

function say(text: string) {
  result.textContent = text;
  if (text) speak(text);
}

function showBadge(source: string | undefined) {
  if (source === "ON_DEVICE" || source === "on_device") { badge.textContent = t("onDevice"); badge.hidden = false; }
  else if (source) { badge.textContent = t("cloud"); badge.hidden = false; }
  else badge.hidden = true;
}

function initFirebase() {
  if (!configured) { status.textContent = "Firebase config missing (src/firebase-config.ts)."; return; }
  const app = initializeApp(firebaseConfig);
  // App Check debug provider: prints a debug token to this panel's DevTools
  // console; register it in Firebase console → App Check → Manage debug tokens.
  (self as unknown as { FIREBASE_APPCHECK_DEBUG_TOKEN: string | boolean }).FIREBASE_APPCHECK_DEBUG_TOKEN = appCheckDebugToken;
  try {
    initializeAppCheck(app, { provider: new ReCaptchaV3Provider(appCheckSiteKey), isTokenAutoRefreshEnabled: true });
  } catch (e) {
    console.error("WAYLO_APPCHECK init failed", e);
  }
  const ai = getAI(app, { backend: new GoogleAIBackend() });
  model = getGenerativeModel(ai, {
    mode: InferenceMode.PREFER_ON_DEVICE,
    inCloudParams: { model: cloudModel },
  });
}

/** Must run inside a user click (Chrome requires a user gesture to download Gemini Nano). */
async function startDeviceModel() {
  if (deviceModelStarted || !model) return;
  deviceModelStarted = true;
  const m = model as unknown as { initializeDeviceModel?: (cb?: (p: number) => void) => Promise<void> };
  if (typeof m.initializeDeviceModel !== "function") { status.textContent = "On-device model API not available in this SDK."; return; }
  try {
    await m.initializeDeviceModel((p) => { status.textContent = `Downloading on-device model… ${Math.round(p * 100)}%`; });
    status.textContent = "";
  } catch (e) {
    console.warn("WAYLO_AI on-device model unavailable, will use cloud", e);
    status.textContent = "On-device model not available — using cloud.";
  }
}

async function activeTabId(): Promise<number | null> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab?.id ?? null;
}

async function toContent<T>(msg: ToContent): Promise<T | null> {
  if (tabId == null) return null;
  try { return (await chrome.tabs.sendMessage(tabId, msg)) as T; } catch { return null; }
}

async function nextStep() {
  if (!running || !model) return;
  if (done.length >= MAX_STEPS) { finish(t("done")); return; }
  const scan = await toContent<Extract<FromContent, { type: "scanResult" }>>({ type: "scan" });
  if (!scan) { finish(t("noPage")); return; }
  lastElements = scan.elements;
  result.textContent = t("thinking");
  const prompt = nextStepPrompt(task, scan.title, scan.url, scan.elements, done, lang());
  const t0 = performance.now();
  try {
    const res = await model.generateContent(prompt);
    const source = (res.response as unknown as { inferenceSource?: string }).inferenceSource;
    const text = res.response.text();
    console.info(`WAYLO_AI fn=nextStep source=${source} latencyMs=${Math.round(performance.now() - t0)}`);
    showBadge(source);
    const step = parseNextStep(text, scan.elements.length);
    if (!step) { finish(t("fail")); return; }
    if (step.number === 0) { finish(step.instruction || t("done")); return; }
    lastInstruction = step.instruction;
    if (step.choices.length >= 2) {
      await toContent({ type: "choices", ns: step.choices });
      say(`${t("which")} ${step.instruction}`);
    } else {
      await toContent({ type: "point", n: step.number, label: step.instruction });
      say(step.instruction);
    }
  } catch (e) {
    console.error(`WAYLO_AI fn=nextStep source=FAILED latencyMs=${Math.round(performance.now() - t0)}`, e);
    finish(t("fail"));
  }
}

function finish(message: string) {
  running = false;
  clearTimeout(nextTimer);
  goBtn.disabled = false;
  toContent({ type: "clear" });
  say(message);
}

goBtn.addEventListener("click", async () => {
  task = taskBox.value.trim();
  if (!task) return;
  if (!configured || !model) { say(t("notConfigured")); return; }
  void startDeviceModel(); // user gesture → allowed to start the Nano download
  tabId = await activeTabId();
  running = true;
  done = [];
  goBtn.disabled = true;
  await nextStep();
});

stopBtn.addEventListener("click", () => finish(""));

langSel.addEventListener("change", applyLanguage);

// The content script reports a click on the element we pointed at.
chrome.runtime.onMessage.addListener((msg: FromContent, sender) => {
  if (msg.type !== "clicked" || !running || sender.tab?.id !== tabId) return;
  const label = lastElements[msg.n - 1]?.label ?? "";
  done.push(lastInstruction || label);
  // Give the page a moment to react (navigation / menu opening), then rescan.
  scheduleNext(1200);
});

// A full navigation reloads the content script: rescan once the tab is loaded.
chrome.tabs.onUpdated.addListener((id, info) => {
  if (running && id === tabId && info.status === "complete") scheduleNext(800);
});

chrome.storage.local.get("lang").then((v) => {
  if (v.lang) langSel.value = v.lang as string;
  applyLanguage();
});
initFirebase();
