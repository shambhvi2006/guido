// Guido side panel: task box → numbered element list + task go to the model
// (Firebase AI Logic hybrid: Gemini Nano in Chrome first, cloud fallback) →
// red dot on the element + spoken instruction → user clicks → next step.
import { initializeApp, type FirebaseApp } from "firebase/app";
import { initializeAppCheck, ReCaptchaV3Provider } from "firebase/app-check";
import { getAI, getGenerativeModel, GoogleAIBackend, InferenceMode, type GenerativeModel } from "firebase/ai";
import { appCheckDebugToken, appCheckSiteKey, cloudModel, firebaseConfig } from "@firebase-config";
import type { FromContent, PageElement, ToContent } from "./messages";
import { type Lang, nextStepPrompt, parseNextStep, UI, formPrompt, parseFormExplain, pickKey, lookAlikeChoices } from "./prompts";
import { textCheck, webCheck, safetyPrompt, parseVerdict, type Verdict } from "./safety";
import * as family from "./family";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const langSel = $<HTMLSelectElement>("lang");
const taskBox = $<HTMLTextAreaElement>("task");
const goBtn = $<HTMLButtonElement>("go");
const stopBtn = $<HTMLButtonElement>("stop");
const result = $<HTMLDivElement>("result");
const badge = $<HTMLSpanElement>("badge");
const status = $<HTMLDivElement>("status");
const soundBox = $<HTMLInputElement>("sound");
const safeCard = $<HTMLDivElement>("safeCard");
const formList = $<HTMLOListElement>("formList");
let firebaseApp: FirebaseApp | null = null;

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
let lastSource = "";
let pendingPick: { key: string; choices: number[] } | null = null;
let stuckTimer: ReturnType<typeof setTimeout> | undefined;
let pageHost = "";

function aiLabel(source: string | undefined): string {
  return source === "on_device" || source === "ON_DEVICE" ? "on_device" : source === "remembered" ? "remembered" : source ? "cloud" : "none";
}

/** No click on the pointed element for a minute = "stuck" for the family feed (once per step). */
function armStuckTimer() {
  clearTimeout(stuckTimer);
  stuckTimer = setTimeout(() => { if (running) void family.logEvent("stuck", task, pageHost, lang(), aiLabel(lastSource)); }, 60_000);
}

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
  $("again").textContent = t("again");
  $("soundLabel").textContent = t("sound");
  $("safe").textContent = t("safe");
  $("form").textContent = t("form");
  $("familyTitle").textContent = t("family");
  $("familyHelp").textContent = t("familyHelp");
  $("link").textContent = t("link");
  $("unlink").textContent = t("unlink");
  document.documentElement.lang = lang().slice(0, 2);
  chrome.storage.local.set({ lang: lang() });
}

let lastSpoken = "";
function speak(text: string) {
  lastSpoken = text;
  speechSynthesis.cancel();
  if (!soundBox.checked) return; // Sound off: the text is already shown in the panel
  const u = new SpeechSynthesisUtterance(text);
  u.lang = lang();
  const voice = speechSynthesis.getVoices().find((v) => v.lang.replace("_", "-").startsWith(lang().slice(0, 2)));
  if (voice) u.voice = voice;
  else console.warn(`GUIDO_LANG: no ${lang()} voice installed, using the default voice`);
  speechSynthesis.speak(u);
}

function say(text: string) {
  result.textContent = text;
  if (text) speak(text);
}

function showBadge(source: string | undefined) {
  if (source === "remembered") { badge.textContent = t("remembered"); badge.hidden = false; }
  else if (source === "ON_DEVICE" || source === "on_device") { badge.textContent = t("onDevice"); badge.hidden = false; }
  else if (source) { badge.textContent = t("cloud"); badge.hidden = false; }
  else badge.hidden = true;
}

function initFirebase() {
  if (!configured) { status.textContent = "Firebase config missing (src/firebase-config.ts)."; return; }
  const app = initializeApp(firebaseConfig);
  firebaseApp = app;
  family.setApp(app);
  // App Check debug provider: prints a debug token to this panel's DevTools
  // console; register it in Firebase console → App Check → Manage debug tokens.
  (self as unknown as { FIREBASE_APPCHECK_DEBUG_TOKEN: string | boolean }).FIREBASE_APPCHECK_DEBUG_TOKEN = appCheckDebugToken;
  try {
    initializeAppCheck(app, { provider: new ReCaptchaV3Provider(appCheckSiteKey), isTokenAutoRefreshEnabled: true });
  } catch (e) {
    console.error("GUIDO_APPCHECK init failed", e);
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
    console.warn("GUIDO_AI on-device model unavailable, will use cloud", e);
    status.textContent = "On-device model not available — using cloud.";
  }
}

