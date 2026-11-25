// Guido content script: lists the page's visible interactive elements, draws
// a pulsing red dot + ring on the one to click (or numbered circles for
// "Which one?"), and tells the side panel when the user clicks it.
import type { FromContent, PageElement, ToContent } from "./messages";
import * as widget from "./widget-host";

// If this script is injected again (or an old copy survives an extension
// reload), only the newest copy answers messages.
const G = globalThis as unknown as { __guidoGen?: number };
const MY_GEN = (G.__guidoGen = (G.__guidoGen ?? 0) + 1);
const isCurrent = () => G.__guidoGen === MY_GEN;

const SELECTOR = [
  "button", "a[href]", "input:not([type=hidden]):not([type=password])", "select", "textarea", "summary",
  "[role=button]", "[role=link]", "[role=tab]", "[role=menuitem]", "[role=checkbox]", "[role=radio]",
  "[contenteditable=true]",
].join(",");
const MAX_ELEMENTS = 80;

let numbered: Element[] = []; // index n-1 → element, from the last scan
let watched = new Set<Element>();
let layer: HTMLDivElement | null = null;
let redraw: (() => void) | null = null; // re-applies the current drawing after scroll/resize

function labelOf(el: Element): string {
  const h = el as HTMLElement;
  const input = el as HTMLInputElement;
  const parts = [
    el.getAttribute("aria-label"),
    h.innerText,
    input.placeholder,
    el.getAttribute("title"),
    el.getAttribute("alt"),
    el.querySelector("img[alt]")?.getAttribute("alt"),
    input.type === "submit" || input.type === "button" ? input.value : null,
    el.getAttribute("name"),
  ];
  const text = parts.find((p) => p && p.trim().length > 0) ?? "";
  return text.replace(/\s+/g, " ").trim().slice(0, 80);
}

function isVisible(el: Element): boolean {
  const r = el.getBoundingClientRect();
  if (r.width < 4 || r.height < 4) return false;
  if (r.bottom < 0 || r.right < 0 || r.top > innerHeight || r.left > innerWidth) return false;
  const cs = getComputedStyle(el);
  return cs.visibility !== "hidden" && cs.display !== "none" && Number(cs.opacity) > 0.05;
}

const TEXT_TYPES = new Set(["", "text", "search", "email", "tel", "url", "number"]);
function isTextField(el: Element): boolean {
  if (el instanceof HTMLTextAreaElement) return true;
  if (el instanceof HTMLInputElement) return TEXT_TYPES.has(el.type);
  return (el as HTMLElement).isContentEditable;
}
/** Empty or filled — we look at the length only, never send the text. */
function fieldState(el: Element): "empty" | "filled" {
  const v = el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement ? el.value : (el as HTMLElement).innerText;
  return v.trim().length > 0 ? "filled" : "empty";
}

function scan(): PageElement[] {
  const all = Array.from(document.querySelectorAll(SELECTOR)).filter(isVisible);
  // Drop elements nested inside another candidate with the same label (e.g. <a><span role=button>).
  const kept = all.filter((el) => !all.some((o) => o !== el && o.contains(el) && labelOf(o) === labelOf(el)));
  numbered = kept.slice(0, MAX_ELEMENTS);
  return numbered.map((el, i) => {
    const r = el.getBoundingClientRect();
    return {
      n: i + 1,
      tag: el.tagName.toLowerCase(),
      role: el.getAttribute("role") ?? "",
      label: labelOf(el),
      x: Math.round(r.left + r.width / 2),
      y: Math.round(r.top + r.height / 2),
      w: Math.round(r.width),
      h: Math.round(r.height),
      ...(isTextField(el) ? { field: fieldState(el) } : {}),
    };
  });
}

