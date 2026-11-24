# Guido: session 2 summary (2026-11-23/24)

Everything is in `~/waylo-hybrid/`, committed locally. Nothing was pushed, no GitHub repo was created, and no cloud console, EC2 or AWS was touched.

At the end: `./gradlew assembleDebug testDebugUnitTest` passes with **126 unit tests, 0 failures**, and the Google Services plugin is applied, because `google-services.json` is present. The Chrome extension passes build, typecheck and 3 tests. The new `dashboard/` passes build, typecheck and 4 tests. Every commit in this session builds on its own.

## 1. Done

| Task | What | Commit |
|---|---|---|
| 1. Rename to Guido | applicationId is now `com.guido.app` and matches `google-services.json`. Every user-facing "Waylo" became Guido / गाइडो / ਗਾਈਡੋ. Log tags were renamed `WAYLO_*` → `GUIDO_*`. The extension name and title, and the READMEs, say Guido is a rebuild of Waylo. I also fixed a hidden bug: Guido's own-screen filter used the hardcoded `"com.waylo"`, which never matched the real package. | `c182285` |
| 2a. English-only phrases | Every spoken phrase in `GuidanceEngine`, `FallbackHandler`, `CorrectionFlow` and the notifications is now a string resource in EN/HI/PA. These phrases are read through `AppLanguage.localized()`, so the background service speaks the chosen language. | `067559e` |
| 2b. Screenshot fallback | The vision fallback no longer calls the AI from the background. `ForegroundAi` parks the request, opens the help panel in "relay" mode, and the panel makes the call and shows the badge. If the panel doesn't open within 4 s, the call is made directly and goes to the cloud. | `82cbade` |
| 3. Read this to me | A CameraX screen opened from the home screen and the help panel. The photo is kept in memory only and recycled after the call. The answer shows in big text, is spoken, has a badge, and has "Say it again" and "Another photo" buttons. | `f03fc29` |
| 4. Is this safe? | A help-panel button. A local keyword check (EN/HI/PA) runs first and shows a red DANGER card at once if it finds a red flag. Otherwise the AI is asked with the screen text, plus a screenshot if the text is under 40 characters, and its JSON answer becomes a green, amber or red card that is spoken. Has unit tests. `FinancialAppGuard` logic is unchanged. | `22420a2` |
| 5. Learns to let go | Completed runs are counted per task + app on the phone. Runs 1–2 get the full step, runs 3–4 a short phrase, and from run 5 the dot waits 5 s, with a one-time "try it yourself". There's a switch in the new Settings screen. Has unit tests. | `045d6ef` |
| 6. Caregiver dashboard | Android: anonymous auth, a 6-digit pair code that lasts 15 minutes, and events (`task_started`, `task_completed`, `stuck`, `scam_warning`) that fail silently with logs only. There's a "Connect a family member" button in Settings. Also adds `firestore.rules` and `firebase.json`. | `a1b5815` |
| 6. Dashboard web app | `dashboard/` with live `onSnapshot` cards ("Mom got stuck on '…' at 4:12 PM", scam warnings in red, today's completed tasks). Its config lives in a git-ignored `firebase-config.ts`. The README lists the console steps. | `f62210b` |
| 7. Polish | "Speak slowly" setting. "Say it again" in the help panel (Read this to me already has it). One shared `AiBadgeView`. All user-facing text is at least 20sp, and the home mic button is 64dp. | `110886a` |
| 9. Submission prep | `README.md` (what it is, a hybrid-inference table, build, Firebase setup, license) and `docs/DEVPOST_DRAFT.md`, with every feature marked "not yet tested on device". | `a5c3ccf` |

## 2. Not done / partly done

- **Task 8 (Practice mode): not done.** The guidance engine deliberately ignores Guido's own screens (so the help panel is never a target), so practice screens inside Guido would need changes to that filter. That's too risky before the deadline. An alternative is two tiny practice "apps" as a separate debug-only package.
- **"Stuck when the user says help":** I used the existing "what went wrong" correction flow (volume-down double press) as "asked for help". There is no separate "help" voice command.
- **"Say it again" on the guidance overlay itself** (while the dot is showing): not added. It's on the help panel and on Read this to me. `Speaker.repeatLast()` is ready if a button is wanted on the overlay.
- **Nothing was run on a phone or in Chrome, and nothing ran against a real Firestore database.**
- The 64dp check covered tappable controls. Decorative icons inside the large quick-task cards are still 28dp, but the whole card is the tap target.

## 3. Decisions I made

1. **Kept the Kotlin package `com.waylo` and class names** (`WayloGuidanceService`, etc.); only the applicationId and user-facing text changed, as asked. Theme names (`Theme.Waylo`) also stay.
2. **Changed one word in `FinancialAppGuard`:** its spoken message said "open Waylo"; it now says "open Guido". The logic is untouched. I judged that a user hearing the old name is worse than a one-word text edit.
3. **Hindi name गाइडो, Punjabi ਗਾਈਡੋ**, and all new Hindi/Punjabi text are machine-written, marked in the XML comments.
4. **The relay waits 4 s for the help panel to open**, then calls from the background (cloud). Some phones block opening activities from the background.
5. **CameraX 1.4.2 + Guava 33.3.1-android** (needed for CameraX's `ListenableFuture`). Photos go to memory via `OnImageCapturedCallback` and are downscaled to a 1280px long edge, since on-device takes one image.
6. **Scam shield: any local keyword hit = DANGER, and no AI call follows**, so it works offline and can't be contradicted. Latin words match as whole words; "pan" alone is not a keyword (only "pan card"/"pan number"), to avoid "company"/"Japan". This means a genuine bank login screen that says "Enter OTP" will also be flagged red. I followed the spec, but it may be too strict; see Risks.
7. **The help panel's screenshot for the scam check** is taken by hiding the panel and its dim for 250 ms, capturing, then restoring. It only happens when screen capture permission was already given.
8. **Let-go key = normalized task text + the app that was in front when the user asked** (the same key as PlanCache). On TRY_FIRST level steps are silent until the dot appears after 5 s, which then also says the short phrase.
9. **Caregiver data model:** familyId = the phone's anonymous uid. `pairCodes/{code}` holds `{familyId, expiresAt}` for 15 minutes. A family member joins by creating `families/{id}/members/{theirUid}` with the code, and the rules check that the code points at that family and hasn't expired. Events allow only six fields and four types. Task text has any run of 4 or more digits masked (`••••`) before sending, in case someone types an OTP into a task.
10. **Dashboard built with esbuild + plain TypeScript, not Vite**: the same tools as the extension, already installed, so it was fastest. Firebase 13.2.0 (same as the extension).
11. **Speech "slow" = TTS rate 0.75**, stored on the phone and applied to every Speaker.
12. **Settings screen** is new (home screen → ⚙️ Settings). It holds the let-go switch, Speak slowly, and the family link.
13. Added `kotlinx-coroutines-play-services`, `firebase-auth` and `firebase-firestore` (BoM 35.2.0). Current docs say the main modules include the Kotlin APIs (no `-ktx`).

## 4. What Shambhvi must do next, in order

1. **Register the Android App Check debug token**: install, open Guido, run `adb logcat -s DebugAppCheckProvider`, copy the token → Firebase console → App Check → Apps → Guido (Android) → Manage debug tokens. Until then every AI call is rejected (expected).
2. **Enable Firestore** (Build → Firestore Database → Create, region `asia-south1` (Mumbai) is closest to India) and **Anonymous Auth** (Authentication → Sign-in method → Anonymous).
3. **Deploy the rules**:
   ```bash
   cd ~/waylo-hybrid && npx firebase-tools@14 deploy --only firestore:rules --project guido-40bad
   ```
   (or paste `firestore.rules` into the console's Rules tab).
4. **Fill the web configs**: `chrome-extension/src/firebase-config.ts` and `dashboard/src/firebase-config.ts` (copy the `.example.ts` files). The dashboard can reuse the "Guido Chrome" web app config.
5. **Extension**: `npm run build`, load `dist/` unpacked, register the debug token the side panel prints, and turn on `chrome://flags/#prompt-api-for-gemini-nano-multimodal-input`.
6. **Test on the phone**: see section 5.
7. **Native speakers review** the Hindi and Punjabi in `values-hi/strings.xml`, `values-pa/strings.xml` and the keyword list in `safety/ScamShield.kt`.
8. Before making the repo public: check that the README is accurate after the phone test, and update the "not yet tested on device" notes in `docs/DEVPOST_DRAFT.md`.

## 5. How to test each new feature on the phone

```bash
cd ~/waylo-hybrid && . ./env.sh && cd android && ./gradlew assembleDebug
adb install -r app/build/outputs/apk/debug/app-debug.apk
adb logcat -s GUIDO_AI GUIDO_READ GUIDO_SAFE GUIDO_LETGO GUIDO_FAMILY GUIDO_LANG GUIDO_CACHE GUIDO_APPCHECK DebugAppCheckProvider
```

- **Name**: the launcher label says "Guido"; switch to Hindi and the notification says गाइडो.
- **Phrases in Hindi/Punjabi**: choose हिंदी on the language screen, start a task. "Got it, finding the steps" and "All done" should be spoken in Hindi. `GUIDO_LANG: TTS language set to hi-IN`.
- **Screenshot fallback via the panel**: start a task whose button Guido can't find (e.g. an image-only button). The panel flashes up with "One moment, checking your screen…" and a badge, then closes. Look for `GUIDO_AI fn=explain source=ON_DEVICE|CLOUD`. If you see `ForegroundAi: help panel didn't open in 4000ms`, the phone blocked it.
- **Read this to me**: home screen → 📄 Read this to me → allow camera → point at a bill → 📸 Take photo. You should get big text, speech, a badge, and 🔁 Say it again. `GUIDO_READ: read source=… latencyMs=…`. Check the gallery: no photo is saved.
- **Is this safe?**: open an SMS that says "share your OTP" → tap Guido's bottom-right button → 🛡️ Is this safe? It should show a red card immediately: `GUIDO_SAFE: local red flag 'otp' -> DANGER (no AI call)`. On a normal chat screen you get an AI verdict: `GUIDO_SAFE: ai source=… risk=SAFE`.
- **Learns to let go**: run the same quick task 5 times. `GUIDO_LETGO: task='…' level=FULL|SHORT|TRY_FIRST completedBefore=N`; on run 5 you hear "You've done this before — try it yourself" and see `holding dot 5000ms`. Settings → turn off "Step back as I learn" → back to FULL.
- **Speak slowly**: Settings → 🐢 Speak slowly → you hear a sample sentence more slowly.
- **Caregiver**: after the Firestore steps, go to Settings → 👪 Connect a family member and you get a 6-digit code (`GUIDO_FAMILY: pair code created`). Open the dashboard (`cd dashboard && npm run serve`, http://localhost:5173), type the code, then run a task on the phone. Cards appear live (`GUIDO_FAMILY: event task_started sent`). Before Firestore is on you'll only see `GUIDO_FAMILY: … failed` / `not sent`, which is expected.

## 6. Risks that could break the demo

- **App Check enforcement**: if the debug token isn't registered on the demo phone, every AI feature shows "couldn't work that out". Register the token on the exact phone and build you demo with.
- **The help panel opening from the background** (relay, "Which one?"): Xiaomi/Oppo/Vivo may block it unless "Display pop-up windows while running in background" is allowed. If it's blocked, the relay falls back to the cloud after 4 s, which is slower.
- **The scam check is very strict**: any screen containing "OTP", "Aadhaar" or "KYC" is red, including real bank login or UIDAI pages. Pick the demo screens on purpose.
- **The guidance engine reacting to the relay panel**: when the panel opens mid-task the foreground app changes to Guido for about 1 s. "Which one?" already did this in session 1, but watch for a wrong-app message or a dot flicker.
- **Firestore rules**: they were written and reviewed but never run against the emulator or a real database. The join rule uses two `get()` calls. If joining fails, check the Rules playground first.
- **The 6-digit code** is guessable in theory (900,000 codes, 15-minute life, no rate limit). That's fine for a demo but not for production.
- **CameraX on old/odd phones**: if the preview stays black, check `GUIDO_READ: Camera start failed`.
- **Text size**: raising every label to 20sp may make the home screen's quick-task cards and the onboarding rows wrap or overflow on small phones. Look at them once.
- **Machine translations** everywhere (UI, spoken phrases, scam keywords) are unreviewed.
