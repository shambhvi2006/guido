# Waylo for Chrome (Guido)

A Chrome extension that guides people who find the web confusing, such as older adults and first-time users. Type
or say what you want to do. Waylo puts a red dot on the **exact** thing to click or type into, says the step out
loud in English, Hindi or Punjabi, and moves on when you do it. It also warns you about scam pages.

**AI: Firebase AI Logic hybrid inference.** Gemini Nano runs on-device in Chrome when available, and Gemini runs in
the cloud when it isn't. Requests are protected by **App Check**. The calls are in
[`src/firebase-brain.ts`](src/firebase-brain.ts): `getAI()` → `getGenerativeModel()` → `generateContent()`.

Part of **Guido** (this repo), with the Android app in `../android`. Demo video: see the Devpost entry.

## Hybrid inference: one SDK, three modes, each picked for the job

| Job | Firebase AI Logic mode | Why |
|---|---|---|
| Planning a task on everyday pages | `InferenceMode.PREFER_ON_DEVICE` | Gemini Nano in Chrome: free, private, fast on small pages; falls back to cloud Gemini when Nano isn't on the device |
| Planning on big app UIs (Google Sheets, Docs, AI Studio, or any page with more than 60 controls) | `InferenceMode.PREFER_IN_CLOUD` | The small on-device model is slow and loses track with 100+ controls; cloud Gemini plans in about 3 s, with Nano as the fallback |
| **"Is this page safe?"** (scam check) | `InferenceMode.ONLY_ON_DEVICE` | The page's text is private, so it is **never sent to the cloud**. Nano may raise a local-rules warning to red, never lower it |
| Explain this page / form | `PREFER_ON_DEVICE` | Short answers in plain words |

The routing rule is `routeFor()` in [`src/prompts.ts`](src/prompts.ts). The card's badge shows where each answer
ran: **On your computer** (Nano), **Gemini cloud**, or **Remembered** (no AI call at all).

**Plan once, match locally.** One AI call plans the whole task. Each step is then found on the live page by a local
matcher ([`src/matcher.ts`](src/matcher.ts), a port of Waylo's ElementFinder). The AI is asked again only if a step
can't be found. A task that worked is remembered per site, so the next run makes **zero** AI calls.

## Verified live (real Gemini via Firebase AI Logic, real sites)

- **Google Sheets**, "make a pie chart of my expenses": Insert → Chart → Chart type → Pie chart, and the chart is
  created (cloud route, one ~3.7 s plan).
- **Google AI Studio**, "get a Gemini API key": Get API key → Create API key.
- **Scam page** (`e2e/site/power-bill.html`, an electricity-cut scam the fixed rules don't know): Gemini Nano flags
  it **on-device**, and nothing is sent.
- Wikipedia, YouTube and Google Maps tasks (see `HANDOFF.md`).

## What it does

- **Guidance:** a dot, a ring and a spoken bubble on the exact control, advancing on your click, typing or Enter.
  - It works across page loads and single-page apps.
  - It shows **"Which one?"** for look-alike buttons and remembers your pick.
  - It handles Google Sheets/Docs menus and pickers, which are rendered at the end of the page and are listed first.
- **Clarifying questions** when a task is vague ("send it" → "What do you want to send, and to whom?").
- **🛡️ Is this page safe?** Local rules run first (scam phrases, brand/domain mismatch, card + CVV on unknown sites,
  OTP on non-bank domains; the rules are shared with the Android app in `../shared/scam-rules.json`). Then Gemini Nano
  checks on-device. Dangerous pages get a red bar.
- **📝 Explain this form / 📖 Explain this page.** Password fields and typed values are never read.
- **Offline guide** (`src/localguide.ts`): if no AI is reachable, simple tasks such as searches and obvious links still
  work, in EN/HI/PA.
- Voice input, Alt+G, a floating card or the side panel, Esc to stop, and an English / हिंदी / ਪੰਜਾਬੀ UI.
- Optional second planner: Settings → AI → **Waylo server**, the Waylo backend. It isn't used unless chosen.

## What leaves your computer

- **Scam check:** nothing (local rules + Gemini Nano on-device only).
- **Planning:** the task text, the page title and URL, and the **labels** of visible buttons, links and fields. With
  Gemini Nano, these stay on the device.
- **Never sent:** what you typed, password fields, or screenshots.

## Build and run

```bash
npm install
cp src/firebase-config.example.ts src/firebase-config.ts   # fill in your Firebase web app config (git-ignored)
npm run build        # → dist/   (warns loudly if the Firebase config is missing)
```

1. Load it: `chrome://extensions` → turn on **Developer mode** → **Load unpacked** → pick `dist/`. Pin Waylo, open any
   website, and press **Alt+G**.
2. **App Check:** set `appCheckDebugToken` in `firebase-config.ts` to a token you registered in the Firebase console
   (App Check → Apps → your web app → Manage debug tokens). Or leave it `true`, and the SDK prints a fresh one in the
   card's DevTools console (right-click the card → Inspect).
3. **Gemini Nano (on-device):** needs Chrome 138+ on a supported computer.
   - Check with `await LanguageModel.availability()` in DevTools; you want `"available"`.
   - The first click on Go starts the model download. Until it finishes, answers come from the cloud.
   - `node e2e/nano-download.mjs` starts and monitors the download in a test profile.

## Test

```bash
npm test             # 41 unit tests: prompts/parsing, hybrid routing, plan mapping, matcher, scam rules, offline guide
npm run e2e          # 19 end-to-end checks in your installed Chrome (throwaway profile, fake backend)
BRAIN=firebase node e2e/live.mjs https://en.wikipedia.org "search for the Taj Mahal"   # real Gemini on a real site
```

The e2e scripts load the extension through Chrome's DevTools protocol (`Extensions.loadUnpacked` with
`--enable-unsafe-extension-debugging`), because branded Chrome ignores `--load-extension`.
- `e2e/drive.mjs` plays the user in a signed-in test Chrome (`STOP_AT` stops before irreversible final steps).
- `e2e/record-demo.mjs` records the demo video.

## How it fits together

| File | Job |
|---|---|
| `src/firebase-brain.ts` | **Firebase AI Logic**: App Check, `PREFER_ON_DEVICE` / `PREFER_IN_CLOUD` / `ONLY_ON_DEVICE` models, Nano warm-up |
| `src/brain.ts` | One interface over the brains (Gemini via Firebase by default, Waylo server optional) |
| `src/sidepanel.ts` | Card logic: task → plan → match → point → advance; safety, form and page tools; settings |
| `src/prompts.ts` | Prompts, plan parsing (loop trimming, "Press Enter" steps), site hints, `routeFor()`, UI strings |
| `src/matcher.ts` | Finds a planned target among the page's controls |
| `src/content.ts` | Lists visible controls (open menus first), draws the dot/ring, reports clicks/typing/Enter |
| `src/widget-host.ts` | The floating card (iframe with `allow="microphone; language-model"`, so Nano works inside pages) |
| `src/localguide.ts`, `src/safety.ts` | Offline guide; local scam rules |

Logs in the card's console: `WAYLO_FIREBASE` (shows `route=` and `source=on_device|cloud`), `WAYLO_PLAN`,
`WAYLO_MATCH`, `GUIDO_SAFE`.

The Hindi and Punjabi UI text is machine-translated. Please have a native speaker check it.

License: Apache-2.0 (see `../LICENSE`).
