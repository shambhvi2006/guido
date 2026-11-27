# Guido: product requirements and handover (2026-11-27)

This is the handover document for Yash. It covers:
- what Guido is for
- what is built, where the code is and how well each part is tested
- what is left, in priority order

Repo: `~/waylo-hybrid/` on Shambhvi's Mac.
- It is a local git repo only: it has **never been pushed**, so you need a copy of the folder or a push to a repo you both choose.
- Last commit when this was written: the Waylo planner port (`ec0170a`) plus this document.

---

## 1. Aim

**One line:** Guido is a patient helper that shows older and first-time smartphone users in India where to tap next and says it out loud in English, Hindi or Punjabi. It warns them about scams and steps back as they learn.

**The problem:**
- Many parents and grandparents own a smartphone but need a child for anything beyond a call.
- That help usually means someone grabs the phone and does it for them, so they never learn.
- They are also the main target of "share your OTP" and "update your KYC" scams.

**Principles:**
1. **Point, don't do.** Guido never taps for the user. It shows a red dot on the real app or page and explains the step. (Waylo's macOS "do it for you" agent mode was left out on purpose.)
2. **Their language, by voice or by typing.** English, Hindi and Punjabi everywhere. Every feature also works silently with typing and captions.
3. **Private by default.** AI runs on the device first (Gemini Nano) and uses the cloud only as a backup. No screenshots are stored and passwords are never read. Guido turns itself off in banking and UPI apps. Family members see task names, never screens.
4. **Learns to let go.** It gives less help on tasks the user has done before.

**Hackathons:**

| Event | Deadline | What it needs |
|---|---|---|
| #BuildHybridAI (Firebase AI Logic hybrid inference) | **1 Dec, 3:30 AM IST** | Devpost entry, demo video, repo link. Draft in `docs/DEVPOST_DRAFT.md`, script in `docs/VIDEO_SCRIPT.md` |
| SLAY HACKS | **7 Dec** | Same product; reuse the video and the site |

---

## 2. Users and main stories

| User | Story | Status |
|---|---|---|
| Older user on Android | "Help me send a photo to my son on WhatsApp": a dot on each tap, spoken step by step | Built, unit-tested, **never run on a phone** |
| Older user on Android | Point the camera at a bill or medicine box: "Read this to me" | Built, **not run on a phone** |
| Older user on Android | Got a suspicious SMS: "Is this safe?" gives green, amber or red | Built, rules unit-tested, **not run on a phone** |
| Older user on a computer | Click the Guido icon in Chrome, type "find the contact page", and follow the dot | Built; e2e tested in Chromium with fake AI; one earlier real on-device run in the side panel. **The new floating card and planner have not been run with real AI** |
| Older user on a computer | "Is this page safe?", "Explain this form", "Explain this page" | Built, e2e tested with fake AI |
| Son or daughter | Sees live cards: "Mom got stuck on 'send photo' at 4:12 PM", scam warnings in red | Built; **Firestore was never enabled, so it has never run live** |

---

## 3. What is built and where the code is

### 3.1 Repo map

| Folder | What | Language |
|---|---|---|
| `android/` | Android app. applicationId `com.guido.app`; the Kotlin package is still `com.waylo` | Kotlin |
| `chrome-extension/` | Guido for Chrome (MV3). Floating card, planner, safety, form helper | TypeScript, esbuild |
| `dashboard/` | Guido Family: live family feed web page | TypeScript, esbuild |
| `shared/scam-rules.json` | One scam rule list used by Android (as an asset) and the extension (imported) | JSON |
| `firestore.rules`, `firebase.json` | Firestore security rules and Hosting config (`site/`) | |
| `site/index.html` | Guido website, one static page with no build step | HTML/CSS |
| `scripts/phone-test.sh` | One-command phone test: install, launch, print the App Check token, save logs | bash |
| `docs/` | This PRD, Devpost draft, video script, phone test checklist | |
| `_reference/` | Git-ignored copy of the original Waylo repo (Android + `waylo-macos/`), for reference only | |
| `SESSION_*_SUMMARY.md` | Logs of earlier work sessions, oldest first | |