function ensureLayer(): HTMLDivElement {
  if (layer && document.contains(layer)) return layer;
  layer = document.createElement("div");
  layer.id = "waylo-layer";
  // Just below the Guido widget, so the spotlight never dims the widget itself.
  Object.assign(layer.style, { position: "fixed", inset: "0", pointerEvents: "none", zIndex: "2147483645" });
  const style = document.createElement("style");
  style.textContent = `
    @keyframes waylo-pulse { 0% { transform: translate(-50%,-50%) scale(1); opacity: 1 }
      70% { transform: translate(-50%,-50%) scale(2.4); opacity: 0 } 100% { opacity: 0 } }
    .waylo-dot { position: fixed; width: 22px; height: 22px; border-radius: 50%; background: #e53935;
      border: 3px solid #fff; transform: translate(-50%,-50%); box-shadow: 0 0 0 2px #e53935; }
    .waylo-pulse { position: fixed; width: 22px; height: 22px; border-radius: 50%; background: #e53935;
      animation: waylo-pulse 1.4s ease-out infinite; }
    .waylo-ring { position: fixed; border: 4px solid #F28C28; border-radius: 12px;
      box-shadow: 0 0 0 4px rgba(229,57,53,.55), 0 0 0 9999px rgba(15,20,30,.28); transition: all .3s ease;
      animation: waylo-in .3s ease-out; }
    @keyframes waylo-in { from { opacity: 0; transform: scale(1.15) } to { opacity: 1; transform: none } }
    .waylo-tip { position: fixed; max-width: min(340px, 86vw); padding: 12px 16px 12px 14px; border-radius: 16px;
      background: #FFF8F0; color: #16212E; font: 600 18px/1.35 system-ui, "Noto Sans Devanagari", "Noto Sans Gurmukhi", sans-serif;
      box-shadow: 0 12px 34px rgba(10,15,25,.35); border: 3px solid #F28C28; animation: waylo-tip .35s cubic-bezier(.2,.9,.3,1.3); }
    .waylo-tip b { display: inline-block; margin-right: 8px; padding: 2px 10px; border-radius: 999px; background: #E53935; color: #fff;
      font-size: 14px; vertical-align: 2px; }
    .waylo-tip .type { display: block; margin-top: 8px; padding: 6px 10px; border-radius: 10px; background: #FDE7CF;
      font: 700 18px/1.3 ui-monospace, monospace; color: #1A1206; }
    @keyframes waylo-tip { from { opacity: 0; transform: translateY(8px) scale(.95) } to { opacity: 1; transform: none } }
    .waylo-confetti { position: fixed; top: -12px; width: 10px; height: 16px; border-radius: 3px; animation: waylo-fall linear forwards; }
    @keyframes waylo-fall { to { transform: translate(var(--dx), 105vh) rotate(var(--rot)); opacity: .9 } }
    .waylo-warn { position: fixed; left: 0; right: 0; top: 0; padding: 14px 20px; text-align: center; pointer-events: auto;
      background: linear-gradient(100deg, #C62828, #E8504A); color: #fff; font: 800 20px/1.3 system-ui, sans-serif;
      box-shadow: 0 6px 20px rgba(120,0,0,.35); animation: waylo-tip .35s ease-out; }
    .waylo-warn button { margin-left: 14px; font: 700 16px system-ui; padding: 6px 14px; border-radius: 10px; border: 0; cursor: pointer; }
    .waylo-toast { position: fixed; left: 50%; top: 22%; transform: translateX(-50%); padding: 18px 28px; border-radius: 20px;
      background: linear-gradient(100deg, #F28C28, #E86A5B); color: #1A1206; font: 800 26px/1.2 system-ui, sans-serif;
      box-shadow: 0 16px 40px rgba(10,15,25,.35); animation: waylo-tip .4s cubic-bezier(.2,.9,.3,1.3); }
    .waylo-num { position: fixed; width: 40px; height: 40px; border-radius: 50%; background: #e53935; color: #fff;
      border: 3px solid #fff; font: bold 22px/34px system-ui, sans-serif; text-align: center; transform: translate(-50%,-50%); }`;
  layer.appendChild(style);
  document.documentElement.appendChild(layer);
  return layer;
}

