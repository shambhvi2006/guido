# Waylo Hybrid: session summary (2026-11-23)

> **Note (session 2):** the app is now called **Guido** (`applicationId com.guido.app`), and log tags were renamed `WAYLO_*` → `GUIDO_*`; the tags below use the new names. See `SESSION_2_SUMMARY.md`.

Everything is in `~/waylo-hybrid/`, which is one local git repo. Nothing was pushed, no GitHub repo was created, and no server, AWS or cloud console was touched. `_reference/` is the read-only clone of the old app and is git-ignored.

- `android/`: the Android app (applicationId `com.waylo.hybrid`, Kotlin package still `com.waylo`).
- `chrome-extension/`: the Manifest V3 extension.
- `LICENSE`: Apache-2.0.
- `env.sh`: `. ./env.sh` sets `JAVA_HOME` and `ANDROID_HOME` for building (see Decisions).

At the end of the session, `./gradlew clean assembleDebug testDebugUnitTest` passes: **106 unit tests, 0 failures**. The extension passes `npm run build`, `npm run typecheck` and `npm test` (3 tests).

---

## 1. Done

| Task | What | Commit |
|---|---|---|
| Setup | Copied the Android app, changed applicationId to `com.waylo.hybrid`, added the Apache-2.0 LICENSE, git init. The baseline built before any changes. | `f64c0cb` |
| 1. Remove AWS / EC2 / YOLO / paywall | Deleted `YoloDetectionClient` and its test, and removed the YOLO layer from `FallbackHandler`. No `13.127…` URLs remain. `GeminiClient` and `GeminiVisionClient` now go through `AiRouter`. `FailureReportClient` writes to the local `RunReport` (`TODO(firestore)`). Added `BuildConfig.PAYWALL_ENABLED=false`, so `canStartTask()` and `isPro()` are always true. Removed `usesCleartextTraffic`, and dropped Retrofit and OkHttp. `FinancialAppGuard` is untouched. | `320284e` |
| 2. `AiRouter` + Firebase AI Logic | `ai/AiRouter.kt` is the only code that calls a model. It has `plan`, `pickNumber` and `explain`, and each returns `AiResult` (value, source ON_DEVICE/CLOUD/NOT_CONFIGURED/FAILED/CACHE, latency, error, on-device availability). App Check uses the debug provider. The google-services plugin is applied only if `app/google-services.json` exists. Prompts and parsing live in `AiPrompts.kt` and have unit tests. | `97ef79c` |
| 3. Help panel | `ui/HelpPanelActivity`: translucent, dimmed, no animation. A big bottom card with "What do you want to do?", a 🎤 Speak button, a text box, Go and Close. It shows "Thinking…" and a badge (🔒 On your phone / ☁️ Cloud help / ⚡ Remembered). The bottom-right overlay button opens it, and so does the main screen's Start button. | `98d9d70` |
| 4. "Which one?" + PickMemory | `ElementFinder.findCandidates` returns the top 2–4 near-tied candidates (pure logic in `selectAmbiguous` is unit-tested). `AmbiguityFlow` first tries a remembered pick and points at it. If there is none, it shows numbered circles and says the prompt, and the user's tap picks one, is remembered and advances the step. After 8 s with no tap, it opens the help panel in "pick" mode with a numbered screenshot and calls `AiRouter.pickNumber`. Big number buttons also let the user choose there. `PickMemory` stores fractions keyed by package + step text in SharedPreferences. | `5beb82e` |
| 5. English / Hindi / Punjabi | `AppLanguage` (EN/HI/PA → en-IN/hi-IN/pa-IN) is saved in prefs. `LanguageActivity` is the first screen, with three huge buttons. The app UI follows the choice. TTS and the speech recognizer use the locale and fall back to English, logging `GUIDO_LANG`. Hindi runs OCR as Latin plus Devanagari; Punjabi skips OCR. `values-hi` and `values-pa` cover every user-facing string and are marked MACHINE-TRANSLATED. No hardcoded `"en"` is left. | `0c4bba2` |
| 6. PlanCache | `data/PlanCache.kt` is a JSON file in app storage keyed by normalized task + language + package, max 200 entries, oldest dropped first. The help panel checks it before calling the AI (logs `GUIDO_CACHE: HIT …` and shows ⚡ Remembered). Plans are saved only when a task completes. Has unit tests. | `592ffa2` |
| 7. Restricted settings guide | `ui/RestrictedSettingsActivity`: a 3-step screen with "Open App info" and "Open Accessibility" buttons, in the chosen language. On Android 13+ the onboarding Accessibility button opens it. It closes itself once the service is on. | `dff548c` |
| 8. Chrome extension | MV3 side panel with a task box, EN/HI/PA picker, badge and `speechSynthesis`. The content script builds a numbered list of visible elements, draws a pulsing dot and ring or numbered circles, and reports clicks. Uses `firebase/ai` with `PREFER_ON_DEVICE` and calls `initializeDeviceModel()` on the Go click. App Check runs in debug mode. Config is a placeholder; the real `src/firebase-config.ts` is git-ignored. Includes a README. | `e0c53f1` |

