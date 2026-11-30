// Guido app: runs in the floating widget on the page (sidepanel.html?mode=widget,
// opened by the toolbar icon or Alt+G) and in Chrome's side panel.
//
// Task → numbered list of the page's elements → Firebase AI Logic (Gemini Nano
// in Chrome first, cloud fallback) → red dot + bubble on the element, spoken →
// the user clicks/types → next step. The task survives page navigation: its
// state lives in chrome.storage.session per tab, and a new widget picks it up.
import { initializeApp, type FirebaseApp } from "firebase/app";
import { initializeAppCheck, ReCaptchaV3Provider, CustomProvider } from "firebase/app-check";
import { getAI, getGenerativeModel, GoogleAIBackend, InferenceMode, type GenerativeModel } from "firebase/ai";
import { appCheckDebugToken, appCheckSiteKey, cloudModel, firebaseConfig } from "@firebase-config";
import type { FromContent, PageElement, ToContent } from "./messages";
import {
  type Lang, nextStepPrompt, parseNextStep, UI, formPrompt, parseFormExplain, pickKey, lookAlikeChoices, explainPagePrompt,
  planPrompt, parsePlan, planKey, type PlanStep,
} from "./prompts";
import { findElement } from "./matcher";
import { textCheck, webCheck, safetyPrompt, parseVerdict, type Verdict } from "./safety";
import * as family from "./family";

const WIDGET = new URLSearchParams(location.search).get("mode") === "widget";
if (WIDGET) document.body.classList.add("widget");

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const langSel = $<HTMLSelectElement>("lang");
const taskBox = $<HTMLTextAreaElement>("task");
const goBtn = $<HTMLButtonElement>("go");
const micBtn = $<HTMLButtonElement>("mic");
const result = $<HTMLDivElement>("result");
const badge = $<HTMLSpanElement>("badge");
const status = $<HTMLDivElement>("status");
const soundBox = $<HTMLInputElement>("sound");
const slowBox = $<HTMLInputElement>("slow");
const safeCard = $<HTMLDivElement>("safeCard");
const formList = $<HTMLOListElement>("formList");
const home = $<HTMLElement>("home");
const guide = $<HTMLElement>("guide");
const typeChip = $<HTMLSpanElement>("typeChip");

let firebaseApp: FirebaseApp | null = null;
const configured = !String(firebaseConfig.apiKey).startsWith("REPLACE");
let model: GenerativeModel | null = null;
let deviceModelStarted = false;

// ── State of the running task (saved per tab so it survives navigation) ──
interface Run { task: string; done: string[]; running: boolean; plan: PlanStep[] | null; index: number; learned: boolean; fallback: boolean; navAdvance?: boolean }
/** Showing an instruction-only step: Enter or the next page load completes it. */
let navAdvance = false;
let running = false;
// Waylo-style plan: one AI call plans every step; each step is then found on
// the page locally (matcher.ts). The AI is asked again only when a step can't
// be found. Plans that worked are remembered per site + task + language.
let plan: PlanStep[] | null = null;
let index = 0;
let learned = false;
let usedFallback = false;
let clarifyFor: string | null = null; // the task waiting for the user's answer to a question
let task = "";
let done: string[] = [];
let tabId: number | null = null;
let lastElements: PageElement[] = [];
let lastInstruction = "";
let lastSource = "";
let pendingPick: { key: string; choices: number[] } | null = null;
let pageHost = "";
const MAX_STEPS = 15;
const AI_TIMEOUT_MS = 45_000;
let nextTimer: ReturnType<typeof setTimeout> | undefined;
let stuckTimer: ReturnType<typeof setTimeout> | undefined;
let busy = false;

const runKey = () => `run:${tabId}`;
async function saveRun() {
  if (tabId == null) return;
  if (running) await chrome.storage.session.set({ [runKey()]: { task, done, running, plan, index, learned, fallback: usedFallback, navAdvance } satisfies Run });
  else await chrome.storage.session.remove(runKey());
}

function lang(): Lang { return langSel.value as Lang; }
function t(key: string): string { return UI[lang()][key] ?? UI["en-IN"][key] ?? key; }

