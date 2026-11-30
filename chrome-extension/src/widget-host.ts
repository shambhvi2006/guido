// The floating Guido widget on the page: a small, draggable card that holds
// the Guido app (sidepanel.html?mode=widget) in an iframe, and folds into a
// round bubble. Lives in a closed shadow root so page CSS can't touch it.
const HOST_ID = "guido-widget-host";
const W = 300;
type State = "open" | "min" | "closed";

let host: HTMLDivElement | null = null;
let shadow: ShadowRoot | null = null;
let frame: HTMLIFrameElement | null = null;
let state: State = "closed";
let side: "right" | "left" = "right";
let frameHeight = 240;
let dragPos: { x: number; y: number } | null = null;
let focusOnOpen = false; // only when the user opened it, not when it comes back after navigation

const CSS = `
  :host { all: initial; }
  .wrap { position: fixed; bottom: 16px; z-index: 2147483646; font-family: -apple-system, "Segoe UI", system-ui, sans-serif; }
  .wrap.right { right: 16px; } .wrap.left { left: 16px; }
  .card { width: ${W}px; max-width: calc(100vw - 24px); border-radius: 12px; background: #fff;
    border: 1px solid #E4DFD8; box-shadow: 0 8px 28px rgba(0,0,0,.14); animation: fade .15s ease-out; }
  @keyframes fade { from { opacity: 0 } to { opacity: 1 } }
  .bar { height: 32px; display: flex; align-items: center; gap: 8px; padding: 0 4px 0 12px; cursor: grab; user-select: none;
    border-bottom: 1px solid #EEE9E2; color: #1F2328; background: #fff; border-radius: 12px 12px 0 0; }
  .bar:active { cursor: grabbing; }
  .logo { width: 9px; height: 9px; border-radius: 50%; background: #E53935; flex: none; }
  .title { font: 600 13px/1 -apple-system, "Segoe UI", system-ui, sans-serif; flex: 1; }
  .btn { width: 26px; height: 26px; border-radius: 6px; border: 0; background: none; color: #6B6F76;
    font: 500 16px/26px system-ui; cursor: pointer; text-align: center; padding: 0; }
  .btn:hover, .btn:focus-visible { background: #F6F4F1; color: #1F2328; outline: none; }
  iframe { display: block; width: 100%; border: 0; background: #fff; border-radius: 0 0 12px 12px; }
  .bubble { width: 44px; height: 44px; border-radius: 50%; border: 1px solid #E4DFD8; cursor: pointer; background: #fff;
    box-shadow: 0 4px 14px rgba(0,0,0,.16); display: grid; place-items: center; }
  .bubble::before { content: ""; width: 14px; height: 14px; border-radius: 50%; background: #E53935; }
  .bubble:hover { box-shadow: 0 6px 18px rgba(0,0,0,.22); }
  .bubble:focus-visible { outline: 2px solid #D9731A; }
`;

function save() {
  chrome.runtime.sendMessage({ type: "setWidget", state }).catch(() => {});
}

function build() {
  document.getElementById(HOST_ID)?.remove(); // an older copy (e.g. before the extension reloaded)
  host = document.createElement("div");
  host.id = HOST_ID;
  shadow = host.attachShadow({ mode: "closed" });
  const style = document.createElement("style");
  style.textContent = CSS;
  shadow.appendChild(style);
  document.documentElement.appendChild(host);
}

function wrap(): HTMLDivElement {
  const w = document.createElement("div");
  w.className = "wrap " + side;
  if (dragPos) Object.assign(w.style, { left: `${dragPos.x}px`, top: `${dragPos.y}px`, right: "auto", bottom: "auto" });
  return w;
}