## 2. Not done / partly done

- **Task 9 (Nano test app)** was skipped. There was no `nano-test-prompt.md` in `~/waylo-hybrid/`.
- **Spoken text inside `GuidanceEngine` is still English.** Lines like "Got it. Finding the steps for you.", "All done! Task complete." and other step phrases are hardcoded Kotlin strings in a 2,200-line engine. Only the strings in `strings.xml`, the AI instructions and the "Which one?" prompt are translated. Moving the engine's phrases into resources is the next i18n job.
- **Nothing was run on a device.** No phone was connected. Every Android UI change (help panel, numbered circles, language screen, restricted-settings screen) has been compiled and unit-tested but never seen on screen.
- **The extension has never been loaded in Chrome.** Chrome isn't installed on this Mac. It builds and type-checks, but the "loads without errors" check is still to do.
- **Commit `dff548c` (Task 7) doesn't build on its own.** Its `rs_*` strings arrived in the next commit (`0c4bba2`). Every later commit builds.
- **Developer Tools → "Test AI"** still calls `GuidanceEngine`/`GeminiClient` from a bottom sheet. That's fine for a quick test, but it isn't the help-panel path.

## 3. Decisions I made (disagree freely)

1. **Installed a toolchain.** This Mac had no JDK and no Android SDK, so I installed `openjdk@17` and `android-commandlinetools` with Homebrew, plus SDK platforms 34/35/36 and build-tools 34/35 under `/opt/homebrew/share/android-commandlinetools`. `env.sh` sets the paths. `android/local.properties` points at that SDK and is git-ignored.
2. **One git repo at `~/waylo-hybrid/`**, not inside `android/`. The setup script put `git init` in `android/` but `.gitignore` one level up. A root repo also covers `LICENSE`, `chrome-extension/` and this summary.
3. **Toolchain upgrade:** AGP 8.2.2 → **8.9.1**, Kotlin 1.9.22 → **2.4.0**, compileSdk 34 → **36**, targetSdk 34 → **35**. Firebase AI 18.2.0 pulls in kotlin-stdlib 2.4.0, which older Kotlin compilers can't read; Kotlin 2.2 failed. `kotlinOptions` became `kotlin { compilerOptions { … } }`.
4. **Cloud model = `gemini-3.5-flash-lite`**, not the `gemini-3.1-flash-lite` in the brief. The current Firebase web docs name 3.5-flash-lite as the SDK default. It's one place to change: `BuildConfig.CLOUD_MODEL` in `app/build.gradle.kts`, or `cloudModel` in the extension config.
5. **AiRouter retries cloud-only.** If the hybrid model throws (for example, on-device is blocked in the background), it retries once with a cloud-only model. `AiRouter.mode` (default `PREFER_ON_DEVICE`) can be switched to `PREFER_IN_CLOUD` after the phone test.
6. **Plain-text JSON prompting instead of `@Generable`/`generateObject`.** Structured output needs the KSP processor and kotlinx-serialization. I prompt for JSON and parse it leniently (fences stripped, outer `{}` found), which works the same on-device and in the cloud and keeps `PlanParser`'s `Step` format.
7. **The overlay's bottom-right button is the help-panel entry point.** It used to be a deprecated correction-flow button. It now shows from service start and stays after a task (it used to be torn down). The correction flow still opens with a volume-down double-press. It doesn't overlap the red Next button, which sits on the right edge, vertically centred.
8. **The main screen's Start button also goes through the help panel** (auto-start, then go home), so the plan's AI call happens while Waylo is in the foreground.
9. **Screen text is captured before the panel opens.** Otherwise the accessibility tree would describe Waylo itself. Waylo's own package is filtered out.
10. **`ElementFinder` matching is now Unicode-aware.** It used `[^a-z0-9 ]`, which erased every Hindi/Punjabi label. It now uses `\p{L}\p{M}\p{N}`. This affects all tree matching, not only the new code.
11. **PickMemory radius is 8 % of the screen.** A remembered pick only applies if a candidate lies within 0.08 (in fractions) of it. Otherwise Waylo asks again.
12. **PlanCache saves only completed tasks**, and never re-saves a cache hit. The key's package is the app that was in front when the user asked, not the plan's target app.
13. **Restricted-settings guide on Android 13+ only.** Older versions go straight to Accessibility settings.
14. **Developer-only strings are `translatable="false"`**, so translators only see user-facing text.
15. **Chrome extension uses esbuild + TypeScript, not Vite.** It's simpler for three IIFE entry points. Pinned versions are at least 2 weeks old: firebase **13.2.0** (latest was 13.4.0 from 16 Nov), esbuild 0.28.2, TypeScript 6.0.3, @types/chrome 0.3.7.
16. **The extension only asks the model about visible elements** (max 80), stops after 15 steps, and uses `choices` from the model to show "Which one?" circles.