// ── Widget size: tell the page how tall we are, so the card fits its content ──
function reportHeight() {
  if (!WIDGET || tabId == null) return;
  const h = Math.ceil(document.body.getBoundingClientRect().height);
  chrome.tabs.sendMessage(tabId, { type: "widget", action: "resize", height: h } satisfies ToContent).catch(() => {});
}
new ResizeObserver(() => reportHeight()).observe(document.body);

function applyLanguage() {
  $("hello").textContent = t("hello");
  taskBox.placeholder = t("placeholder");
  goBtn.textContent = t("goBtn");
  $("safeL").textContent = t("safeShort");
  $("formL").textContent = t("formShort");
  $("explainL").textContent = t("explainShort");
  $("did").textContent = t("did");
  $("settingsL").textContent = t("settings");
  $("soundL").textContent = t("soundL");
  $("slowL").textContent = t("slowL");
  $("familyTitle").textContent = t("family");
  $("familyHelp").textContent = t("familyHelp");
  $("link").textContent = t("link");
  $("unlink").textContent = t("unlink");
  $("openPanel").textContent = t("openPanel");
  $("again").textContent = t("again");
  $("stop").textContent = t("stop");
  $("stepWord").textContent = t("stepWord");
  document.documentElement.lang = lang().slice(0, 2);
  document.querySelectorAll<HTMLButtonElement>("#langs button").forEach((b) => b.classList.toggle("on", b.dataset.lang === lang()));
  void renderChips();
}

document.querySelectorAll<HTMLButtonElement>("#langs button").forEach((b) => b.addEventListener("click", () => {
  langSel.value = b.dataset.lang!;
  void chrome.storage.local.set({ lang: lang() });
  applyLanguage();
  speak(t("hello"));
}));

// ── Speech ───────────────────────────────────────────────────────────────
let lastSpoken = "";
function speak(text: string) {
  lastSpoken = text;
  speechSynthesis.cancel();
  if (!soundBox.checked || !text) return; // Sound off: the text is on screen
  const u = new SpeechSynthesisUtterance(text);
  u.lang = lang();
  u.rate = slowBox.checked ? 0.8 : 1;
  const voice = speechSynthesis.getVoices().find((v) => v.lang.replace("_", "-").startsWith(lang().slice(0, 2)));
  if (voice) u.voice = voice;
  speechSynthesis.speak(u);
}

function say(text: string) {
  result.textContent = text;
  speak(text);
}

function thinking() {
  result.innerHTML = "";
  result.appendChild(Object.assign(document.createElement("span"), { className: "thinking", textContent: t("thinking") }));
}

function showBadge(source: string | undefined) {
  badge.className = "";
  if (source === "remembered") { badge.textContent = t("remembered"); badge.classList.add("mem"); }
  else if (source === "ON_DEVICE" || source === "on_device") { badge.textContent = t("onDevice"); badge.classList.add("on"); }
  else if (source) { badge.textContent = t("cloud"); badge.classList.add("cloud"); }
  badge.hidden = !source;
}

function aiLabel(source: string | undefined): string {
  return source === "on_device" || source === "ON_DEVICE" ? "on_device" : source === "remembered" ? "remembered" : source ? "cloud" : "none";
}

function showGuide(on: boolean) {
  guide.hidden = !on;
  $("settings").hidden = on;
  home.hidden = on;
  goBtn.disabled = on;
}

// ── Firebase ─────────────────────────────────────────────────────────────
function initFirebase() {
  if (!configured) { status.textContent = "Firebase config missing (src/firebase-config.ts)."; return; }
  const app = initializeApp(firebaseConfig);
  firebaseApp = app;
  family.setApp(app);
  // App Check debug provider: prints a debug token to this page's DevTools console.
  (self as unknown as { FIREBASE_APPCHECK_DEBUG_TOKEN: string | boolean }).FIREBASE_APPCHECK_DEBUG_TOKEN = appCheckDebugToken;
  try {
    // reCAPTCHA can't load inside an extension (CSP). With only a debug token,
    // use a provider that never loads it; the debug token is used instead.
    const provider = appCheckSiteKey && appCheckSiteKey !== "REPLACE_ME"
      ? new ReCaptchaV3Provider(appCheckSiteKey)
      : new CustomProvider({ getToken: () => Promise.reject(new Error("No App Check provider: register the debug token")) });
    initializeAppCheck(app, { provider, isTokenAutoRefreshEnabled: true });
  } catch (e) {
    console.error("GUIDO_APPCHECK init failed", e);
  }
  const ai = getAI(app, { backend: new GoogleAIBackend() });
  model = getGenerativeModel(ai, { mode: InferenceMode.PREFER_ON_DEVICE, inCloudParams: { model: cloudModel } });
}