function render() {
  if (!host || !document.contains(host)) build();
  const root = shadow!;
  root.querySelectorAll(".wrap").forEach((n) => n.remove());
  frame = null;
  if (state === "closed") return;
  const w = wrap();
  if (state === "min") {
    const b = document.createElement("button");
    b.className = "bubble";
    b.title = "Open Waylo";
    b.setAttribute("aria-label", "Open Waylo");
    b.addEventListener("click", () => setState("open"));
    w.appendChild(b);
  } else {
    const card = document.createElement("div");
    card.className = "card";
    const bar = document.createElement("div");
    bar.className = "bar";
    bar.innerHTML = `<span class="logo"></span><span class="title">Waylo</span>`;
    const min = Object.assign(document.createElement("button"), { className: "btn", textContent: "–", title: "Make small" });
    const close = Object.assign(document.createElement("button"), { className: "btn", textContent: "×", title: "Close Waylo" });
    min.addEventListener("click", () => setState("min"));
    close.addEventListener("click", () => setState("closed"));
    bar.append(min, close);
    enableDrag(bar, w);
    frame = document.createElement("iframe");
    frame.src = chrome.runtime.getURL("sidepanel.html?mode=widget" + (focusOnOpen ? "&focus=1" : ""));
    focusOnOpen = false;
    // language-model: lets the card use Gemini Nano (Chrome's Prompt API) inside the page; embedded frames need it.
    frame.allow = "microphone; language-model";
    frame.title = "Waylo";
    setFrameHeight(frame);
    card.append(bar, frame);
    w.appendChild(card);
  }
  root.appendChild(w);
}

/** Frame height (attribute + style). */
function setFrameHeight(f: HTMLIFrameElement) {
  const h = Math.round(Math.min(frameHeight, innerHeight * 0.8));
  f.height = String(h);
  f.style.height = `${h}px`;
}

function enableDrag(handle: HTMLElement, w: HTMLDivElement) {
  handle.addEventListener("pointerdown", (e) => {
    if ((e.target as HTMLElement).closest(".btn")) return;
    const r = w.getBoundingClientRect();
    const dx = e.clientX - r.left, dy = e.clientY - r.top;
    handle.setPointerCapture(e.pointerId);
    const move = (ev: PointerEvent) => {
      const x = Math.max(4, Math.min(innerWidth - r.width - 4, ev.clientX - dx));
      const y = Math.max(4, Math.min(innerHeight - 60, ev.clientY - dy));
      dragPos = { x, y };
      Object.assign(w.style, { left: `${x}px`, top: `${y}px`, right: "auto", bottom: "auto", transition: "none" });
    };
    const up = () => { handle.removeEventListener("pointermove", move); handle.removeEventListener("pointerup", up); w.style.transition = ""; };
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", up);
  });
}

export function setState(s: State) {
  if (s === "open" && state !== "open") focusOnOpen = true;
  state = s;
  render();
  save();
}

export function toggle() {
  setState(state === "open" ? "min" : "open");
}

export function widgetState(): State { return state; }

/** The app inside the iframe reports its content height; grow/shrink smoothly. */
export function resize(height: number) {
  frameHeight = Math.max(80, Math.min(height, 700));
  if (frame) setFrameHeight(frame);
}

/** If the dot's element is under the widget, slide the widget to the other side. */
export function keepClearOf(rect: DOMRect) {
  if (state === "closed" || dragPos || !shadow) return;
  const w = shadow.querySelector(".wrap") as HTMLElement | null;
  if (!w) return;
  const wr = w.getBoundingClientRect();
  const overlaps = !(rect.right < wr.left - 12 || rect.left > wr.right + 12 || rect.bottom < wr.top - 12 || rect.top > wr.bottom + 12);
  if (overlaps) {
    side = side === "right" ? "left" : "right";
    w.className = "wrap " + side;
  }
}

/** On page load: restore the widget if it was open in this tab before navigating. */
export function restore() {
  chrome.runtime.sendMessage({ type: "getWidget" }).then((s: State | undefined) => {
    if (s === "open" || s === "min") { state = s; render(); }
  }).catch(() => {});
}
