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
  "[role=slider]", "[role=switch]", "[role=option]", "[role=combobox]",
  "[contenteditable=true]",
].join(",");
const MAX_ELEMENTS = 120;

let numbered: Element[] = []; // index n-1 → element, from the last scan
/** What the current step is waiting for. */
let watching: { els: Element[]; type: boolean; expect: string; url: string } | null = null;
let typeTimer: ReturnType<typeof setTimeout> | undefined;
let layer: HTMLDivElement | null = null;
let redraw: (() => void) | null = null; // re-applies the current drawing after scroll/resize

/** Text of the elements named by aria-labelledby (Google Maps' search box, many forms). */
function labelledBy(el: Element): string {
  const ids = el.getAttribute("aria-labelledby");
  if (!ids) return "";
  return ids.split(/\s+/).map((id) => document.getElementById(id)?.textContent?.trim() ?? "").filter(Boolean).join(" ");
}

function labelOf(el: Element): string {
  const h = el as HTMLElement;
  const input = el as HTMLInputElement;
  const parts = [
    el.getAttribute("aria-label"),
    labelledBy(el),
    h.innerText,
    (input.labels?.[0] as HTMLElement | undefined)?.innerText,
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

/**
 * An open modal dialog, if any. When one is open, only its contents count —
 * the page behind it can't be clicked anyway (Waylo: "confine the search to
 * the open modal/sheet").
 */
function openModal(): Element | null {
  const candidates = document.querySelectorAll("dialog[open], [role=dialog][aria-modal=true], [role=alertdialog], [aria-modal=true]");
  for (const d of Array.from(candidates).reverse()) {
    if (d.closest("#guido-widget-host")) continue;
    const r = d.getBoundingClientRect();
    if (r.width > 40 && r.height > 40 && isVisible(d)) return d;
  }
  return null;
}

/**
 * Open popups (menus, dropdown lists, pickers). Web apps like Google Sheets and
 * Docs render them at the END of the page, so with a size cap their items would
 * be cut off — exactly when the user needs them. They go first.
 */
function openPopups(root: ParentNode): Element[] {
  return Array.from(root.querySelectorAll("[role=menu], [role=listbox], [role=tree], .goog-menu"))
    .filter((m) => !m.closest("#guido-widget-host") && m.getAttribute("role") !== "menubar" && isVisible(m))
    // A closed dropdown box (Sheets' font list) is also role=listbox: only a real, open list counts.
    .filter((m) => m.getAttribute("role") !== "listbox" || (m.getBoundingClientRect().height > 60 && m.querySelectorAll("[role=option]").length > 1));
}
/** Extra choices that only count inside an open popup (Sheets' chart picker is a grid of cells). */
const POPUP_ONLY = "[role=gridcell], [role=menuitemradio], [role=menuitemcheckbox]";

function scan(): PageElement[] {
  const root = openModal() ?? document;
  const popups = openPopups(root);
  const all = [...Array.from(root.querySelectorAll(SELECTOR)), ...popups.flatMap((p) => Array.from(p.querySelectorAll(POPUP_ONLY)))]
    .filter(isVisible);
  // Drop elements nested inside another candidate with the same label (e.g. <a><span role=button>).
  // Labels computed once: innerText is costly on big apps like Sheets.
  const label = new Map(all.map((el) => [el, labelOf(el)] as const));
  const kept = all.filter((el) => {
    for (let p = el.parentElement; p; p = p.parentElement) if (label.has(p) && label.get(p) === label.get(el)) return false;
    return true;
  });
  const inPopup = (el: Element) => popups.some((p) => p.contains(el));
  const ordered = popups.length ? [...kept.filter(inPopup), ...kept.filter((el) => !inPopup(el))] : kept;
  numbered = ordered.slice(0, MAX_ELEMENTS);
  return numbered.map((el, i) => {
    const r = el.getBoundingClientRect();
    return {
      n: i + 1,
      tag: el.tagName.toLowerCase(),
      role: el.getAttribute("role") ?? (el instanceof HTMLInputElement && el.type === "range" ? "slider" : el instanceof HTMLInputElement && (el.type === "checkbox" || el.type === "radio") ? el.type : ""),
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
    @keyframes waylo-pulse { 0% { transform: translate(-50%,-50%) scale(1); opacity: .6 }
      100% { transform: translate(-50%,-50%) scale(2.2); opacity: 0 } }
    .waylo-dot { position: fixed; width: 14px; height: 14px; border-radius: 50%; background: #E53935;
      border: 2px solid #fff; transform: translate(-50%,-50%); box-shadow: 0 1px 4px rgba(0,0,0,.3); }
    .waylo-pulse { position: fixed; width: 14px; height: 14px; border-radius: 50%; background: #E53935;
      animation: waylo-pulse 1.6s ease-out infinite; }
    .waylo-ring { position: fixed; border: 2px solid #E53935; border-radius: 6px; }
    .waylo-num { position: fixed; width: 22px; height: 22px; border-radius: 50%; background: #E53935; color: #fff;
      font: 600 13px/22px -apple-system, system-ui, sans-serif; text-align: center; transform: translate(-50%,-50%);
      box-shadow: 0 1px 4px rgba(0,0,0,.3); }
    .waylo-tip { position: fixed; max-width: min(300px, 86vw); padding: 8px 10px; border-radius: 8px;
      background: #fff; color: #1F2328; font: 500 14px/1.4 -apple-system, "Segoe UI", system-ui, "Noto Sans Devanagari", "Noto Sans Gurmukhi", sans-serif;
      border: 1px solid #E4DFD8; box-shadow: 0 4px 16px rgba(0,0,0,.14); }
    .waylo-tip b { color: #E53935; font-weight: 600; margin-right: 6px; }
    .waylo-tip .type { display: block; margin-top: 6px; padding: 2px 6px; border-radius: 4px; background: #F6F4F1;
      font: 600 13px/1.5 ui-monospace, Menlo, monospace; }
    .waylo-warn { position: fixed; left: 0; right: 0; top: 0; padding: 8px 16px; text-align: center; pointer-events: auto;
      background: #B42318; color: #fff; font: 600 14px/1.4 -apple-system, system-ui, sans-serif; }
    .waylo-warn button { margin-left: 12px; font: 500 13px system-ui; padding: 2px 10px; border-radius: 6px; border: 1px solid rgba(255,255,255,.6);
      background: none; color: #fff; cursor: pointer; }
    .waylo-toast { position: fixed; left: 50%; bottom: 24px; transform: translateX(-50%); padding: 8px 16px; border-radius: 8px;
      background: #1F2328; color: #fff; font: 500 14px/1.4 -apple-system, system-ui, sans-serif; }`;
  layer.appendChild(style);
  document.documentElement.appendChild(layer);
  return layer;
}

function clear() {
  redraw = null;
  layer?.remove();
  layer = null;
  watching = null;
  clearTimeout(typeTimer);
}

function place(el: Element, cls: string, extra: Partial<CSSStyleDeclaration> = {}): HTMLDivElement {
  const r = el.getBoundingClientRect();
  const d = document.createElement("div");
  d.className = cls;
  Object.assign(d.style, { left: `${r.left + r.width / 2}px`, top: `${r.top + r.height / 2}px` }, extra);
  ensureLayer().appendChild(d);
  return d;
}

/**
 * Wait for the user to do the step. Listeners sit on the window in the capture
 * phase, so sites that stop clicks from bubbling can't hide them from us.
 *  - click steps: a click/tap on (or inside) the target; for a text box, just
 *    clicking into it (focus) counts.
 *  - type steps: Enter, leaving the box, or having typed the words we showed.
 *  - any step: the page address changing (links, single-page apps) counts.
 */
function watch(els: Element[], typeText = "") {
  watching = { els, type: !!typeText && els.some(isTextField), expect: typeText.toLowerCase().trim(), url: location.href };
}

function hit(target: EventTarget | null): Element | null {
  if (!watching || !(target instanceof Node)) return null;
  for (const el of watching.els) {
    if (el === target || el.contains(target)) return el;
    if (target instanceof HTMLLabelElement && target.control === el) return el;
  }
  return null;
}

function report(el?: Element, via: "enter" | "" = "") {
  if (!watching) return;
  const n = el ? numbered.indexOf(el) + 1 : 0;
  console.info(`GUIDO_PAGE step done (n=${n}${via ? `, ${via}` : ""})`);
  clear();
  chrome.runtime.sendMessage({ type: "clicked", n, ...(via ? { via } : {}) } satisfies FromContent).catch(() => {});
}

addEventListener("pointerdown", (e) => {
  if (!isCurrent() || !watching || watching.type) return;
  const el = hit(e.target);
  if (el) report(el);
}, true);
addEventListener("click", (e) => {
  if (!isCurrent() || !watching || watching.type) return;
  const el = hit(e.target);
  if (el) report(el);
}, true);
addEventListener("focusin", (e) => {
  if (!isCurrent() || !watching || watching.type) return;
  const el = hit(e.target);
  if (el && isTextField(el)) report(el);
}, true);
addEventListener("keydown", (e) => {
  if (!isCurrent() || !watching || e.key !== "Enter") return;
  const el = hit(e.target);
  if (el) report(el, "enter");
  // An instruction-only step ("Press Enter" after typing in Sheets' Name box): any Enter completes it.
  else if (!watching.els.length) report(undefined, "enter");
}, true);
addEventListener("change", (e) => {
  if (!isCurrent() || !watching) return;
  const el = hit(e.target);
  if (el) report(el);
}, true);
addEventListener("input", (e) => {
  if (!isCurrent() || !watching || !watching.type) return;
  const el = hit(e.target);
  if (!el) return;
  const v = (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement ? el.value : (el as HTMLElement).innerText).toLowerCase().trim();
  clearTimeout(typeTimer);
  if (!v) return;
  // Typed what we asked for → done a moment after they stop; otherwise wait longer.
  const ok = watching.expect && v.includes(watching.expect);
  typeTimer = setTimeout(() => { if (watching) report(el); }, ok ? 900 : 4000);
}, true);
// Links, form posts that don't reload, single-page apps: the address changes.
setInterval(() => {
  if (isCurrent() && watching && location.href !== watching.url) report(watching.els[0]);
}, 600);

let tipText = "";
let tipStep = 0;
let tipType = "";

/** Speech bubble next to the target: "Step 2 · Click Search", plus what to type. */
function drawTip(r: DOMRect) {
  if (!tipText) return;
  const tip = document.createElement("div");
  tip.className = "waylo-tip";
  if (tipStep) tip.appendChild(Object.assign(document.createElement("b"), { textContent: `${tipStep}.` }));
  tip.appendChild(document.createTextNode(tipText));
  if (tipType) tip.appendChild(Object.assign(document.createElement("span"), { className: "type", textContent: tipType }));
  ensureLayer().appendChild(tip);
  const tr = tip.getBoundingClientRect();
  const below = r.bottom + 10 + tr.height < innerHeight;
  const top = below ? r.bottom + 10 : Math.max(8, r.top - tr.height - 10);
  const left = Math.max(8, Math.min(innerWidth - tr.width - 8, r.left + r.width / 2 - tr.width / 2));
  Object.assign(tip.style, { top: `${top}px`, left: `${left}px` });
}

function drawPoint(el: Element) {
  layer?.remove();
  layer = null;
  const r = el.getBoundingClientRect();
  const ring = document.createElement("div");
  ring.className = "waylo-ring";
  Object.assign(ring.style, { left: `${r.left - 4}px`, top: `${r.top - 4}px`, width: `${r.width + 8}px`, height: `${r.height + 8}px` });
  ensureLayer().appendChild(ring);
  // On a text box, put the dot at its right end so it doesn't cover the text.
  // Don't cover what the user needs to read: text boxes get the dot at their
  // right end, small buttons/links on their top-right corner.
  const dotAt = isTextField(el) && r.width > 80 ? { left: `${r.right - 14}px` }
    : r.width < 160 || r.height < 48 ? { left: `${r.right}px`, top: `${r.top}px` } : {};
  place(el, "waylo-pulse", dotAt);
  place(el, "waylo-dot", dotAt);
  drawTip(r);
  widget.keepClearOf(r);
}

/** Red banner across the top of a page Waylo thinks is a scam. */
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
  l.appendChild(Object.assign(document.createElement("div"), { className: "waylo-toast", textContent: text }));
  setTimeout(() => { if (layer === l) clear(); }, 2200);
}

function point(n: number, label = "", step = 0, typeText = "") {
  clear();
  tipText = label; tipStep = step; tipType = typeText;
  const el = numbered[n - 1];
  if (!el) return false;
  el.scrollIntoView({ block: "center", behavior: "smooth" });
  redraw = () => drawPoint(el);
  setTimeout(() => redraw?.(), 350); // draw after the scroll settles
  watch([el], typeText);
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
      Object.assign(ring.style, { left: `${r.left - 3}px`, top: `${r.top - 3}px`, width: `${r.width + 6}px`, height: `${r.height + 6}px` });
      ensureLayer().appendChild(ring);
      const d = place(el, "waylo-num", { left: `${r.left + 4}px`, top: `${r.top + 4}px` });
      d.textContent = String(i + 1);
    });
    if (els[0]) drawTip(els[0].getBoundingClientRect());
  };
  redraw();
  watch(els);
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
    // Instruction-only step ("Press Return", "Go to …"): done when the address changes.
    // Full page loads resume from saved state; this catches single-page apps (YouTube, Maps…).
    case "watchNav": clear(); watching = { els: [], type: false, expect: "", url: location.href }; sendResponse({ ok: true }); break;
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
