# Waylo for Chrome

Waylo's on-screen guidance for any website. Type (or say) what you want to do, and Waylo puts a red dot on the
exact thing to click or type into. It says the step out loud in English, Hindi or Punjabi, and moves on when you do it.

It uses the **same brain as the Waylo Mac app**: the extension sends the page's visible controls to the Waylo
backend's `POST /plan`, which is web-aware. It reads the `Current web page:` line and starts from where you already
are. Each step is then found on the page **locally**, with no more AI calls.

> Built on **Guido**'s Chrome extension by Shambhvi ([shambhvi2006/guido](https://github.com/shambhvi2006/guido),
> Apache-2.0, see `LICENSE-GUIDO-APACHE-2.0`). Guido used Firebase AI Logic; this version plans with the Waylo backend
> and drops the Firebase, App Check and family-feed parts.

## What it does

- **Guidance:** plan once with Waylo, match each step on the page, point at it, speak it, and advance on your click
  or your typing.
  - It looks ahead a few steps if you've already done one.
  - It keeps going across page loads.
  - It asks **"Which one?"** when two controls look alike, and remembers your pick.
- **Remembered plans:** a task that worked on a site is replayed next time with no server call (badge: *Remembered*).
- **Clarifying questions:** a vague task ("send it") makes Waylo ask what you mean first.
- **Works when the cloud doesn't:**
  - If Waylo's AI is out of quota, the extension retries Waylo's shared plan cache.
  - If that also fails, an on-device guide (`localguide.ts`) handles simple tasks, such as searches and clicking
    an obvious link (badge: *On your computer*).
- **Polarity guard:** a cached plan that says the opposite of your request (light vs dark, on vs off…) is refused.
- **🛡️ Is this page safe?** Checked entirely on this computer: scam phrases, brand/domain mismatch ("SBI" on a
  non-SBI domain), card + CVV on unknown sites, and OTP requests on non-bank domains. Dangerous pages get a red bar.
- **📝 Explain this form / 📖 Explain this page:** a short, plain answer from Waylo's `/qa`. Password fields and
  typed values are never read.
- Voice input, an Alt+G shortcut, a floating card or the side panel, and Esc to stop.
- **Optional Gemini brain:** Settings → AI → *Gemini via Firebase*. It plans with Firebase AI Logic hybrid inference: Gemini Nano in Chrome when available (badge: *On your computer*), cloud Gemini otherwise (badge: *Gemini cloud*), protected by App Check. Waylo stays the default.
  - It needs `src/firebase-config.ts` (git-ignored; copy `src/firebase-config.example.ts` and fill it in).
  - Without that file, the build still works and this option says Gemini isn't set up.

## What leaves your computer

Only these are sent to the Waylo server:
- the task text
- the page title and URL
- the **labels** of visible buttons, links and fields

Never sent: what you typed, password fields, or screenshots. The scam check sends nothing.

## Build and test

```bash
npm install
npm run build        # → dist/
npm run typecheck
npm test             # 36 unit tests: plan mapping, page snapshot, polarity guard, offline guide, scam rules, matcher
npm run e2e          # 19 end-to-end checks in your installed Chrome (throwaway profile, fake Waylo backend)
node e2e/real.mjs    # live smoke test: real Waylo backend + real Wikipedia
node e2e/live.mjs https://www.youtube.com "search for cooking videos"   # real site, followed step by step (BRAIN=firebase for Gemini)
E2E_PORT=8790 npm run e2e   # if port 8765 is taken
```

`npm run e2e` loads the extension into Google Chrome through the DevTools protocol (`Extensions.loadUnpacked` with
`--enable-unsafe-extension-debugging`), because branded Chrome ignores `--load-extension`. Set `CHROME_PATH` to use
another Chrome or Chromium. Screenshots go to `e2e/shots/`.

## Load it

1. `chrome://extensions` → turn on **Developer mode** → **Load unpacked** → pick `dist/`.
2. Pin Waylo (🧩 → 📌), open any website, and click the icon or press **Alt+G**.

## Settings

⚙️ **Waylo server** defaults to the Waylo EC2 backend (`http://13.234.152.35:3000`). Change it to point at a local
backend (`http://localhost:3000`). The status line says whether the server is reachable.

## How it fits together

| File | Job |
|---|---|
| `src/sidepanel.ts` | Card logic: task → plan → match → point → advance; safety, form and page tools; settings |
| `src/waylo.ts` | Waylo backend client: page snapshot, `/plan` + cache fallback, Waylo→page step mapping, polarity guard, `/qa` |
| `src/localguide.ts` | On-device next-step picker (no AI) |
| `src/matcher.ts` | Finds a planned target among the page's controls (port of Waylo's ElementFinder) |
| `src/content.ts` | Lists visible controls (numbered), draws the dot, ring and "Which one?" circles, reports clicks and typing |
| `src/background.ts` | Toolbar icon / Alt+G, widget state per tab, and the **backend relay** |
| `src/safety.ts` + `shared/scam-rules.json` | Local scam rules (shared with the Android app) |

**Why the backend relay:** the card is an extension frame inside the page. On `https://` sites Chrome blocks its
requests to the `http://` backend as mixed content, so all Waylo calls go through the background service worker.

**How Waylo plans are mapped onto page steps:**
- "click the field" + "type X" → one typing step on that field
- "Press Return" and "go to site.com" → instruction-only steps, which complete when the page loads
- Mac-only steps (Dock, Spotlight, "open Chrome") → dropped

Logs to look for in the card's console: `WAYLO_PLAN`, `WAYLO_MATCH`, `WAYLO_LOCAL`, `WAYLO_CLOUD`.

The Hindi and Punjabi UI text is machine-translated. Please have a native speaker check it.

License: Apache-2.0 (inherited from Guido).