function clear() {
  redraw = null;
  layer?.remove();
  layer = null;
  for (const el of watched) {
    el.removeEventListener("click", onWatchedClick, true);
    el.removeEventListener("change", onWatchedClick, true);
    el.removeEventListener("keydown", onWatchedEnter, true);
  }
  watched.clear();
}

function place(el: Element, cls: string, extra: Partial<CSSStyleDeclaration> = {}): HTMLDivElement {
  const r = el.getBoundingClientRect();
  const d = document.createElement("div");
  d.className = cls;
  Object.assign(d.style, { left: `${r.left + r.width / 2}px`, top: `${r.top + r.height / 2}px` }, extra);
  ensureLayer().appendChild(d);
  return d;
}

function watch(el: Element) {
  watched.add(el);
  if (isTextField(el)) {
    // A typing step is done when the user presses Enter or leaves the box with text in it.
    el.addEventListener("change", onWatchedClick, true);
    el.addEventListener("keydown", onWatchedEnter, true);
  } else {
    el.addEventListener("click", onWatchedClick, true);
  }
}

function onWatchedEnter(e: Event) {
  if ((e as KeyboardEvent).key === "Enter") onWatchedClick(e);
}

function onWatchedClick(e: Event) {
  const n = numbered.indexOf(e.currentTarget as Element) + 1;
  clear();
  const msg: FromContent = { type: "clicked", n };
  chrome.runtime.sendMessage(msg).catch(() => {});
}

let tipText = "";
let tipStep = 0;
let tipType = "";

/** Speech bubble next to the target: "Step 2 · Click Search", plus what to type. */
function drawTip(r: DOMRect) {
  if (!tipText) return;
  const tip = document.createElement("div");
  tip.className = "waylo-tip";
  if (tipStep) tip.appendChild(Object.assign(document.createElement("b"), { textContent: String(tipStep) }));
  tip.appendChild(document.createTextNode(tipText));
  if (tipType) tip.appendChild(Object.assign(document.createElement("span"), { className: "type", textContent: "⌨️ " + tipType }));
  ensureLayer().appendChild(tip);
  const tr = tip.getBoundingClientRect();
  const below = r.bottom + 16 + tr.height < innerHeight;
  const top = below ? r.bottom + 16 : Math.max(8, r.top - tr.height - 16);
  const left = Math.max(8, Math.min(innerWidth - tr.width - 8, r.left + r.width / 2 - tr.width / 2));
  Object.assign(tip.style, { top: `${top}px`, left: `${left}px` });
}

function drawPoint(el: Element) {
  layer?.remove();
  layer = null;
  const r = el.getBoundingClientRect();
  const ring = document.createElement("div");
  ring.className = "waylo-ring";
  Object.assign(ring.style, { left: `${r.left - 6}px`, top: `${r.top - 6}px`, width: `${r.width + 12}px`, height: `${r.height + 12}px` });
  ensureLayer().appendChild(ring);
  // On a text box, put the dot at its right end so it doesn't cover the text.
  const dotAt = isTextField(el) && r.width > 80 ? { left: `${r.right - 18}px` } : {};
  place(el, "waylo-pulse", dotAt);
  place(el, "waylo-dot", dotAt);
  drawTip(r);
  widget.keepClearOf(r);
}

/** Red banner across the top of a page Guido thinks is a scam. */
function warn(text: string) {
  document.getElementById("guido-warn")?.remove();
  const l = ensureLayer();
  const b = document.createElement("div");
  b.className = "waylo-warn";
  b.id = "guido-warn";
  b.textContent = text;
  const x = Object.assign(document.createElement("button"), { textContent: "OK" });
  x.addEventListener("click", () => b.remove());
  b.appendChild(x);
  l.appendChild(b);
}