/** Must run inside a user click (Chrome requires a user gesture to download Gemini Nano). */
async function startDeviceModel() {
  if (deviceModelStarted || !model) return;
  deviceModelStarted = true;
  const m = model as unknown as { initializeDeviceModel?: (cb?: (p: number) => void) => Promise<void> };
  if (typeof m.initializeDeviceModel !== "function") return;
  try {
    await m.initializeDeviceModel((p) => { status.textContent = `⬇️ On-device AI: ${Math.round(p * 100)}%`; });
    status.textContent = "";
  } catch (e) {
    console.warn("GUIDO_AI on-device model unavailable, will use cloud", e);
  }
}

async function ask(prompt: string, fn: string): Promise<{ text: string; source?: string }> {
  const t0 = performance.now();
  const res = await Promise.race([
    model!.generateContent(prompt),
    new Promise<never>((_, rej) => setTimeout(() => rej(new Error(`The AI took longer than ${AI_TIMEOUT_MS / 1000} s`)), AI_TIMEOUT_MS)),
  ]);
  const source = (res.response as unknown as { inferenceSource?: string }).inferenceSource;
  console.info(`GUIDO_AI fn=${fn} source=${source} latencyMs=${Math.round(performance.now() - t0)}`);
  showBadge(source);
  return { text: res.response.text(), source };
}

// ── Talking to the page ──────────────────────────────────────────────────
async function resolveTab(): Promise<number | null> {
  if (WIDGET) {
    const id = (await chrome.runtime.sendMessage({ type: "whoami" }).catch(() => null)) as number | null;
    if (id != null) return id;
  }
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab?.id ?? null;
}

/** Message the page; inject the page script once if it's missing (tab open before install/reload). */
async function toContent<T>(msg: ToContent): Promise<T | null> {
  if (tabId == null) tabId = await resolveTab();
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
      status.textContent = "Guido can't reach this page — try reloading it (Cmd+R).";
      return null;
    }
  }
}

// ── Guidance loop ────────────────────────────────────────────────────────
function armStuckTimer() {
  clearTimeout(stuckTimer);
  stuckTimer = setTimeout(() => { if (running) void family.logEvent("stuck", task, pageHost, lang(), aiLabel(lastSource)); }, 60_000);
}

/** Click + page-load events can both fire for one step: keep only the last request. */
function scheduleNext(ms: number) {
  clearTimeout(nextTimer);
  nextTimer = setTimeout(() => void nextStep(), ms);
}

// ── Learned plans (Waylo: "learned plans keep their target app") ─────────
async function learnedPlan(key: string): Promise<PlanStep[] | null> {
  const v = (await chrome.storage.local.get("plans")).plans as Record<string, PlanStep[]> | undefined;
  return v?.[key] ?? null;
}
async function rememberPlan(key: string, steps: PlanStep[]) {
  const v = ((await chrome.storage.local.get("plans")).plans ?? {}) as Record<string, PlanStep[]>;
  delete v[key];
  v[key] = steps;
  await chrome.storage.local.set({ plans: Object.fromEntries(Object.entries(v).slice(-100)) });
}

function setStepLabel() {
  $("stepChip").textContent = plan && plan.length ? `${Math.min(index + 1, plan.length)} ${t("stepOf")} ${plan.length}` : String(done.length + 1);
}

async function previousTask(): Promise<string> {
  if (tabId == null) return "";
  return ((await chrome.storage.session.get(`prev:${tabId}`))[`prev:${tabId}`] as string) ?? "";
}

