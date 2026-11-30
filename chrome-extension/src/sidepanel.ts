// Waylo for Chrome: runs in the floating widget on the page (sidepanel.html?mode=widget,
// opened by the toolbar icon or Alt+G) and in Chrome's side panel.
//
// Task → Waylo's planner (POST /plan, the same brain as the Mac app, grounded in
// the page's visible controls) → each step found on the page LOCALLY (matcher.ts)
// → red dot + bubble on the element, spoken → the user clicks/types → next step.
// When Waylo's cloud is busy or offline, an on-device guide (localguide.ts) keeps
// simple tasks working. The task survives page navigation: its state lives in
// chrome.storage.session per tab, and a new widget picks it up.
//
// Built on Guido's Chrome extension by Shambhvi (Apache-2.0, see LICENSE-GUIDO-APACHE-2.0).
import type { FromContent, PageElement, ToContent } from "./messages";
import { type Lang, UI, pickKey, planKey, type PlanStep } from "./prompts";
import { findElement } from "./matcher";
import { textCheck, webCheck, safetyPrompt, parseVerdict, type Verdict } from "./safety";
import * as waylo from "./waylo";
import * as brain from "./brain";
import { localNextStep, searchQuery } from "./localguide";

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

// ── State of the running task (saved per tab so it survives navigation) ──
interface Run {
  task: string; done: string[]; running: boolean; plan: PlanStep[] | null; index: number; learned: boolean; fallback: boolean;
  /** Showing an instruction-only step (Press Enter / go to a site): a page load completes it. */
  navAdvance?: boolean; offline?: boolean; replans?: number;
  /** Where the plan came from (badge), so it survives a page load. */
  source?: string;
}
let navAdvance = false;
let offline = false; // Waylo's cloud unavailable for this task → on-device guide only
let replans = 0;
const MAX_REPLANS = 2;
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
let nextTimer: ReturnType<typeof setTimeout> | undefined;
let stuckTimer: ReturnType<typeof setTimeout> | undefined;
let busy = false;