function celebrate(text: string) {
  clear();
  const l = ensureLayer();
  const colors = ["#F28C28", "#E53935", "#FFC94A", "#3DDC84", "#4FA3FF", "#B57BFF"];
  for (let i = 0; i < 70; i++) {
    const c = document.createElement("div");
    c.className = "waylo-confetti";
    c.style.left = `${Math.random() * 100}vw`;
    c.style.background = colors[i % colors.length];
    c.style.animationDuration = `${1.6 + Math.random() * 1.6}s`;
    c.style.animationDelay = `${Math.random() * 0.4}s`;
    c.style.setProperty("--dx", `${(Math.random() - 0.5) * 200}px`);
    c.style.setProperty("--rot", `${Math.random() * 720}deg`);
    l.appendChild(c);
  }
  l.appendChild(Object.assign(document.createElement("div"), { className: "waylo-toast", textContent: text }));
  setTimeout(() => { if (layer === l) clear(); }, 3800);
}

function point(n: number, label = "", step = 0, typeText = "") {
  clear();
  tipText = label; tipStep = step; tipType = typeText;
  const el = numbered[n - 1];
  if (!el) return false;
  el.scrollIntoView({ block: "center", behavior: "smooth" });
  redraw = () => drawPoint(el);
  setTimeout(() => redraw?.(), 350); // draw after the scroll settles
  watch(el);
  return true;
}

function choices(ns: number[], label = "") {
  clear();
  tipText = label; tipStep = 0; tipType = "";
  const els = ns.map((n) => numbered[n - 1]).filter((e): e is Element => !!e);
  redraw = () => {
    layer?.remove();
    layer = null;
    els.forEach((el, i) => {
      const r = el.getBoundingClientRect();
      const ring = document.createElement("div");
      ring.className = "waylo-ring";
      Object.assign(ring.style, { left: `${r.left - 4}px`, top: `${r.top - 4}px`, width: `${r.width + 8}px`, height: `${r.height + 8}px`,
        boxShadow: "0 0 0 3px rgba(229,57,53,.45)" });
      ensureLayer().appendChild(ring);
      const d = place(el, "waylo-num", { left: `${r.left + 4}px`, top: `${r.top + 4}px` });
      d.textContent = String(i + 1);
    });
    if (els[0]) drawTip(els[0].getBoundingClientRect());
  };
  redraw();
  els.forEach(watch);
}

// ── Page facts for "Is this page safe?" (visible text only) ─────────────
// Text inside inputs, textareas, selects and editable areas is skipped, so
// anything the user typed never leaves the page. Password fields are never read.
const SKIP = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "TEXTAREA", "INPUT", "SELECT", "OPTION", "TEMPLATE", "SVG"]);
function visibleText(max = 4000): string {
  const out: string[] = [];
  let len = 0;
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      const p = node.parentElement;
      if (!p || SKIP.has(p.tagName) || p.closest("[contenteditable=''],[contenteditable=true],#waylo-layer")) return NodeFilter.FILTER_REJECT;
      if (!node.textContent?.trim()) return NodeFilter.FILTER_SKIP;
      const cs = getComputedStyle(p);
      return cs.display === "none" || cs.visibility === "hidden" ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
    },
  });
  for (let n = walker.nextNode(); n && len < max; n = walker.nextNode()) {
    const t = n.textContent!.replace(/\s+/g, " ").trim();
    out.push(t); len += t.length + 1;
  }
  return out.join(" ").slice(0, max);
}

// ── Form helper ─────────────────────────────────────────────────────────
const FIELD_SELECTOR = "input:not([type=hidden]):not([type=password]):not([type=submit]):not([type=button]):not([type=image]):not([type=reset]), select, textarea";
let fields: Element[] = [];

