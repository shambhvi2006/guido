// Guido content script: lists the page's visible interactive elements, draws
// a pulsing red dot + ring on the one to click (or numbered circles for
// "Which one?"), and tells the side panel when the user clicks it.
import type { FromContent, PageElement, ToContent } from "./messages";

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
  Object.assign(layer.style, { position: "fixed", inset: "0", pointerEvents: "none", zIndex: "2147483647" });
  const style = document.createElement("style");
  style.textContent = `
    @keyframes waylo-pulse { 0% { transform: translate(-50%,-50%) scale(1); opacity: 1 }
      70% { transform: translate(-50%,-50%) scale(2.4); opacity: 0 } 100% { opacity: 0 } }
    .waylo-dot { position: fixed; width: 22px; height: 22px; border-radius: 50%; background: #e53935;
      border: 3px solid #fff; transform: translate(-50%,-50%); box-shadow: 0 0 0 2px #e53935; }
    .waylo-pulse { position: fixed; width: 22px; height: 22px; border-radius: 50%; background: #e53935;
      animation: waylo-pulse 1.4s ease-out infinite; }
    .waylo-ring { position: fixed; border: 4px solid #e53935; border-radius: 10px; }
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

function drawPoint(el: Element) {
  layer?.remove();
  layer = null;
  const r = el.getBoundingClientRect();
    const ring = document.createElement("div");
    ring.className = "waylo-ring";
    Object.assign(ring.style, { left: `${r.left - 6}px`, top: `${r.top - 6}px`, width: `${r.width + 12}px`, height: `${r.height + 12}px` });
    ensureLayer().appendChild(ring);
  place(el, "waylo-pulse");
  place(el, "waylo-dot");
}

function point(n: number) {
  clear();
  const el = numbered[n - 1];
  if (!el) return false;
  el.scrollIntoView({ block: "center", behavior: "smooth" });
  redraw = () => drawPoint(el);
  setTimeout(() => redraw?.(), 350); // draw after the scroll settles
  watch(el);
  return true;
}

function choices(ns: number[]) {
  clear();
  const els = ns.map((n) => numbered[n - 1]).filter((e): e is Element => !!e);
  redraw = () => {
    layer?.remove();
    layer = null;
    els.forEach((el, i) => {
      const r = el.getBoundingClientRect();
      const d = place(el, "waylo-num", { left: `${r.left + 4}px`, top: `${r.top + 4}px` });
      d.textContent = String(i + 1);
    });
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

function pointField(n: number): boolean {
  const el = fields[n - 1];
  if (!el) return false;
  clear();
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
  switch (msg.type) {
    case "scan": {
      const res: FromContent = { type: "scanResult", url: location.href, title: document.title, elements: scan() };
      sendResponse(res);
      break;
    }
    case "point": sendResponse({ ok: point(msg.n) }); break;
    case "choices": choices(msg.ns); sendResponse({ ok: true }); break;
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
    case "pointField": sendResponse({ ok: pointField(msg.n) }); break;
  }
  return false;
});