### 3.2 AI and Firebase (all three parts)

- **Firebase project:** `guido-40bad`.
- **Firebase AI Logic, hybrid:**
  - Android uses `firebase-ai` 18.2.0 + `firebase-ai-ondevice` 16.0.0-beta08 with `PREFER_ON_DEVICE`.
  - Chrome uses `firebase/ai` 13.2.0 with `InferenceMode.PREFER_ON_DEVICE`.
  - Every answer shows where it ran: 🔒 on device, ☁️ cloud, ⚡ remembered (no AI).
- **Why the help panel exists:** on Android, Gemini Nano only runs while Guido is in the foreground. So every AI call goes through `ui/HelpPanelActivity.kt`, a translucent panel over the user's app. That includes the background service's calls, which use relay mode in `ai/ForegroundAi.kt`.
- **App Check is enforced.** It uses the debug provider, and every install or browser profile needs its own debug token registered in the Firebase console (App Check → Apps → Manage debug tokens). Without that, every AI call is rejected. This is expected; don't "fix" it in code.
- **Firestore + Anonymous Auth** power the family feed:
  - `pairCodes/{code}`: expires after 15 minutes
  - `families/{familyId}/members/{uid}`
  - `families/{familyId}/events`
  - `familyId` = the phone's anonymous uid. The extension joins the phone's family with the phone's 6-digit code.

### 3.3 Android app (`android/app/src/main/java/com/waylo/`)

| Feature | Main files |
|---|---|
| Accessibility service + overlay dot, arrow and numbered circles | `accessibility/WayloAccessibilityService.kt`, `overlay/*` |
| Finding the button on screen (accessibility tree + OCR, Unicode-aware, UK→US spelling) | `accessibility/ElementFinder.kt`, `ocr/*` |
| Guidance engine (plan → step → watch → next), localized phrases | `guidance/GuidanceEngine.kt`, `guidance/StepExecutor.kt` |
| AI routing, hybrid, call log | `ai/AiRouter.kt`, `ai/AiPrompts.kt`, `ai/PlanParser.kt`, `ai/AiCallLog.kt` |
| Foreground help panel (all AI calls) | `ui/HelpPanelActivity.kt`, `ai/ForegroundAi.kt` |
| "Which one?" numbered choices + memory | `guidance/AmbiguityFlow.kt`, `guidance/PickMemory.kt` |
| Plan memory (⚡ Remembered) | `data/PlanCache.kt` |
| Learns to let go | `guidance/Familiarity.kt` |
| Read this to me (CameraX photo → explanation) | `ui/ReadToMeActivity.kt` |
| Scam shield (local rules, then AI, which can only raise the level) | `safety/ScamShield.kt`, `shared/scam-rules.json` |
| Off inside banking and UPI apps (**do not change**) | `guidance/FinancialAppGuard.kt` |
| Speech, Sound off → captions, Speak slowly, Say it again | `voice/Speaker.kt`, `overlay/OverlayManager.kt` |
| Voice "what went wrong?" (opens typing when Sound is off) | `correction/CorrectionFlow.kt` |
| English, Hindi, Punjabi | `i18n/AppLanguage.kt`, `res/values-hi`, `res/values-pa` |
| Family feed (phone side) | `family/FamilyLink.kt`, `family/FamilyEvents.kt` |
| Home, onboarding, Android 13 restricted-settings guide, settings | `ui/MainActivity.kt`, `ui/onboarding/*`, `ui/RestrictedSettingsActivity.kt`, `ui/SettingsActivity.kt` |
| Diagnostics (Nano status, download, test call, last 10 calls) | `ui/DiagnosticsActivity.kt` |

Tests: **132 JVM unit tests** in `android/app/src/test/` cover the parser, matcher, scam rules, familiarity, i18n and more.

### 3.4 Chrome extension (`chrome-extension/src/`)