async function activeTabId(): Promise<number | null> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab?.id ?? null;
}

/**
 * Send a message to the page. If the page has no live Guido script (tabs that
 * were open before the extension was installed or reloaded), inject content.js
 * and try once more. Errors are shown in the panel, never swallowed silently.
 */
async function toContent<T>(msg: ToContent): Promise<T | null> {
  if (tabId == null) { status.textContent = "No active tab."; return null; }
  try {
    return (await chrome.tabs.sendMessage(tabId, msg)) as T;
  } catch (first) {
    console.warn("GUIDO_PAGE no content script in tab, injecting", first);
    try {
      await chrome.scripting.executeScript({ target: { tabId }, files: ["content.js"] });
      return (await chrome.tabs.sendMessage(tabId, msg)) as T;
    } catch (e) {
      console.error("GUIDO_PAGE can't reach this page", e);
      status.textContent = "Guido can't reach this page: " + String((e as Error)?.message ?? e).slice(0, 120) +
        " — try reloading the page (Cmd+R).";
      return null;
    }
  }
}

/** Reject if [p] takes longer than [ms]. */
function withTimeout<T>(p: Promise<T>, ms: number, what: string): Promise<T> {
  return Promise.race([p, new Promise<T>((_, rej) => setTimeout(() => rej(new Error(`${what} took longer than ${ms / 1000} s`)), ms))]);
}
const AI_TIMEOUT_MS = 45_000;

async function nextStep() {
  if (!running || !model) return;
  if (done.length >= MAX_STEPS) { finish(t("done")); return; }
  status.textContent = "1/3 Reading the page…";
  const scan = await toContent<Extract<FromContent, { type: "scanResult" }>>({ type: "scan" });
  if (!scan) { finish(t("noPage")); return; }
  lastElements = scan.elements;
  console.info(`GUIDO_PAGE scan: ${scan.elements.length} elements on ${scan.url}`);
  if (!scan.elements.length) { status.textContent = "No buttons or links found on this page."; finish(t("fail")); return; }
  result.textContent = t("thinking");
  const prompt = nextStepPrompt(task, scan.title, scan.url, scan.elements, done, lang());
  const t0 = performance.now();
  const ticker = setInterval(() => { status.textContent = `2/3 Asking the AI… ${Math.round((performance.now() - t0) / 1000)} s`; }, 1000);
  try {
    const res = await withTimeout(model.generateContent(prompt), AI_TIMEOUT_MS, "The AI");
    clearInterval(ticker);
    status.textContent = "3/3 Showing the step…";
    const source = (res.response as unknown as { inferenceSource?: string }).inferenceSource;
    const text = res.response.text();
    console.info(`GUIDO_AI fn=nextStep source=${source} latencyMs=${Math.round(performance.now() - t0)}`);
    showBadge(source);
    const step = parseNextStep(text, scan.elements.length);
    if (!step) { finish(t("fail")); return; }
    if (step.number === 0) { finish(t("done")); if (step.instruction) say(step.instruction); return; }
    lastInstruction = step.instruction;
    lastSource = source ?? "";
    armStuckTimer();
    // Only ask "Which one?" when the options really look alike.
    step.choices = lookAlikeChoices(step, scan.elements);
    console.info(`GUIDO_AI step n=${step.number} action=${step.action} choices=[${step.choices}] "${step.instruction}"`);
    if (step.choices.length >= 2) {
      // "Which one?" memory: if the user picked one of these before for this
      // site + step, point at it straight away.
      const key = pickKey(scan.url, step.instruction);
      const picks = ((await chrome.storage.local.get("picks")).picks ?? {}) as Record<string, string>;
      const remembered = step.choices.find((n) => scan.elements[n - 1]?.label && scan.elements[n - 1].label === picks[key]);
      if (remembered) {
        console.info(`GUIDO_AI fn=nextStep pick remembered: ${picks[key]}`);
        showBadge("remembered");
        await toContent({ type: "point", n: remembered, label: step.instruction });
        say(step.instruction);
      } else {
        pendingPick = { key, choices: step.choices };
        await toContent({ type: "choices", ns: step.choices });
        say(`${step.instruction} ${t("which")}`);
      }
    } else {
      const ok = await toContent<{ ok: boolean }>({ type: "point", n: step.number, label: step.instruction });
      console.info(`GUIDO_PAGE point n=${step.number} ok=${ok?.ok}`);
      status.textContent = ok?.ok ? "" : `Couldn't find element ${step.number} on the page any more — press Go again.`;
      say(step.instruction);
    }
  } catch (e) {
    clearInterval(ticker);
    console.error(`GUIDO_AI fn=nextStep source=FAILED latencyMs=${Math.round(performance.now() - t0)}`, e);
    finish(t("fail"));
    status.textContent = "Error: " + String((e as Error)?.message ?? e).slice(0, 200);
  }
}