async function nextStep() {
  if (!running || !model || busy) return;
  if (done.length >= MAX_STEPS) { finish(true); return; }
  busy = true;
  try {
    setStepLabel();
    $("taskName").textContent = task;
    typeChip.hidden = true;
    thinking();
    const scan = await toContent<Extract<FromContent, { type: "scanResult" }>>({ type: "scan" });
    if (!scan) { finish(false, t("noPage")); return; }
    lastElements = scan.elements;
    try { pageHost = new URL(scan.url).hostname; } catch { pageHost = ""; }

    // 1) Plan once (or reuse a plan that worked before).
    if (!plan) {
      const key = planKey(scan.url, task, lang());
      const saved = await learnedPlan(key);
      if (saved) {
        plan = saved; learned = true; index = 0;
        showBadge("remembered");
        console.info(`GUIDO_PLAN learned plan reused (${saved.length} steps) for ${key}`);
      } else {
        result.textContent = t("planning");
        const { text } = await ask(planPrompt(task, scan.title, scan.url, scan.elements, lang(), await previousTask()), "plan");
        const parsed = parsePlan(text);
        if (parsed?.clarify) { askClarify(parsed.clarify); return; }
        plan = parsed?.steps ?? [];
        index = 0;
        console.info(`GUIDO_PLAN ${plan.length} steps: ${plan.map((p) => p.target).join(" → ")}`);
      }
    }
    if (plan.length && index >= plan.length) { finish(true); return; }

    // 2) Find the step on the page locally. Look a couple of steps ahead in
    //    case the user already did one (or a page skipped it).
    let match = null as ReturnType<typeof findElement>;
    let keyStep = false; // a step with nothing to click ("Press Enter")
    for (let k = index; plan.length && k < Math.min(index + 3, plan.length); k++) {
      if (!plan[k].target.trim()) { if (k === index) { keyStep = true; break; } continue; }
      const m = findElement(plan[k].target, scan.elements, plan[k].controlKind);
      if (m) { match = m; if (k !== index) console.info(`GUIDO_PLAN skipped ahead ${index + 1} → ${k + 1}`); index = k; break; }
    }
    setStepLabel();
    armStuckTimer();

    if (keyStep && plan) {
      // Nothing to point at: say it and wait for Enter (or a page load / "I did it").
      lastInstruction = plan[index].instruction;
      typeChip.hidden = true;
      navAdvance = true;
      await toContent({ type: "waitEnter" });
      say(lastInstruction);
      console.info(`GUIDO_MATCH step ${index + 1} is instruction-only: "${lastInstruction}"`);
    } else if (match && plan) {
      const step = plan[index];
      lastInstruction = step.instruction;
      const typeText = step.action === "type" ? step.text : "";
      typeChip.textContent = typeText; typeChip.hidden = !typeText;
      console.info(`GUIDO_MATCH local step ${index + 1}: "${step.target}" → "${match.best.label}" score=${match.score} alternates=${match.alternates.length}`);
      if (match.alternates.length) {
        await whichOne([match.best, ...match.alternates].map((e) => e.n), scan.url, step.instruction, typeText, scan.elements);
      } else {
        const ok = await toContent<{ ok: boolean }>({ type: "point", n: match.best.n, label: step.instruction, step: index + 1, typeText });
        if (!ok?.ok) status.textContent = t("lost");
        say(step.instruction);
      }
    } else {
      // 3) Not on this page as planned: ask the AI for just this step.
      usedFallback = true;
      const { text, source } = await ask(nextStepPrompt(task, scan.title, scan.url, scan.elements, done, lang()), "nextStep");
      const step = parseNextStep(text, scan.elements.length);
      if (!step) { finish(false, t("fail")); return; }
      if (step.number === 0) { finish(true, step.instruction); return; }
      lastInstruction = step.instruction;
      lastSource = source ?? "";
      step.choices = lookAlikeChoices(step, scan.elements);
      console.info(`GUIDO_AI step n=${step.number} action=${step.action} choices=[${step.choices}] "${step.instruction}"`);
      const typeText = step.action === "type" ? step.text ?? "" : "";
      typeChip.textContent = typeText; typeChip.hidden = !typeText;
      if (step.choices.length >= 2) await whichOne(step.choices, scan.url, step.instruction, typeText, scan.elements);
      else {
        const ok = await toContent<{ ok: boolean }>({ type: "point", n: step.number, label: step.instruction, step: done.length + 1, typeText });
        if (!ok?.ok) status.textContent = t("lost");
        say(step.instruction);
      }
    }
    status.textContent = status.textContent === t("lost") ? status.textContent : "";
    await saveRun();
  } catch (e) {
    console.error("GUIDO_AI fn=nextStep source=FAILED", e);
    finish(false, t("fail"));
    status.textContent = "Error: " + String((e as Error)?.message ?? e).slice(0, 160);
  } finally {
    busy = false;
  }
}