const runKey = () => `run:${tabId}`;
async function saveRun() {
  if (tabId == null) return;
  if (running) await chrome.storage.session.set({ [runKey()]: { task, done, running, plan, index, learned, fallback: usedFallback, navAdvance, offline, replans, source: badge.hidden ? "" : lastSourceForBadge() } satisfies Run });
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
  $("serverTitle").textContent = t("serverL");
  $("brainL").textContent = t("brainL");
  for (const o of Array.from(($("brain") as HTMLSelectElement).options)) o.text = t(o.value === "waylo" ? "brainWaylo" : "brainFirebase");
  $("saveServer").textContent = t("saveL");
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

/** The source currently shown on the badge (to restore it after a page load). */
function lastSourceForBadge(): string {
  return badge.classList.contains("mem") ? "remembered" : badge.classList.contains("on") ? "on_device" : badge.classList.contains("fb") ? "firebase_cloud" : badge.classList.contains("cloud") ? "cloud" : "";
}

function showBadge(source: string | undefined) {
  badge.className = "";
  if (source === "remembered") { badge.textContent = t("remembered"); badge.classList.add("mem"); }
  else if (source === "ON_DEVICE" || source === "on_device") { badge.textContent = t("onDevice"); badge.classList.add("on"); }
  else if (source === "firebase_cloud") { badge.textContent = t("fbCloud"); badge.classList.add("fb"); }
  else if (source) { badge.textContent = t("cloud"); badge.classList.add("cloud"); }
  badge.hidden = !source;
}

function showGuide(on: boolean) {
  guide.hidden = !on;
  $("settings").hidden = on;
  home.hidden = on;
  goBtn.disabled = on;
}

// ── Waylo cloud errors → what the user sees ──────────────────────────────
/** Message for a failed cloud call, or null when the on-device guide should take over. */
function cloudProblem(e: unknown): string | null {
  const code = e instanceof waylo.WayloError ? e.code : "network";
  console.warn(`WAYLO_CLOUD ${code}: ${(e as Error)?.message ?? e}`);
  if (code === "mismatch") return t("mismatch");
  if (code === "limit") return (e as Error).message || t("limit");
  return null; // quota / network / server / empty → guide on this computer
}

/** Language instruction appended to questions for Waylo's /qa. */
function inLanguage(): string {
  return lang() === "hi-IN" ? " Answer in simple Hindi (Devanagari script)." : lang() === "pa-IN" ? " Answer in simple Punjabi (Gurmukhi script)." : "";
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
  stuckTimer = setTimeout(() => { if (running) { status.textContent = t("stuckHint"); speak(t("stuckHint")); } }, 60_000);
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

/** Point at element n (or show an instruction-only step when n is 0). */
async function showStep(n: number, instruction: string, stepNo: number, typeText: string) {
  lastInstruction = instruction;
  typeChip.textContent = typeText; typeChip.hidden = !typeText;
  if (n <= 0) {
    navAdvance = true; // the next page load, an address change, or "I did it" completes this step
    await toContent({ type: "watchNav" });
  } else {
    navAdvance = false;
    const ok = await toContent<{ ok: boolean }>({ type: "point", n, label: instruction, step: stepNo, typeText });
    if (!ok?.ok) status.textContent = t("lost");
  }
  say(instruction);
}

/** Ask Waylo for a plan; on a cloud problem switch to the on-device guide (or stop with a message). */
async function fetchPlan(scan: { url: string; title: string; elements: PageElement[] }, withDone: boolean): Promise<boolean> {
  result.textContent = t("planning");
  try {
    const r = await brain.plan(task, scan.title, scan.url, scan.elements, lang(), { done: withDone ? done : [], previous: withDone ? "" : await previousTask() });
    if (r.clarify) { askClarify(r.clarify); return false; }
    plan = r.steps; index = 0; learned = false;
    lastSource = r.source;
    showBadge(lastSource);
    return true;
  } catch (e) {
    const msg = cloudProblem(e);
    if (msg) { finish(false, msg); return false; }
    offline = true;
    plan = plan ?? [];
    status.textContent = t("offline");
    showBadge("on_device");
    return true;
  }
}

/** True when a search task has clearly reached its results page. */
function searchFinished(url: string, title: string): boolean {
  const q = searchQuery(task).toLowerCase();
  if (!q || !done.length) return false;
  const u = decodeURIComponent(url.replace(/\+/g, " ")).toLowerCase();
  return u.includes(q) || title.toLowerCase().includes(q);
}

async function nextStep() {
  if (!running || busy) return;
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

    // 1) Plan once (or reuse a plan that worked before on this site).
    if (!plan && !offline) {
      const key = planKey(scan.url, task, lang());
      const saved = await learnedPlan(key);
      if (saved) {
        plan = saved; learned = true; index = 0;
        showBadge("remembered");
        console.info(`WAYLO_PLAN learned plan reused (${saved.length} steps) for ${key}`);
      } else if (!(await fetchPlan(scan, false))) {
        return;
      }
    }
    plan = plan ?? [];

    // A navigation step ("go to youtube.com") is done once we're on that site.
    while (index < plan.length && !plan[index].target && plan[index].awaitURL && pageHost.endsWith(plan[index].awaitURL!.replace(/^https?:\/\//, "").replace(/^www\./, "").split("/")[0])) {
      done.push(plan[index].instruction); index++;
    }
    if (plan.length && index >= plan.length && !offline) {
      if (searchFinished(scan.url, scan.title)) { finish(true); return; } // a search ends on its results page
      // The plan ran out. A plan made before a window opened (Gmail's Compose) may have stopped
      // early: ask once more from THIS page; an empty answer means the task really is done.
      if (replans < MAX_REPLANS && done.length) {
        replans++;
        result.textContent = t("planning");
        try {
          const r = await brain.plan(task, scan.title, scan.url, scan.elements, lang(), { done });
          if (r.steps.length) {
            plan = r.steps; index = 0; learned = false; lastSource = r.source; showBadge(r.source);
            console.info(`WAYLO_PLAN continued after the plan ran out: ${r.steps.map((x) => x.target).join(" → ")}`);
            busy = false; await nextStep(); return;
          }
        } catch { /* nothing more to do */ }
      }
      finish(true); return;
    }

    // 2) Find the step on the page locally. Look a couple of steps ahead in
    //    case the user already did one (or a page skipped it).
    let match = null as ReturnType<typeof findElement>;
    let instructionOnly = false;
    for (let k = index; k < Math.min(index + 3, plan.length); k++) {
      if (!plan[k].target) { if (k === index) { instructionOnly = true; break; } continue; }
      const m = findElement(plan[k].target, scan.elements, plan[k].controlKind);
      if (m) { match = m; if (k !== index) console.info(`WAYLO_PLAN skipped ahead ${index + 1} → ${k + 1}`); index = k; break; }
    }
    setStepLabel();
    armStuckTimer();

    if (instructionOnly) {
      await showStep(0, plan[index].instruction, index + 1, "");
    } else if (match) {
      const step = plan[index];
      const typeText = step.action === "type" ? step.text : "";
      console.info(`WAYLO_MATCH local step ${index + 1}: "${step.target}" → "${match.best.label}" score=${match.score} alternates=${match.alternates.length}`);
      if (match.alternates.length) {
        lastInstruction = step.instruction;
        typeChip.textContent = typeText; typeChip.hidden = !typeText;
        await whichOne([match.best, ...match.alternates].map((e) => e.n), scan.url, step.instruction, typeText, scan.elements);
      } else {
        await showStep(match.best.n, step.instruction, index + 1, typeText);
      }
    } else {
      // 3) Not on this page as planned: re-plan from THIS page (grounded, with what's done)…
      if (searchFinished(scan.url, scan.title)) { finish(true); return; }
      usedFallback = true;
      if (!offline && replans < MAX_REPLANS && done.length) {
        replans++;
        console.info(`WAYLO_PLAN re-planning from ${pageHost} (${replans}/${MAX_REPLANS})`);
        const before = plan;
        if (!(await fetchPlan(scan, true))) return;
        if (!offline && plan !== before && plan.length) { busy = false; await nextStep(); return; }
      }
      // 4) …or let the on-device guide pick the next step.
      if (searchFinished(scan.url, scan.title)) { finish(true); return; }
      const local = localNextStep(task, scan.elements, done, lang());
      if (!local) { finish(false, offline ? t("busy") : t("fail")); return; }
      showBadge("on_device");
      console.info(`WAYLO_LOCAL step n=${local.number} action=${local.action} "${local.instruction}"`);
      await showStep(local.number, local.number ? local.instruction : t("pressEnter"), done.length + 1, local.action === "type" ? local.text : "");
    }
    if (status.textContent !== t("lost") && status.textContent !== t("offline")) status.textContent = "";
    await saveRun();
  } catch (e) {
    console.error("WAYLO nextStep failed", e);
    finish(false, t("fail"));
    status.textContent = "Error: " + String((e as Error)?.message ?? e).slice(0, 160);
  } finally {
    busy = false;
  }
}

/** The page changed while an instruction-only step was showing: that step is done. */
function advanceAfterNavigation() {
  if (!navAdvance) return;
  navAdvance = false;
  done.push(lastInstruction || plan?.[index]?.instruction || "page changed");
  if (plan && index < plan.length && !plan[index].target) index++;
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
  safeCard.hidden = true;
  formList.replaceChildren();
  $("formTitle").hidden = true;
  tabId = tabId ?? (await resolveTab());
  try { pageHost = new URL((await chrome.tabs.get(tabId!)).url ?? "").hostname; } catch { pageHost = ""; }
  await remember(typed);
  running = true;
  done = [];
  plan = null; index = 0; learned = false; usedFallback = false;
  navAdvance = false; offline = false; replans = 0; badge.hidden = true; status.textContent = "";
  showGuide(true);
  await saveRun();
  await nextStep();
}

function finish(success: boolean, message?: string) {
  if (running && success) {
    void toContent({ type: "celebrate", text: t("celebrate") });
    // Remember a Waylo plan that worked as planned; remember the task for follow-ups.
    if (plan && plan.length && !learned && !usedFallback && !offline) {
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
function markDone() {
  if (!running) return;
  clearTimeout(stuckTimer);
  void toContent({ type: "clear" });
  navAdvance = false;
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
  // Second opinion from Gemini Nano, ON THIS COMPUTER ONLY (Firebase AI Logic,
  // ONLY_ON_DEVICE): the page text never goes to the cloud. It may raise the
  // warning to red, never lower what the local rules found.
  const careful: Verdict | null = local ? { risk: "careful", reason: t("carefulLocal"), todo: "" } : null;
  cardThinking();
  safeCard.textContent = t("checkingPrivately");
  const text = await brain.checkPrivately(safetyPrompt(facts, lang()));
  const ai = text ? parseVerdict(text) : null;
  if (ai) showBadge("on_device");
  console.info(`GUIDO_SAFE local=${local?.level ?? "none"} onDevice=${ai?.risk ?? "unavailable"}`);
  if (ai?.risk === "danger") { showVerdict({ ...ai, todo: ai.todo || t("dangerDo") }); return; }
  if (careful) { showVerdict(careful); return; }
  if (ai?.risk === "careful") { showVerdict(ai); return; }
  showVerdict({ risk: "safe", reason: `${t("noSigns")}${ai ? " " + t("checkedOnDevice") : ""}`, todo: t("safeTodo") });
});

// ── Explain this page (the Android app's "Read this to me", for the web) ──
$("explain").addEventListener("click", async () => {
  formList.replaceChildren(); $("formTitle").hidden = true;
  const facts = await toContent<Extract<FromContent, { type: "pageFactsResult" }>>({ type: "pageFacts" });
  if (!facts) { say(t("noPage")); return; }
  cardThinking();
  if (facts.text.length < 40) { safeCard.textContent = t("explainEmpty"); speak(t("explainEmpty")); return; }
  try {
    const text = await brain.ask(
      `I am looking at a web page titled "${facts.title}" (${facts.url}). Here is some of its text:\n` +
      `${facts.text.slice(0, 1500)}\n\nIn 2 or 3 very simple sentences, what is this page for and what can I do here?${inLanguage()}`);
    safeCard.textContent = text;
    speak(text);
  } catch (e) {
    console.error("WAYLO explainPage failed", e);
    safeCard.textContent = cloudProblem(e) ?? t("busy");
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
  try {
    const title = (await chrome.tabs.get(tabId!)).title ?? "";
    const list = res.fields.slice(0, 12).map((f) => `${f.n}. ${f.label || f.placeholder || f.type} (${f.type})`).join("; ");
    const text = await brain.ask(
      `A form on the web page "${title}" asks for: ${list}. In 2 or 3 short, simple sentences, tell me what to fill in. ` +
      `If it asks for an OTP, PIN, CVV or password, warn me to only type it on my own bank's real website and never share it.${inLanguage()}`);
    cardThinking();
    safeCard.textContent = text;
    speak(text);
  } catch (e) {
    console.error("WAYLO form failed", e);
  }
});

// ── Waylo server (settings) ──────────────────────────────────────────────
async function renderServer() {
  const which = await brain.current();
  ($("brain") as HTMLSelectElement).value = which;
  $("serverRow").hidden = which !== "waylo";
  ($("server") as HTMLInputElement).value = await waylo.backendUrl();
  const ok = await brain.health();
  $("serverStatus").textContent = which === "firebase" ? (ok ? t("fbOk") : t("fbBad")) : ok ? t("serverOk") : t("serverBad");
}
$("brain").addEventListener("change", async () => {
  await chrome.storage.local.set({ brain: ($("brain") as HTMLSelectElement).value === "waylo" ? "waylo" : "firebase" });
  void renderServer();
  void brain.warmUp(onNanoProgress); // a user action: Chrome allows the Gemini Nano download now
});
/** Gemini Nano download progress (Firebase brain only). */
function onNanoProgress(pct: number) {
  status.textContent = pct >= 100 ? "" : `${t("nanoDl")} ${pct}%`;
}
$("saveServer").addEventListener("click", async () => {
  const v = ($("server") as HTMLInputElement).value.trim();
  if (v && /^https?:\/\//.test(v)) await chrome.storage.local.set({ backend: v });
  else await chrome.storage.local.remove("backend");
  void renderServer();
});

// ── Buttons, keys, settings ──────────────────────────────────────────────
goBtn.addEventListener("click", () => { void brain.warmUp(onNanoProgress); void start(taskBox.value); });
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
  // They typed AND pressed Enter in one go: the planned "Press Enter" step is already done.
  if (msg.via === "enter" && msg.n > 0 && plan?.[index] && !plan[index].target.trim() && /enter|return/i.test(plan[index].instruction)) {
    done.push(plan[index].instruction);
    index++;
  }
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
  tabId = await resolveTab();
  const v = await chrome.storage.local.get(["lang", "sound", "slow"]);
  if (v.lang) langSel.value = v.lang as string;
  if (v.sound === false) soundBox.checked = false;
  if (v.slow === true) slowBox.checked = true;
  applyLanguage();
  void renderServer();
  // Resume a task that was running when the page navigated.
  if (tabId != null) {
    const saved = (await chrome.storage.session.get(runKey()))[runKey()] as Run | undefined;
    if (saved?.running) {
      task = saved.task; done = saved.done; running = true;
      plan = saved.plan ?? null; index = saved.index ?? 0; learned = !!saved.learned; usedFallback = !!saved.fallback;
      navAdvance = !!saved.navAdvance; offline = !!saved.offline; replans = saved.replans ?? 0;
      if (saved.source) showBadge(saved.source);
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