function finish(message: string) {
  if (running && message === t("done")) void family.logEvent("task_completed", task, pageHost, lang(), aiLabel(lastSource));
  clearTimeout(stuckTimer);
  pendingPick = null;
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
  try { pageHost = new URL((await chrome.tabs.get(tabId!)).url ?? "").hostname; } catch { pageHost = ""; }
  void family.logEvent("task_started", task, pageHost, lang(), "none");
  running = true;
  done = [];
  goBtn.disabled = true;
  await nextStep();
});

stopBtn.addEventListener("click", () => finish(""));

langSel.addEventListener("change", applyLanguage);
soundBox.addEventListener("change", () => { chrome.storage.local.set({ sound: soundBox.checked }); if (!soundBox.checked) speechSynthesis.cancel(); });
$("again").addEventListener("click", () => { if (lastSpoken) { const keep = lastSpoken; speak(keep); } });

// ── Is this page safe? ──────────────────────────────────────────────────
function showVerdict(v: Verdict) {
  const title = v.risk === "safe" ? t("safeTitle") : v.risk === "careful" ? t("carefulTitle") : t("dangerTitle");
  safeCard.className = "card " + v.risk;
  safeCard.textContent = [title, v.reason, v.todo].filter(Boolean).join("\n\n");
  safeCard.style.whiteSpace = "pre-line";
  safeCard.hidden = false;
  speak([title, v.reason, v.todo].filter(Boolean).join(". "));
  if (v.risk === "danger") void family.logEvent("scam_warning", "", pageHost, lang(), "none");
}

$("safe").addEventListener("click", async () => {
  tabId = await activeTabId();
  const facts = await toContent<Extract<FromContent, { type: "pageFactsResult" }>>({ type: "pageFacts" });
  if (!facts) { say(t("noPage")); return; }
  try { pageHost = new URL(facts.url).hostname; } catch { pageHost = ""; }
  const fill = (s: string, x = "", y = "") => s.replace("{x}", x).replace("{y}", y);
  const web = webCheck(facts);
  const local = web ?? textCheck(`${facts.title}\n${facts.text}`);
  if (local?.level === "danger") {
    console.info(`GUIDO_SAFE local DANGER why=${local.why} phrase=${local.phrase} detail=${local.detail ?? ""}`);
    const reason = local.why === "brand" ? fill(t("dangerBrand"), local.phrase, local.detail)
      : local.why === "card" ? t("dangerCard")
      : local.why === "otp-domain" ? fill(t("dangerOtp"), "", local.detail)
      : fill(t("dangerLocal"), local.phrase.toUpperCase());
    badge.hidden = true;
    showVerdict({ risk: "danger", reason, todo: t("dangerDo") });
    return;
  }
  const careful: Verdict | null = local ? { risk: "careful", reason: t("carefulLocal"), todo: "" } : null;
  if (!model) { showVerdict(careful ?? { risk: "careful", reason: t("unknown"), todo: "" }); return; }
  void startDeviceModel();
  safeCard.hidden = false; safeCard.className = "card"; safeCard.textContent = t("checking");
  const t0 = performance.now();
  try {
    const res = await model.generateContent(safetyPrompt(facts, lang()));
    const source = (res.response as unknown as { inferenceSource?: string }).inferenceSource;
    console.info(`GUIDO_AI fn=safety source=${source} latencyMs=${Math.round(performance.now() - t0)}`);
    showBadge(source);
    const v = parseVerdict(res.response.text());
    // The AI may raise amber to red, never lower it.
    showVerdict(v?.risk === "danger" ? v : careful ?? v ?? { risk: "careful", reason: t("unknown"), todo: "" });
  } catch (e) {
    console.error(`GUIDO_AI fn=safety source=FAILED`, e);
    showVerdict(careful ?? { risk: "careful", reason: t("unknown"), todo: "" });
  }
});