/** "Which one?" — remembered pick first, otherwise numbered circles. */
async function whichOne(ns: number[], url: string, instruction: string, typeText: string, els: PageElement[]) {
  const key = pickKey(url, instruction);
  const picks = ((await chrome.storage.local.get("picks")).picks ?? {}) as Record<string, string>;
  const remembered = ns.find((n) => els[n - 1]?.label && els[n - 1].label === picks[key]);
  if (remembered) {
    showBadge("remembered");
    await toContent({ type: "point", n: remembered, label: instruction, step: (plan ? index : done.length) + 1, typeText });
    say(instruction);
  } else {
    pendingPick = { key, choices: ns };
    await toContent({ type: "choices", ns, label: `${instruction} ${t("which")}` });
    say(`${instruction} ${t("which")}`);
  }
}

/** The planner asked a question (Waylo's "clarify"): show it, let the user type or say the answer. */
function askClarify(question: string) {
  clarifyFor = task;
  running = false;
  plan = null;
  void saveRun();
  void toContent({ type: "clear" });
  showGuide(false);
  $("hello").textContent = question;
  taskBox.value = "";
  taskBox.placeholder = t("clarifyHint");
  taskBox.focus();
  speak(question);
}

async function start(text: string) {
  const typed = text.trim();
  if (!typed) { taskBox.focus(); return; }
  task = clarifyFor ? `${clarifyFor}. ${typed}` : typed;
  clarifyFor = null;
  taskBox.placeholder = t("placeholder");
  if (!configured || !model) { say(t("notConfigured")); return; }
  void startDeviceModel(); // user gesture → allowed to start the Nano download
  safeCard.hidden = true;
  formList.replaceChildren();
  $("formTitle").hidden = true;
  tabId = tabId ?? (await resolveTab());
  try { pageHost = new URL((await chrome.tabs.get(tabId!)).url ?? "").hostname; } catch { pageHost = ""; }
  void family.logEvent("task_started", task, pageHost, lang(), "none");
  await remember(typed);
  running = true;
  done = [];
  plan = null; index = 0; learned = false; usedFallback = false;
  showGuide(true);
  await saveRun();
  await nextStep();
}

function finish(success: boolean, message?: string) {
  if (running && success) {
    void family.logEvent("task_completed", task, pageHost, lang(), aiLabel(lastSource));
    void toContent({ type: "celebrate", text: t("celebrate") });
    // Remember a plan that worked as planned; remember the task for follow-ups.
    if (plan && plan.length && !learned && !usedFallback) {
      void chrome.tabs.get(tabId!).then((tab) => rememberPlan(planKey(tab.url ?? "https://" + pageHost, task, lang()), plan!)).catch(() => {});
    }
    if (tabId != null) void chrome.storage.session.set({ [`prev:${tabId}`]: task });
  } else {
    void toContent({ type: "clear" });
  }
  clearTimeout(stuckTimer);
  clearTimeout(nextTimer);
  pendingPick = null;
  running = false;
  void saveRun();
  showGuide(false);
  taskBox.value = "";
  const msg = success ? `${message || t("celebrate") + "."} ${t("anything")}` : message ?? t("stopped");
  $("hello").textContent = msg;
  speak(msg);
}