## 4. What Shambhvi must do next

1. **Create the Firebase project**, enable **Firebase AI Logic** with the Gemini Developer API, and register the Android app with package **`com.waylo.hybrid`**. Put `google-services.json` in `android/app/`. The build picks it up automatically, and `BuildConfig.FIREBASE_CONFIGURED` becomes true.
2. **Register the Android App Check debug token:** run the app, read logcat tag `DebugAppCheckProvider` (Waylo also logs a hint under `GUIDO_APPCHECK`), then Firebase console → App Check → Apps → Manage debug tokens.
3. **Register a web app** for the extension. Copy `chrome-extension/src/firebase-config.example.ts` to `src/firebase-config.ts` and fill it in, including a reCAPTCHA v3 site key. Then `npm run build` and load `dist/` unpacked. Register the debug token that the side panel's DevTools console prints.
4. **Chrome flags:** `chrome://flags/#prompt-api-for-gemini-nano-multimodal-input` → Enabled, restart. Needs Chrome 139+.
5. **Have native speakers check** `android/app/src/main/res/values-hi/strings.xml`, `values-pa/strings.xml` and the `UI` table in `chrome-extension/src/prompts.ts`. All are machine-translated.
6. **Phone test of the on-device rule:** does Nano answer from `HelpPanelActivity`, and what does `GUIDO_AI` show for calls from the background (vision fallback)? If Nano is unreliable, set `AiRouter.mode = InferenceMode.PREFER_IN_CLOUD`.
7. Before the public repo: check that `README.md`, the license header and the repo description mention Firebase AI Logic + App Check (hackathon rules).

## 5. How to verify

```bash
cd ~/waylo-hybrid && . ./env.sh
cd android && ./gradlew assembleDebug testDebugUnitTest      # expect BUILD SUCCESSFUL, 106 tests
adb install -r app/build/outputs/apk/debug/app-debug.apk
adb logcat -s GUIDO_AI GUIDO_CACHE GUIDO_LANG GUIDO_APPCHECK DebugAppCheckProvider GUIDO_DOT
```

What to look for in logcat:

- `GUIDO_APPCHECK`: "Debug App Check provider installed…", then "App Check token OK". Without `google-services.json` it says "No google-services.json in this build".
- `GUIDO_AI`: `fn=plan source=ON_DEVICE|CLOUD|NOT_CONFIGURED|FAILED latencyMs=… onDeviceAvailable=true|false error=…`
- `GUIDO_CACHE`: `MISS '…'` on first run, `SAVED '…'` when the task completes, `HIT '…'` the next time (with the ⚡ Remembered badge).
- `GUIDO_LANG`: "TTS language set to hi-IN", or "TTS has no pa-IN … falling back to English". For Punjabi you'll also see "OCR skipped: no ML Kit recognizer for Gurmukhi".
- `GUIDO_DOT`: `findCandidates: … -> N candidates`, `AmbiguityFlow: asking user to pick among N`, `PickMemory saved …`, `AmbiguityFlow: PickMemory hit`.

Chrome extension:

```bash
cd ~/waylo-hybrid/chrome-extension && npm install && npm run build && npm run typecheck && npm test
```

Then load `dist/` at `chrome://extensions` and open the side panel's DevTools to see `GUIDO_AI fn=nextStep source=on_device|in_cloud`.

## 6. Risks I noticed

- **On-device vs background.** The vision fallback (`FallbackHandler` → `GeminiVisionClient`) still runs from the guidance service, not the help panel. On-device will fail there, so it relies on the SDK's cloud fallback and our cloud-only retry. It works but is always "cloud" and costs latency. Only `plan` and `pickNumber` go through the foreground panel.
- **Starting the panel from the overlay.** The service starts an activity. That is allowed because the app holds SYSTEM_ALERT_WINDOW and the tap is on our own overlay, but OEM ROMs (Xiaomi/Oppo) sometimes block background activity starts ("Display pop-up windows while running in background"). Test on the demo phone.
- **"Which one?" vs re-validation.** A dot placed from PickMemory can be re-checked by the existing `revalidatePlacement` loop, and since tree matching alone isn't confident, the dot may flicker or re-place. Watch for it on the device.
- **The ambiguity click handler advances immediately** on a tap that hits any candidate. If the app's own click events report a parent container, the bounds-contain check may pick the wrong candidate or none.
- **Gemini Nano officially validates only English and Korean** (per the Firebase docs). Hindi/Punjabi instructions from Nano may be poor, so expect cloud fallback to matter for HI/PA. On-device on Android also takes only one image and about 4,000 tokens per request; the screen list is capped at 60 items for this reason.
- **Model name `gemini-3.5-flash-lite`** is taken from the web docs' default. If the Android backend rejects it, change `CLOUD_MODEL`.
- **`firebase-ai-ondevice:16.0.0-beta08` is beta** and not in the BoM.
- **Extension App Check:** reCAPTCHA can't load inside an extension page (CSP). The debug token should bypass it, but a production (non-debug) App Check for the extension will need a custom provider.
- **Extension on single-page sites:** the content script decides "clicked" by a capture-phase click listener on the exact element. Sites that re-render the element before the click lands may never report it; the Stop button and a re-run are the escape hatch.
- **Machine translations** may sound unnatural or wrong to elderly users. Get them reviewed before judging.