// ── Explain this form ───────────────────────────────────────────────────
$("form").addEventListener("click", async () => {
  tabId = await activeTabId();
  const res = await toContent<Extract<FromContent, { type: "formFieldsResult" }>>({ type: "formFields" });
  formList.replaceChildren();
  $("formTitle").hidden = true;
  if (!res) { say(t("noPage")); return; }
  if (!res.fields.length) { say(t("noFields")); return; }
  // Show the field names at once; fill in explanations when the AI answers.
  const items = res.fields.map((f) => {
    const li = document.createElement("li");
    li.tabIndex = 0;
    li.textContent = f.label || f.placeholder || f.type;
    const go = () => void toContent({ type: "pointField", n: f.n });
    li.addEventListener("click", go);
    li.addEventListener("keydown", (e) => { if (e.key === "Enter") go(); });
    formList.appendChild(li);
    return li;
  });
  $("formTitle").textContent = t("formTitle");
  $("formTitle").hidden = false;
  if (!model) { result.textContent = t("notConfigured"); return; }
  void startDeviceModel();
  result.textContent = t("thinking");
  const t0 = performance.now();
  try {
    const title = (await chrome.tabs.get(tabId!)).title ?? "";
    const out = await model.generateContent(formPrompt(res.fields, title, lang()));
    const source = (out.response as unknown as { inferenceSource?: string }).inferenceSource;
    console.info(`GUIDO_AI fn=form source=${source} latencyMs=${Math.round(performance.now() - t0)}`);
    showBadge(source);
    const explained = parseFormExplain(out.response.text(), res.fields.length);
    for (const e of explained) {
      const li = items[e.n - 1];
      const f = res.fields[e.n - 1];
      li.textContent = `${f.label || f.placeholder || f.type}: ${e.explain}`;
    }
    result.textContent = "";
    speak(explained.map((e) => e.explain).join(" "));
  } catch (e) {
    console.error("GUIDO_AI fn=form source=FAILED", e);
    result.textContent = t("fail");
  }
});

// ── Family link ─────────────────────────────────────────────────────────
async function renderFamily() {
  const linked = await family.linkedFamily();
  $("familyStatus").textContent = linked ? t("linked") : "";
  $("unlink").hidden = !linked;
}
$("link").addEventListener("click", async () => {
  if (!firebaseApp) { $("familyStatus").textContent = t("notConfigured"); return; }
  const err = await family.join(($("code") as HTMLInputElement).value);
  if (err) $("familyStatus").textContent = t(err); else { ($("code") as HTMLInputElement).value = ""; void renderFamily(); }
});
$("unlink").addEventListener("click", async () => { await family.unlink(); void renderFamily(); });

// The content script reports a click on the element we pointed at.
chrome.runtime.onMessage.addListener((msg: FromContent, sender) => {
  if (msg.type !== "clicked" || !running || sender.tab?.id !== tabId) return;
  const label = lastElements[msg.n - 1]?.label ?? "";
  clearTimeout(stuckTimer);
  if (pendingPick && pendingPick.choices.includes(msg.n) && label) {
    const key = pendingPick.key;
    void chrome.storage.local.get("picks").then((v) => {
      const picks = (v.picks ?? {}) as Record<string, string>;
      picks[key] = label;
      // keep it small: newest 200 picks
      const entries = Object.entries(picks).slice(-200);
      return chrome.storage.local.set({ picks: Object.fromEntries(entries) });
    });
  }
  pendingPick = null;
  done.push(lastInstruction || label);
  // Give the page a moment to react (navigation / menu opening), then rescan.
  scheduleNext(1200);
});

// A full navigation reloads the content script: rescan once the tab is loaded.
chrome.tabs.onUpdated.addListener((id, info) => {
  if (running && id === tabId && info.status === "complete") scheduleNext(800);
});

chrome.storage.local.get(["lang", "sound"]).then((v) => {
  if (v.lang) langSel.value = v.lang as string;
  if (v.sound === false) soundBox.checked = false;
  applyLanguage();
  void renderFamily();
});
initFirebase();
