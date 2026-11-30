// Waylo background (from Guido): the toolbar icon (or Alt+G) opens the floating widget on
// the page; remembers per tab whether the widget is open, so it comes back
// after the page navigates; tells each widget which tab it lives in.
type WidgetState = "open" | "min" | "closed";

// The side panel is still available (widget ⚙️ → "Open as side panel"), but
// clicking the icon no longer opens it.
chrome.sidePanel?.setPanelBehavior({ openPanelOnActionClick: false }).catch(() => {});

async function sendToTab(tabId: number, msg: unknown): Promise<unknown> {
  try {
    return await chrome.tabs.sendMessage(tabId, msg);
  } catch {
    // Tab opened before the extension was installed/reloaded: inject and retry.
    await chrome.scripting.executeScript({ target: { tabId }, files: ["content.js"] });
    return chrome.tabs.sendMessage(tabId, msg);
  }
}

async function toggleWidget(tab?: chrome.tabs.Tab) {
  if (!tab?.id || !/^https?:/.test(tab.url ?? "")) {
    console.warn("GUIDO_WIDGET can't open on this page (Chrome pages and the Web Store are off limits)", tab?.url);
    return;
  }
  try { await sendToTab(tab.id, { type: "widget", action: "toggle" }); }
  catch (e) { console.warn("GUIDO_WIDGET toggle failed", e); }
}

chrome.action.onClicked.addListener((tab) => void toggleWidget(tab));
chrome.commands.onCommand.addListener(async (cmd) => {
  if (cmd !== "toggle-guido") return;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  void toggleWidget(tab);
});

// Waylo backend calls go through here, not the card: the card is a frame inside
// the page, and on https:// pages Chrome blocks its requests to an http://
// server as mixed content. The service worker has no such restriction.
interface WayloFetch { type: "waylo"; url: string; method: "GET" | "POST"; body?: unknown; timeoutMs: number }
async function wayloFetch(m: WayloFetch): Promise<{ status: number; json: unknown } | { error: string }> {
  if (!/^https?:\/\//.test(m.url)) return { error: "bad url" };
  try {
    const res = await fetch(m.url, {
      method: m.method,
      headers: m.body === undefined ? undefined : { "Content-Type": "application/json" },
      body: m.body === undefined ? undefined : JSON.stringify(m.body),
      signal: AbortSignal.timeout(m.timeoutMs),
    });
    let json: unknown = {};
    try { json = await res.json(); } catch { /* non-JSON error page */ }
    return { status: res.status, json };
  } catch (e) {
    return { error: (e as Error)?.name === "TimeoutError" ? "timed out" : "offline" };
  }
}

chrome.runtime.onMessage.addListener((msg: { type: string; state?: WidgetState }, sender, sendResponse) => {
  // Only our own pages (the card / side panel) may use the backend relay.
  if (msg.type === "waylo" && sender.id === chrome.runtime.id && sender.url?.startsWith(chrome.runtime.getURL(""))) {
    void wayloFetch(msg as unknown as WayloFetch).then(sendResponse);
    return true; // async
  }
  const tabId = sender.tab?.id;
  if (msg.type === "whoami") { sendResponse(tabId ?? null); return false; }
  if (tabId == null) return false;
  if (msg.type === "setWidget") {
    void chrome.storage.session.set({ [`widget:${tabId}`]: msg.state });
    sendResponse(true);
    return false;
  }
  if (msg.type === "getWidget") {
    chrome.storage.session.get(`widget:${tabId}`).then((v) => sendResponse(v[`widget:${tabId}`] ?? "closed"));
    return true; // async
  }
  return false;
});

chrome.tabs.onRemoved.addListener((tabId) => {
  void chrome.storage.session.remove([`widget:${tabId}`, `run:${tabId}`]);
});
