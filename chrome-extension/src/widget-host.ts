// The floating Guido widget on the page: a small, draggable card that holds
// the Guido app (sidepanel.html?mode=widget) in an iframe, and folds into a
// round bubble. Lives in a closed shadow root so page CSS can't touch it.
const HOST_ID = "guido-widget-host";
const W = 384;
type State = "open" | "min" | "closed";

let host: HTMLDivElement | null = null;
let shadow: ShadowRoot | null = null;
let frame: HTMLIFrameElement | null = null;
let state: State = "closed";
let side: "right" | "left" = "right";
let frameHeight = 520;
let dragPos: { x: number; y: number } | null = null;
let focusOnOpen = false; // only when the user opened it, not when it comes back after navigation

const CSS = `
  :host { all: initial; }
  .wrap { position: fixed; bottom: 24px; z-index: 2147483646; font-family: system-ui, sans-serif;
    transition: left .35s cubic-bezier(.2,.9,.3,1.2), right .35s cubic-bezier(.2,.9,.3,1.2), opacity .2s; }
  .wrap.right { right: 24px; } .wrap.left { left: 24px; }
  .card { width: ${W}px; max-width: calc(100vw - 32px); border-radius: 22px; overflow: hidden;
    background: #16212E; box-shadow: 0 18px 50px rgba(10,15,25,.45), 0 0 0 2px rgba(242,140,40,.55);
    transform-origin: bottom right; animation: pop .32s cubic-bezier(.2,.9,.3,1.25); }
  .wrap.left .card { transform-origin: bottom left; }
  @keyframes pop { from { transform: scale(.6) translateY(30px); opacity: 0 } to { transform: none; opacity: 1 } }
  .bar { height: 44px; display: flex; align-items: center; gap: 10px; padding: 0 8px 0 14px; cursor: grab; user-select: none;
    background: linear-gradient(100deg, #F28C28 0%, #F5A54A 45%, #E86A5B 100%); color: #1A1206; }
  .bar:active { cursor: grabbing; }
  .logo { width: 18px; height: 18px; border-radius: 50%; background: #E53935; box-shadow: 0 0 0 4px rgba(255,248,240,.85); flex: none; }
  .title { font: 800 19px/1 system-ui, sans-serif; letter-spacing: .2px; flex: 1; }
  .btn { width: 36px; height: 36px; border-radius: 12px; border: 0; background: rgba(26,18,6,.12); color: #1A1206;
    font: 700 20px/36px system-ui; cursor: pointer; text-align: center; padding: 0; }
  .btn:hover, .btn:focus-visible { background: rgba(26,18,6,.25); outline: none; }
  iframe { display: block; width: 100%; border: 0; background: #16212E; transition: height .25s ease; }
  .bubble { width: 68px; height: 68px; border-radius: 50%; border: 0; cursor: pointer; position: relative;
    background: radial-gradient(circle at 50% 50%, #E53935 0 15px, #FFF8F0 16px 24px, #F28C28 25px);
    box-shadow: 0 10px 30px rgba(10,15,25,.4); animation: pop .3s cubic-bezier(.2,.9,.3,1.3); }
  .bubble::after { content: ""; position: absolute; inset: -6px; border-radius: 50%; border: 3px solid rgba(242,140,40,.7);
    animation: ring 2.2s ease-out infinite; }
  @keyframes ring { 0% { transform: scale(.9); opacity: 1 } 100% { transform: scale(1.35); opacity: 0 } }
  .bubble:focus-visible { outline: 3px solid #fff; }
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
    b.title = "Open Guido";
    b.setAttribute("aria-label", "Open Guido");
    b.addEventListener("click", () => setState("open"));
    w.appendChild(b);
  } else {
    const card = document.createElement("div");
    card.className = "card";
    const bar = document.createElement("div");
    bar.className = "bar";
    bar.innerHTML = `<span class="logo"></span><span class="title">Guido</span>`;
    const min = Object.assign(document.createElement("button"), { className: "btn", textContent: "–", title: "Make small" });
    const close = Object.assign(document.createElement("button"), { className: "btn", textContent: "×", title: "Close Guido" });
    min.addEventListener("click", () => setState("min"));
    close.addEventListener("click", () => setState("closed"));
    bar.append(min, close);
    enableDrag(bar, w);
    frame = document.createElement("iframe");
    frame.src = chrome.runtime.getURL("sidepanel.html?mode=widget" + (focusOnOpen ? "&focus=1" : ""));
    focusOnOpen = false;
    frame.allow = "microphone";
    frame.title = "Guido";
    frame.style.height = `${Math.min(frameHeight, innerHeight * 0.8)}px`;
    card.append(bar, frame);
    w.appendChild(card);
  }
  root.appendChild(w);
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
  frameHeight = Math.max(120, Math.min(height, 900));
  if (frame) frame.style.height = `${Math.min(frameHeight, innerHeight * 0.8)}px`;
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
