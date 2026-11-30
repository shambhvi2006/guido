# Handoff: Waylo for Chrome (for Shambhvi and her Claude)

Last updated: 2026-11-29 by Yash (with Claude). Read this first, then `README.md` in this folder.

> **Update, 2026-11-29 (Shambhvi, with Claude), branch `shambhvi/finish-chrome`:**
> - Real cloud plans were tested on live sites (credit is back):
>   - YouTube search
>   - YouTube subtitles
>   - Google Maps "find a hospital near me"
>   - Wikipedia search
>
>   All four now finish on their own.
> - Fixes from those runs:
>   - "Press Return" steps also finish when the address changes without a reload (single-page apps).
>   - Labels are read from `<label for>` and `aria-labelledby`.
>   - A closing step that only describes the result is dropped.
>   - The badge survives page loads.
> - **New: optional Gemini brain via Firebase AI Logic** (Settings → AI). See "What's left" #5. Waylo is still the default.
> - The on-device guide speaks Hindi and Punjabi.
> - `node e2e/live.mjs <url> "<task>"` plays the user on a real site with the real backend (`BRAIN=firebase` to use Gemini).
> - `E2E_PORT` moves the e2e test site off 8765.

## What this is

**Waylo for Chrome** is your Guido Chrome extension, adapted to run on **Waylo's own backend** instead of Firebase. It
lives in this folder (`chrome-extension/`) of the private repo `waylo-1/frontend_systemsettings_overlay`, on the branch
**`chrome-extension`**. Nothing outside this folder was changed, and `main` is untouched.

Kept from Guido (credited, Apache-2.0, `LICENSE-GUIDO-APACHE-2.0`):
- the floating card and the side panel
- the page scanner and the red dot (`content.ts`)
- `matcher.ts` (the ElementFinder port)
- "Which one?" for look-alike targets, with remembered picks
- learned plans, voice input, the EN/HI/PA UI
- the scam rules (`shared/scam-rules.json`) and the form helper

Changed:

| Area | Guido | Waylo for Chrome |
|---|---|---|
| Brain | Firebase AI Logic (Nano → cloud), App Check | Waylo backend `POST /plan` (`platform: "macos"`, plus a page "screen snapshot") and `/qa` |
| Plan format | Guido's own JSON | Waylo desktop plans mapped to page steps (`waylo.ts → toPageSteps`) |
| Cloud down | Fails | Retries the shared plan cache without the snapshot, then an **on-device guide** (`localguide.ts`) |
| Scam check | Local rules + AI could raise | **Local rules only** (nothing sent) |
| Family feed | Firestore | **Removed** |
| Network | Card frame `fetch` | **Relayed through the background service worker** (see "Gotchas") |

## Where things are

| File | Job |
|---|---|
| `src/sidepanel.ts` | The card. `nextStep()`: plan → match locally → re-plan from the current page (max 2) → on-device guide |
| `src/waylo.ts` | Backend client: `screenContext()`, `plan()` (with the quota → cache fallback), `toPageSteps()`, `conflicts()` (polarity guard), `ask()` (/qa), `health()` |
| `src/localguide.ts` | No-AI next step: search tasks (type the query → Search/Go/Enter) and a single clear label match. Never guesses on ties |
| `src/background.ts` | Icon / Alt+G, widget state per tab, and the **`{type:"waylo"}` fetch relay** |
| `src/matcher.ts`, `src/content.ts`, `src/safety.ts`, `src/prompts.ts` (UI strings) | As in Guido, rebranded |
| `test/*.test.ts` | 36 unit tests |
| `e2e/run.mjs` | 19 end-to-end checks against a **fake Waylo backend** in a real Chrome |
| `e2e/real.mjs` | Live smoke test: the real backend on real Wikipedia |
| `e2e/live.mjs` | Live walk-through: real backend (or `BRAIN=firebase`), real site, the script plays the user and prints every step |
| `src/brain.ts`, `src/firebase-brain.ts` | Brain switch (Waylo default / Gemini via Firebase AI Logic). The Firebase code is its own bundle, `dist/firebase-brain.js`, loaded only when chosen |
| `e2e/open.mjs` | Opens a **visible** Chrome (test profile `~/.waylo-chrome-test-profile`) with the extension loaded, for manual testing |
| `e2e/record.mjs` | Records a demo video (DevTools screencast, drawn cursor and captions) |

## How Waylo plans become page steps (`toPageSteps`)

- "Click the field" followed by "Type X" → **one** typing step on that field. The instruction names the box.
- `type` with no field before it → a typing step on the likely text box.
- `key` ("Press Return") and `info` / `awaitURL` navigation → **instruction-only** steps (`target: ""`). They complete when
  the page loads (`navAdvance` + `advanceAfterNavigation()`), when the URL reaches `awaitURL`, or on "I did it".
- Mac-only steps (Dock, Spotlight, Finder, "open Chrome" as the first step) → dropped.

## Build, test, run

```bash
cd chrome-extension && npm install && npm run build && npm test   # 36 tests should pass
```

```bash
npm run e2e          # 19/19 checks; needs Google Chrome installed (uses CDP Extensions.loadUnpacked)
```

```bash
node e2e/open.mjs    # visible Chrome with Waylo loaded + demo scam page at http://localhost:8765/kyc.html
```

To load it in your own Chrome: `chrome://extensions` → Developer mode → Load unpacked → `chrome-extension/dist/`.