/** "I did it": for clicks the page didn't report (menus, custom widgets). */
/** The page changed while an instruction-only step was showing: that step is done. */
function advanceAfterNavigation() {
  if (!navAdvance) return;
  navAdvance = false;
  done.push(lastInstruction || plan?.[index]?.instruction || "page changed");
  if (plan && index < plan.length) index++;
}

function markDone() {
  navAdvance = false;
  if (!running) return;
  clearTimeout(stuckTimer);
  void toContent({ type: "clear" });
  done.push(lastInstruction);
  index++;
  void saveRun();
  scheduleNext(300);
}

// ── Recent tasks + suggestions (like the Mac app's Recent list) ──────────
interface Recent { task: string; host: string }
async function remember(text: string) {
  const v = await chrome.storage.local.get("recent");
  const list = ((v.recent ?? []) as Recent[]).filter((r) => !(r.task.toLowerCase() === text.toLowerCase() && r.host === pageHost));
  list.unshift({ task: text, host: pageHost });
  await chrome.storage.local.set({ recent: list.slice(0, 20) });
}

async function renderChips() {
  const box = $("chips");
  box.replaceChildren();
  let host = pageHost;
  if (!host && tabId != null) { try { host = new URL((await chrome.tabs.get(tabId)).url ?? "").hostname; } catch { /* */ } }
  const recent = (((await chrome.storage.local.get("recent")).recent ?? []) as Recent[]);
  const mine = recent.filter((r) => r.host === host).slice(0, 3).map((r) => r.task);
  box.hidden = mine.length === 0;
  if (!mine.length) return;
  box.append(t("recentL") + " ");
  for (const text of mine) {
    const b = document.createElement("button");
    b.textContent = text;
    b.addEventListener("click", () => { taskBox.value = text; void start(text); });
    box.appendChild(b);
  }
}

// ── Voice input (the Mac app's mic) ──────────────────────────────────────
type Rec = { lang: string; interimResults: boolean; start(): void; stop(): void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null; onend: (() => void) | null };
const SR = (window as unknown as { webkitSpeechRecognition?: new () => Rec; SpeechRecognition?: new () => Rec });
const RecCtor = SR.SpeechRecognition ?? SR.webkitSpeechRecognition;
let rec: Rec | null = null;
micBtn.hidden = !RecCtor;
micBtn.addEventListener("click", () => {
  if (!RecCtor) return;
  if (rec) { rec.stop(); return; }
  rec = new RecCtor();
  rec.lang = lang();
  rec.interimResults = true;
  micBtn.classList.add("listening");
  status.textContent = t("listening");
  rec.onresult = (e) => {
    taskBox.value = Array.from(e.results).map((r) => r[0].transcript).join(" ");
  };
  rec.onerror = (e) => {
    console.warn("GUIDO_MIC", e.error);
    status.textContent = t("micOff");
  };
  rec.onend = () => {
    micBtn.classList.remove("listening");
    rec = null;
    if (status.textContent === t("listening")) status.textContent = "";
    if (taskBox.value.trim()) void start(taskBox.value);
  };
  try { rec.start(); } catch { status.textContent = t("micOff"); micBtn.classList.remove("listening"); rec = null; }
});

// ── Is this page safe? ───────────────────────────────────────────────────
function showVerdict(v: Verdict) {
  const title = v.risk === "safe" ? t("safeTitle") : v.risk === "careful" ? t("carefulTitle") : t("dangerTitle");
  safeCard.className = "card " + v.risk;
  safeCard.replaceChildren(
    Object.assign(document.createElement("span"), { className: "t", textContent: title }),
    [v.reason, v.todo].filter(Boolean).join("\n"),
  );
  safeCard.hidden = false;
  requestAnimationFrame(() => safeCard.scrollIntoView({ behavior: "smooth", block: "nearest" }));
  speak([title, v.reason, v.todo].filter(Boolean).join(". "));
  if (v.risk === "danger") {
    void toContent({ type: "warn", text: `${title} · ${v.reason}` });
    void family.logEvent("scam_warning", "", pageHost, lang(), "none");
  }
}

function cardThinking() {
  safeCard.hidden = false;
  safeCard.className = "card";
  safeCard.textContent = t("thinking");
}