## 7. Firebase API notes (what I actually used)

Read on 2026-11-23 from firebase.google.com (`ai-logic/hybrid/android/get-started`, `configuration-options`, the web hybrid pages, the App Check debug-provider page, and the Android release notes). I then checked every class name below against the downloaded AARs with `javap`.

**Android**

- `com.google.firebase:firebase-bom:35.2.0` → `firebase-ai` **18.2.0**, `firebase-appcheck-debug` **20.1.0**
- `com.google.firebase:firebase-ai-ondevice:` **16.0.0-beta08** (not in the BoM; needs minSdk 26)
- Gradle plugin `com.google.gms.google-services` 4.4.2, applied only if the json exists
- Model:
  ```kotlin
  @OptIn(PublicPreviewAPI::class)   // com.google.firebase.ai.type.PublicPreviewAPI
  Firebase.ai(backend = GenerativeBackend.googleAI())
      .generativeModel(modelName = BuildConfig.CLOUD_MODEL,
                       onDeviceConfig = OnDeviceConfig(mode = InferenceMode.PREFER_ON_DEVICE))
  ```
  `InferenceMode` and `OnDeviceConfig` are in `com.google.firebase.ai`; `GenerativeBackend` and `content {}` are in `com.google.firebase.ai.type`. `InferenceMode` values: `PREFER_ON_DEVICE`, `ONLY_ON_DEVICE`, `PREFER_IN_CLOUD`, `ONLY_IN_CLOUD`. `OnDeviceConfig` also takes maxOutputTokens, temperature, topK, seed, candidateCount, modelOption and enableThinking.
- **Which model answered:** yes, the SDK reports it. `GenerateContentResponse.inferenceSource` is a `com.google.firebase.ai.InferenceSource` with values `ON_DEVICE` / `IN_CLOUD`. `AiRouter` maps it to `AiSource`. For the cloud-only retry model it may be null, which is treated as CLOUD.
- **Status check:** `com.google.firebase.ai.ondevice.FirebaseAIOnDevice.checkStatus()` (suspend) returns `OnDeviceModelStatus` UNAVAILABLE / DOWNLOADABLE / DOWNLOADING / AVAILABLE. `download()` returns a `Flow<DownloadStatus>`. `AiRouter` records `onDeviceAvailable = (status == AVAILABLE)` on every call. `getBaseModelName` / `FeatureStatus` don't exist in this SDK. `GenerativeModel.onDeviceExtension` exists (docs: `warmUp()`), but I didn't use it.
- **`BACKGROUND_USE_BLOCKED`** doesn't appear in the Firebase AARs or docs. The docs only say "Your app can only run on-device inference when it's in the foreground". The underlying error would come wrapped (e.g. `FirebaseAIOnDeviceUnknownException` / `FirebaseAIOnDeviceNotAvailableException`). In `PREFER_ON_DEVICE` mode the SDK says it falls back to cloud.
- App Check: `Firebase.initialize(context)`, then `Firebase.appCheck.installAppCheckProviderFactory(DebugAppCheckProviderFactory.getInstance())` (`com.google.firebase.appcheck.debug`). The SDK logs the token under tag `DebugAppCheckProvider`.

**Web (extension)**

- `firebase` **13.2.0** (docs: hybrid needs 12.5+; Chrome 139+ desktop).
- `getAI(app, { backend: new GoogleAIBackend() })`, then `getGenerativeModel(ai, { mode: InferenceMode.PREFER_ON_DEVICE, inCloudParams: { model } })`.
- `model.initializeDeviceModel(onProgress)` is called on the Go click (it needs a user gesture).
- `result.response.inferenceSource` is `"on_device"` / `"in_cloud"` (lowercase string constants in 13.2.0).
- App Check: `self.FIREBASE_APPCHECK_DEBUG_TOKEN = true|"<token>"`, then `initializeAppCheck(app, { provider: new ReCaptchaV3Provider(siteKey) })`.