## Backend facts you need

- Server: `http://13.234.152.35:3000` (EC2, `ap-south-1`, pm2). Change it in the card under ⚙️ → **Waylo server**
  (stored in `chrome.storage.local.backend`), e.g. to a local backend at `http://localhost:3000`.
- Backend code: `waylo-1/backend_initial`, which is public and has you as a collaborator. In Yash's checkout it is a
  **nested separate repo** at `backend_initial/`, and EC2 pulls from it. A backend change needs its own commit and push
  there, then on EC2: `git pull && pm2 restart waylo-backend`.
- `/plan` with `platform:"macos"` + `screenContext` is **web-aware**: it reads the `Current web page:` line, skips
  navigation when you're already on the site, and copies visible labels into `targetLabel`.
  - Grounded plans (with a snapshot) are **not** cached server-side.
  - Plain plans go to the semantic cache (Titan embeddings + pgvector on Aurora).
- Errors:
  - `429 code:quota_exceeded` → the AI is out of quota or credit.
  - `402 code:limit_reached` → a user's free tasks are used up. Only when `userEmail` is sent, which the extension
    doesn't do.
  - `/qa` returns 500 with Gemini's error in `details`.
- **Status at handoff: the backend's Gemini API prepaid credit is depleted** ("Your prepayment credits are depleted", AI
  Studio). So every live run so far used the on-device fallback. Yash is topping it up. **No real cloud plan has been
  tested end-to-end in the extension yet. That is the first job.**

## Gotchas (learned the hard way)

1. **Mixed content:** the card is an extension iframe **inside the page**. On `https://` sites Chrome blocks its
   requests to the `http://` backend. All backend calls must go through the background relay
   (`chrome.runtime.sendMessage({type:"waylo", ...})`). Don't add direct `fetch` calls in `sidepanel.ts`. The e2e test
   on `http://localhost` doesn't catch this; `e2e/real.mjs` on Wikipedia does.
2. **Branded Chrome ignores `--load-extension`.** The e2e scripts launch Chrome with `--enable-unsafe-extension-debugging`
   and load the extension through CDP `Extensions.loadUnpacked`. Playwright's own Chromium download is blocked on
   Yash's network.
3. The widget state is remembered per tab across navigations, so use `action:"open"`, not `"toggle"`, after a
   `goto` in scripts.
4. Stale-plan risk: under quota the server may serve a near-match cached plan. `conflicts()` refuses opposites
   (light/dark, on/off, subscribe/unsubscribe…). Keep it.

## What's left (in priority order)

1. **Test real cloud plans.** *Done on 29 Nov for YouTube (search, subtitles), Google Maps and Wikipedia with `e2e/live.mjs`. Still to try: Gmail (needs a signed-in profile, so use `e2e/open.mjs`) and IRCTC (blocks headless Chrome).*
   - Run `node e2e/real.mjs "search for India on Wikipedia"`.
   - Then try, in `e2e/open.mjs`:
     - Gmail: "write an email to my son"
     - YouTube: "turn on subtitles"
     - IRCTC: "book a train from Delhi to Jaipur"
     - Google Maps: "find a hospital near me"
   - Fix the mapping in `toPageSteps` or the matching wherever a real plan doesn't land. Watch the `WAYLO_PLAN` /
     `WAYLO_MATCH` logs in the card's console (right-click the card → Inspect).
2. **"Which one?" with cloud plans:** check that ties between alternates are rare and that remembered picks work on
   real sites.
3. **Language:** *done: the on-device guide now uses the card's language.* Previously its instructions were English only (`localguide.ts`). Make them use the UI
   strings. Have a native speaker check the Hindi and Punjabi.
4. **Explain page / form** use `/qa`, whose system prompt is Mac-flavoured and limited to 200 tokens. Consider a
   web-specific endpoint in the backend.
5. **#BuildHybridAI:** *done: Settings → AI → "Gemini via Firebase" (`src/brain.ts`, `src/firebase-brain.ts`). It needs the git-ignored `src/firebase-config.ts` (copy `firebase-config.example.ts`). Set `appCheckDebugToken` to a UUID you registered in Firebase → App Check → the web app → Manage debug tokens. Firebase is https, so it isn't relayed; only the http Waylo backend needs the relay. Verified live on 30 Nov with the token registered: Wikipedia "search for India" (also typed in Hindi), YouTube "search for cooking videos" and Google Maps "find a hospital near me" all finished on Gemini plans (cloud, about 3 s each). Gemini Nano on-device is not tested yet (headless Chrome has no Nano).* Original note: that hackathon requires Firebase AI Logic. This version doesn't use it. If you enter it, add
   Firebase back as an *optional* brain behind the same `plan()` / `ask()` interface (your config +
   App Check), and keep Waylo as the default.
6. Packaging: zip `dist/` for a GitHub Release. Don't commit `dist/`.

## Rules (please keep them)

- Waylo **points**; it never clicks or types for the user.
- Never read or send passwords or typed values. Only the task, the page title/URL and visible control **labels** go to
  the server.
- The scam check stays local. A cloud result may only ever *raise* a warning, never lower it.
- No secrets in git (no API keys, no Firebase config, no `.env`). `src/firebase-config.ts` is git-ignored; only the placeholder `firebase-config.example.ts` is committed.
- Commits: small and descriptive. Run `npm test` and `npm run e2e` before pushing. Open a PR into `main` from this
  branch, and don't push to `main` directly.