| Feature | Files |
|---|---|
| Toolbar icon / **Alt+G** toggles a small floating card on the page (no side panel) | `background.ts`, `widget-host.ts` |
| Card UI: home, guiding, safety card, form list, settings; EN/HI/PA | `public/sidepanel.html`, `sidepanel.ts`, `prompts.ts` (UI table) |
| Page scanning, dot + label, step detection (click, focus, typed text, Enter, URL change), scam bar, "Done" note | `content.ts`, `messages.ts` |
| **Plan once, match locally** (port of Yash's Waylo macOS ElementFinder + guidance engine): one AI call plans the task, each step is found by local scoring, looks 2 steps ahead, AI fallback only when a step isn't found | `matcher.ts`, `sidepanel.ts` (`nextStep`), `prompts.ts` (`planPrompt`, `parsePlan`) |
| Clarifying question for vague tasks; follow-ups on the same tab; learned plans (`chrome.storage.local` → `plans`, last 100) | `sidepanel.ts` |
| Which one? for look-alikes + remembered picks | `sidepanel.ts`, `content.ts` |
| Is this page safe? (shared rules + brand-on-wrong-domain, card+CVV, OTP checks, then AI) | `safety.ts` |
| Explain this form (passwords skipped, values never read), Explain this page | `prompts.ts`, `content.ts` |
| Family link (joins the phone's family) | `family.ts` |
| Mic (webkitSpeechRecognition), speech out, Speak slowly | `sidepanel.ts` |

Tests:
- 30 unit tests in `test/`.
- `npm run e2e` loads the real extension into Chrome for Testing with a local test site (`e2e/site/`) and fake AI. It covers the 3-step plan, a rerun with 0 AI calls, Stop, clarify, the scam page, the form helper, the minimised bubble and Hindi. Screenshots go to `e2e/shots/`.

### 3.5 Family dashboard (`dashboard/src/`)

| Feature | Files |
|---|---|
| Live feed page, pair with the phone's 6-digit code, event cards (stuck, done, scam in red) | `main.ts`, `format.ts`, `public/` |

Tests: 4 unit tests. `npm run serve` serves it at http://localhost:5173.

### 3.6 Secrets: not in git, must be handed over privately

| File | What |
|---|---|
| `android/app/google-services.json` | Android Firebase config |
| `chrome-extension/src/firebase-config.ts` | Web config for `guido-40bad` (template: `firebase-config.example.ts`) |
| `dashboard/src/firebase-config.ts` | Same web config |

All three are in `.gitignore`. Keep it that way. Shambhvi should send them to you directly, not through the repo.

### 3.7 Build, run, test

```bash
cd ~/waylo-hybrid && . ./env.sh
cd android && ./gradlew assembleDebug testDebugUnitTest
./scripts/phone-test.sh            # from the repo root, with a phone plugged in
```

```bash
cd ~/waylo-hybrid/chrome-extension && npm install && npm run build && npm test && npm run e2e
```

Load the extension: `chrome://extensions` → Developer mode → Load unpacked → `chrome-extension/dist/`.

```bash
cd ~/waylo-hybrid/dashboard && npm install && npm run build && npm test && npm run serve
```

Website: open `site/index.html` directly; there's no build. Deploy only when you decide to, with `npx firebase-tools@14 deploy --only hosting --project guido-40bad`.

---

## 4. What is verified and what isn't

| Area | Verified | Not verified |
|---|---|---|
| Android | Builds; 132 unit tests pass | **Never run on a real phone.** Nano availability, the overlay on small screens, speech, OCR, Read this to me, App Check token flow |
| Chrome extension | Builds; 30 unit tests; Chromium e2e with fake AI; one earlier real on-device AI run (old side panel) | **The new floating card + planner with real AI** in Shambhvi's Chrome; the mic inside the card; whether Alt+G clashes with something on her Mac |
| Dashboard | Builds; 4 tests | Never run against a live Firestore; rules never deployed |
| Hindi / Punjabi | Every string exists | Machine-translated, **not reviewed** by a native speaker |
| Website | Static page | Not deployed; video and download links are placeholders |

---

## 5. What is left

### P0: before 1 Dec, 3:30 AM IST (#BuildHybridAI)

1. **Run the extension with real AI** in Chrome. Reload `dist/`, try 3–4 real tasks (Wikipedia search, a contact page, a Google search), and fix what breaks. Check that the planner's one call and the "Remembered" rerun work with real Gemini.
2. **Run the Android app on a real phone** with `./scripts/phone-test.sh`. Register the App Check token it prints, then follow `docs/PHONE_TEST.md`. Most important: one full WhatsApp task, Is this safe? on a scam SMS, and Read this to me.
3. **Enable Firestore + Anonymous Auth and deploy the rules** (root `README.md` → "Caregiver dashboard setup"). Then pair the phone and the dashboard once, so the family feed has been seen working.
4. **Record the 3-minute demo** from `docs/VIDEO_SCRIPT.md`. Show the 🔒 badge if Nano is available on the demo phone or in Chrome.
5. **Finish `docs/DEVPOST_DRAFT.md`**:
   - Replace "not yet tested" with what was actually tested.
   - Agree on the "what existed before / what we built" section together.
   - Add the repo link.
6. **Repo hosting.** The repo has never been pushed. Decide on a public repo (the hackathon needs a link) and check `git ls-files` shows no secrets before pushing.
7. **Website.** Add the video embed, extension download / zip, APK and GitHub links to `site/index.html` (search for `TODO`), then deploy to Firebase Hosting.

### P1: before 7 Dec (SLAY HACKS)

- Native-speaker review of Hindi and Punjabi:
  - `android/app/src/main/res/values-hi`, `values-pa`
  - `shared/scam-rules.json`
  - the `UI` table in `chrome-extension/src/prompts.ts`
- Test with 2–3 real older users. Note where they get stuck and fix the top issues.
- A production App Check provider for the extension (reCAPTCHA Enterprise can't load in an extension page, so research the options). Android can use Play Integrity.
- A signed release APK and a zip of the extension, linked from the site.
- Expand the brand/domain list in `chrome-extension/src/safety.ts` (today: SBI, HDFC, ICICI, Axis, PNB, BoB, Kotak, Paytm, PhonePe, UIDAI, Income Tax, IRCTC, Amazon, Flipkart).

### P2: later

- Practice mode with safe fake screens.
- Learned plans shared between phone and computer (today they are per device).
- Chrome Web Store / Play Store listings.
- A Gurmukhi OCR fallback (ML Kit has no on-device Punjabi recognizer).
- Rename the Kotlin package `com.waylo` → `com.guido`. This is cosmetic, so leave it until after the hackathons.

---

## 6. Risks

- **App Check tokens:** each reinstall or Chrome profile needs a new debug token, otherwise all AI fails. Re-register it right before the demo.
- **Nano may not be available** on the demo phone or in Chrome, so everything shows ☁️. Check this early in Diagnostics or `chrome://on-device-internals`.
- **Scam rules can be wrong both ways.** Prepare the demo SMS and pages in advance.
- **Card + CVV on an unknown shop shows red.** Genuine small shops will too. The text says Guido "doesn't recognise" the site.
- **Firestore rules** have never run against a real database.
- **Machine translations** are unreviewed.

---

## 7. Decisions already made (please keep them unless you have a reason)

- Guido points and never acts for the user. No agent mode.
- `FinancialAppGuard` stays exactly as it is: Guido is off in banking and UPI apps.
- The AI may raise a scam level from amber to red, but never lower a local result.
- Passwords and typed values are never read or sent.
- The family feed carries only the event type, the task text (long numbers masked), the app or site, the language and the AI source.
- The extension UI stays small and plain: one white card, one red dot, no emoji tiles or gradients. Shambhvi asked for this explicitly.
- Diagnostics is English-only (for testing, not for users).