$("safe").addEventListener("click", async () => {
  formList.replaceChildren(); $("formTitle").hidden = true;
  const facts = await toContent<Extract<FromContent, { type: "pageFactsResult" }>>({ type: "pageFacts" });
  if (!facts) { say(t("noPage")); return; }
  try { pageHost = new URL(facts.url).hostname; } catch { pageHost = ""; }
  const fill = (s: string, x = "", y = "") => s.replace("{x}", x).replace("{y}", y);
  const local = webCheck(facts) ?? textCheck(`${facts.title}\n${facts.text}`);
  if (local?.level === "danger") {
    console.info(`GUIDO_SAFE local DANGER why=${local.why} phrase=${local.phrase} detail=${local.detail ?? ""}`);
    const reason = local.why === "brand" ? fill(t("dangerBrand"), local.phrase, local.detail)
      : local.why === "card" ? t("dangerCard")
      : local.why === "otp-domain" ? fill(t("dangerOtp"), "", local.detail)
      : fill(t("dangerLocal"), local.phrase.toUpperCase());
    showVerdict({ risk: "danger", reason, todo: t("dangerDo") });
    return;
  }
  const careful: Verdict | null = local ? { risk: "careful", reason: t("carefulLocal"), todo: "" } : null;
  if (!model) { showVerdict(careful ?? { risk: "careful", reason: t("unknown"), todo: "" }); return; }
  void startDeviceModel();
  cardThinking();
  try {
    const { text } = await ask(safetyPrompt(facts, lang()), "safety");
    const v = parseVerdict(text);
    // The AI may raise amber to red, never lower it.
    showVerdict(v?.risk === "danger" ? v : careful ?? v ?? { risk: "careful", reason: t("unknown"), todo: "" });
  } catch (e) {
    console.error("GUIDO_AI fn=safety source=FAILED", e);
    showVerdict(careful ?? { risk: "careful", reason: t("unknown"), todo: "" });
  }
});

// ── Explain this page (the Android app's "Read this to me", for the web) ──
$("explain").addEventListener("click", async () => {
  formList.replaceChildren(); $("formTitle").hidden = true;
  const facts = await toContent<Extract<FromContent, { type: "pageFactsResult" }>>({ type: "pageFacts" });
  if (!facts) { say(t("noPage")); return; }
  cardThinking();
  if (facts.text.length < 40) { safeCard.textContent = t("explainEmpty"); speak(t("explainEmpty")); return; }
  if (!model) { safeCard.textContent = t("notConfigured"); return; }
  void startDeviceModel();
  try {
    const { text } = await ask(explainPagePrompt(facts.title, facts.url, facts.text, lang()), "explainPage");
    safeCard.textContent = text.trim();
    speak(text.trim());
  } catch (e) {
    console.error("GUIDO_AI fn=explainPage source=FAILED", e);
    safeCard.textContent = t("fail");
  }
});

// ── Explain this form ────────────────────────────────────────────────────
$("form").addEventListener("click", async () => {
  safeCard.hidden = true;
  const res = await toContent<Extract<FromContent, { type: "formFieldsResult" }>>({ type: "formFields" });
  formList.replaceChildren();
  $("formTitle").hidden = true;
  if (!res) { say(t("noPage")); return; }
  if (!res.fields.length) { cardThinking(); safeCard.textContent = t("noFields"); speak(t("noFields")); return; }
  const items = res.fields.map((f) => {
    const li = document.createElement("li");
    li.tabIndex = 0;
    li.textContent = f.label || f.placeholder || f.type;
    const go = () => void toContent({ type: "pointField", n: f.n, label: li.textContent ?? "" });
    li.addEventListener("click", go);
    li.addEventListener("keydown", (e) => { if (e.key === "Enter") go(); });
    formList.appendChild(li);
    return li;
  });
  $("formTitle").textContent = t("formTitle");
  $("formTitle").hidden = false;
  if (!model) return;
  void startDeviceModel();
  try {
    const title = (await chrome.tabs.get(tabId!)).title ?? "";
    const { text } = await ask(formPrompt(res.fields, title, lang()), "form");
    const explained = parseFormExplain(text, res.fields.length);
    for (const e of explained) {
      const f = res.fields[e.n - 1];
      items[e.n - 1].textContent = `${f.label || f.placeholder || f.type}: ${e.explain}`;
    }
    speak(explained.map((e) => e.explain).join(" "));
  } catch (e) {
    console.error("GUIDO_AI fn=form source=FAILED", e);
  }
});