/** The visible <label> text, aria-label or nearby text of a field — never its value. */
function fieldLabel(el: Element): string {
  const id = el.getAttribute("id");
  const byFor = id ? document.querySelector(`label[for="${CSS.escape(id)}"]`) : null;
  const parentLabel = el.closest("label");
  const labelledBy = el.getAttribute("aria-labelledby")?.split(/\s+/).map((i) => document.getElementById(i)?.innerText ?? "").join(" ");
  const text = [el.getAttribute("aria-label"), labelledBy, (byFor as HTMLElement | null)?.innerText,
    parentLabel ? Array.from(parentLabel.childNodes).filter((c) => c.nodeType === Node.TEXT_NODE).map((c) => c.textContent).join(" ") : null,
    el.getAttribute("title"), el.getAttribute("name")]
    .find((t) => t && t.trim()) ?? "";
  return text.replace(/\s+/g, " ").trim().slice(0, 80);
}

function scanFields() {
  fields = Array.from(document.querySelectorAll(FIELD_SELECTOR)).filter(isVisible).slice(0, 30);
  return fields.map((el, i) => ({
    n: i + 1,
    label: fieldLabel(el),
    placeholder: ((el as HTMLInputElement).placeholder ?? "").slice(0, 60),
    type: el.tagName === "INPUT" ? ((el as HTMLInputElement).type || "text") : el.tagName.toLowerCase(),
  }));
}

function pointField(n: number, label = ""): boolean {
  const el = fields[n - 1];
  if (!el) return false;
  clear();
  tipText = label; tipStep = n; tipType = "";
  el.scrollIntoView({ block: "center", behavior: "smooth" });
  redraw = () => drawPoint(el);
  setTimeout(() => redraw?.(), 350);
  return true;
}

// Keep drawings on their elements while the page scrolls/resizes: hide, then redraw.
let settle: ReturnType<typeof setTimeout> | undefined;
function onMove() {
  if (!redraw) return;
  if (layer) layer.style.display = "none";
  clearTimeout(settle);
  settle = setTimeout(() => redraw?.(), 150);
}
addEventListener("scroll", onMove, { passive: true, capture: true });
addEventListener("resize", onMove, { passive: true });

chrome.runtime.onMessage.addListener((msg: ToContent, _sender, sendResponse) => {
  if (!isCurrent()) return false;
  switch (msg.type) {
    case "scan": {
      const res: FromContent = { type: "scanResult", url: location.href, title: document.title, elements: scan() };
      sendResponse(res);
      break;
    }
    case "point": sendResponse({ ok: point(msg.n, msg.label, msg.step ?? 0, msg.typeText ?? "") }); break;
    case "choices": choices(msg.ns, msg.label ?? ""); sendResponse({ ok: true }); break;
    case "celebrate": celebrate(msg.text); sendResponse({ ok: true }); break;
    case "warn": warn(msg.text); sendResponse({ ok: true }); break;
    case "widget":
      if (msg.action === "toggle") widget.toggle();
      else if (msg.action === "open") widget.setState("open");
      else if (msg.action === "minimize") widget.setState("min");
      else if (msg.action === "close") widget.setState("closed");
      else if (msg.action === "resize" && msg.height) widget.resize(msg.height);
      sendResponse({ ok: true, state: widget.widgetState() });
      break;
    case "clear": clear(); sendResponse({ ok: true }); break;
    case "pageFacts": {
      const fieldLabels = scanFields().map((f) => [f.label, f.placeholder].filter(Boolean).join(" ")).filter(Boolean);
      const res: FromContent = { type: "pageFactsResult", url: location.href, title: document.title, text: visibleText(), fieldLabels };
      sendResponse(res);
      break;
    }
    case "formFields": {
      const res: FromContent = { type: "formFieldsResult", fields: scanFields() };
      sendResponse(res);
      break;
    }
    case "pointField": sendResponse({ ok: pointField(msg.n, msg.label ?? "") }); break;
  }
  return false;
});

// Esc stops guidance (the app listens for this), like the Mac app.
addEventListener("keydown", (e) => {
  if (e.key === "Escape" && isCurrent() && (layer || widget.widgetState() !== "closed")) {
    clear();
    chrome.runtime.sendMessage({ type: "escape" } satisfies FromContent).catch(() => {});
  }
}, true);

widget.restore();