// ── Family link ──────────────────────────────────────────────────────────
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

// ── Buttons, keys, settings ──────────────────────────────────────────────
goBtn.addEventListener("click", () => void start(taskBox.value));
taskBox.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void start(taskBox.value); }
});
$("did").addEventListener("click", markDone);
$("again").addEventListener("click", () => speak(lastSpoken || result.textContent || ""));
$("stop").addEventListener("click", () => finish(false));
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && running) finish(false); });
$("openPanel").addEventListener("click", async () => {
  if (tabId == null) return;
  try { await chrome.sidePanel.open({ tabId }); } catch (e) { console.warn("GUIDO side panel", e); }
});

langSel.addEventListener("change", () => { void chrome.storage.local.set({ lang: lang() }); applyLanguage(); });
soundBox.addEventListener("change", () => { void chrome.storage.local.set({ sound: soundBox.checked }); if (!soundBox.checked) speechSynthesis.cancel(); });
slowBox.addEventListener("change", () => void chrome.storage.local.set({ slow: slowBox.checked }));

// Messages from the page: a click on the pointed element, or Esc.
chrome.runtime.onMessage.addListener((msg: FromContent, sender) => {
  if (sender.tab?.id !== tabId) return;
  if (msg.type === "escape" && running) { finish(false); return; }
  if (msg.type !== "clicked" || !running) return;
  const label = lastElements[msg.n - 1]?.label ?? "";
  clearTimeout(stuckTimer);
  if (pendingPick && pendingPick.choices.includes(msg.n) && label) {
    const key = pendingPick.key;
    void chrome.storage.local.get("picks").then((v) => {
      const picks = (v.picks ?? {}) as Record<string, string>;
      picks[key] = label;
      return chrome.storage.local.set({ picks: Object.fromEntries(Object.entries(picks).slice(-200)) });
    });
  }
  pendingPick = null;
  navAdvance = false;
  done.push(lastInstruction || label);
  index++;
  void saveRun(); // before the page navigates away and takes this widget with it
  scheduleNext(1200);
});

// Side panel only: the panel outlives navigation, so rescan when the tab reloads.
// (The widget is reloaded with the page and resumes from saved state instead.)
if (!WIDGET) {
  chrome.tabs.onUpdated.addListener((id, info) => {
    if (running && id === tabId && info.status === "complete") { advanceAfterNavigation(); scheduleNext(800); }
  });
  chrome.tabs.onActivated.addListener(({ tabId: id }) => { if (!running) { tabId = id; pageHost = ""; void renderChips(); } });
}

// ── Start up ─────────────────────────────────────────────────────────────
void (async () => {
  initFirebase();
  tabId = await resolveTab();
  const v = await chrome.storage.local.get(["lang", "sound", "slow"]);
  if (v.lang) langSel.value = v.lang as string;
  if (v.sound === false) soundBox.checked = false;
  if (v.slow === true) slowBox.checked = true;
  applyLanguage();
  void renderFamily();
  // Resume a task that was running when the page navigated.
  if (tabId != null) {
    const saved = (await chrome.storage.session.get(runKey()))[runKey()] as Run | undefined;
    if (saved?.running) {
      task = saved.task; done = saved.done; running = true;
      plan = saved.plan ?? null; index = saved.index ?? 0; learned = !!saved.learned; usedFallback = !!saved.fallback;
      navAdvance = !!saved.navAdvance;
      advanceAfterNavigation(); // the page we were waiting for has loaded
      showGuide(true);
      setStepLabel();
      $("taskName").textContent = task;
      thinking();
      scheduleNext(700);
    }
  }
  if (!running && (!WIDGET || new URLSearchParams(location.search).has("focus"))) setTimeout(() => taskBox.focus(), 150);
  reportHeight();
})();
