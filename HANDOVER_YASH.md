# Yash: everything you need to take over Guido

Repo: https://github.com/shambhvi2006/guido

You are taking Guido to two hackathons:

| Hackathon | Deadline | Platforms | Must have |
|---|---|---|---|
| **#BuildHybridAI** (Google / Firebase) | **Mon 1 Dec, 3:30 AM IST** | Android app + Chrome extension | See section 5 |
| **SLAY HACKS** | **Sun 7 Dec** | Android + Mac | See section 6. Confirm the exact rules on the event page; they are not written down anywhere in this repo |

Read this file first. Then read `docs/PRD.md` for the details:
- what is built
- which file does what
- what is tested
- what is left

---

## 1. Get set up (about 30 minutes)

### 1.1 Things Shambhvi must send you privately (never through GitHub)

These files are git-ignored on purpose. Without them the AI features say "not set up".

| File | Put it at |
|---|---|
| `google-services.json` | `android/app/google-services.json` |
| `firebase-config.ts` (Chrome) | `chrome-extension/src/firebase-config.ts` |
| `firebase-config.ts` (dashboard) | `dashboard/src/firebase-config.ts` (the same content works) |

Shambhvi also needs to **add you to the Firebase project `guido-40bad`**: Firebase console → ⚙️ Project settings → Users and permissions → Add member → your Google account → Editor. You need this to register App Check tokens, turn on Firestore and deploy.

### 1.2 Tools

- JDK 17, the Android SDK (platform 35), and adb
- Node 20 or newer
- Chrome 138 or newer (for on-device Gemini Nano)
- An Android phone with USB debugging on. A Pixel 8/9 or Galaxy S24/S25 has the best chance of running Gemini Nano.

`env.sh` points at Shambhvi's Homebrew paths. Edit `JAVA_HOME` and `ANDROID_HOME` in it to match your Mac, or set them yourself.

### 1.3 Clone and build everything

```bash
git clone https://github.com/shambhvi2006/guido.git && cd guido
```

```bash
. ./env.sh && cd android && ./gradlew assembleDebug testDebugUnitTest && cd ..
```

```bash
cd chrome-extension && npm install && npm run build && npm test && cd ..
```

```bash
cd dashboard && npm install && npm run build && npm test && cd ..
```

What you should see:
- Android: 132 tests pass.
- Extension: 30 tests pass. `npm run build` prints a big red warning if `src/firebase-config.ts` is missing.
- Dashboard: 4 tests pass.

Optional: `cd chrome-extension && npm run e2e` runs the extension in a throwaway Chromium with fake AI. It downloads about 80 MB once, and screenshots go to `e2e/shots/`.

---

## 2. App Check: the thing that breaks everything if you forget it

App Check is enforced. Every new install or Chrome profile gets a **debug token**, and until that token is registered **every AI call fails**. That is expected; don't change the code to get around it.

**Android:**

```bash
./scripts/phone-test.sh
```

The script installs the app, launches it and prints the token in a yellow box. Then: Firebase console → **App Check** → **Apps** → Guido (Android) → ⋮ → **Manage debug tokens** → Add → paste → Save. Reinstalling the app or clearing its data creates a new token, so register again after either.

**Chrome:**
1. Load the extension: `chrome://extensions` → Developer mode → **Load unpacked** → `chrome-extension/dist/`.
2. Open any website, click the Guido icon, and open the card's DevTools console. To do that, right-click inside the card → Inspect.
3. Copy the App Check debug token it logs.
4. Register it the same way under the **web app**.

**Before any demo or recording, register fresh tokens for the exact phone and Chrome profile you will use.**

---

## 3. Turn on the family feed (once, about 10 minutes)

Firestore has never been switched on, so the family feed has never run live.

1. Firebase console → **Firestore Database** → Create database → production mode → region `asia-south1`.
2. **Authentication** → Get started → Sign-in method → **Anonymous** → Enable.
3. Deploy the rules:
   ```bash
   npx firebase-tools@14 deploy --only firestore:rules --project guido-40bad
   ```
4. Start the dashboard with `cd dashboard && npm run serve` (it runs at http://localhost:5173).
5. On the phone: Guido → Settings → **Connect a family member**, then type the 6-digit code into the dashboard within 15 minutes.
6. Do one task on the phone and check that a card appears on the dashboard.

---

## 4. Gemini Nano (on-device), so the 🔒 badge shows

**Android:** Guido → Settings → **Diagnostics**.
- If Nano says DOWNLOADABLE, tap Download.
- Then tap **Run a test**, which shows whether the answer came from the device or the cloud.
- If it says UNAVAILABLE, that phone can't run Nano. Everything still works through the cloud (☁️), but borrow a supported phone for the video if you can.

**Chrome:**
1. Open `chrome://on-device-internals` and check the model is ready. If it isn't, enable `chrome://flags/#optimization-guide-on-device-model` and `#prompt-api-for-gemini-nano`, restart Chrome, and wait for the download.
2. Then run a task in Guido. The card's badge shows 🔒 when it ran on the device.

---

## 5. #BuildHybridAI: checklist (deadline 1 Dec, 3:30 AM IST)

**Rules** (from our task brief):
- Every AI feature must call **Firebase AI Logic** at runtime.
- **App Check** is required; debug tokens are fine.
- The project must be **free to use**.
- The code must be in a **public repo** with an open-source license. This repo is Apache-2.0.
- We are entering with the **Android app + Chrome extension**.

Do these in order:

- [ ] **1. Set up** (sections 1–2) and confirm the builds and tests pass on your machine.
- [ ] **2. Test the Chrome extension with real AI.** It has only been tested with fake AI since the last big change.
  - Run 4–5 real tasks:
    - Wikipedia: "find India"
    - a site's contact page
    - a Google search
    - a form ("Explain this form")
    - a scam-looking page ("Is this page safe?")
  - Run one task twice: the second run should say **Remembered** and make no AI call.
  - Fix anything that breaks. Step finding is in `src/matcher.ts`, and the step loop is `nextStep()` in `src/sidepanel.ts`.
- [ ] **3. Test the Android app on a real phone.** It has **never** run on a device.
  - Run `./scripts/phone-test.sh` and follow `docs/PHONE_TEST.md`.
  - Must-pass:
    - one full WhatsApp task ("send a photo to …")
    - Is this safe? on a scam SMS (red) and a bank OTP SMS (amber)
    - Read this to me on a printed bill
  - Send the saved `test-logs/…` file to yourself and fix the crashes first. Don't commit it: it contains the token.
- [ ] **4. Turn on the family feed** (section 3), so the video can show it live.
- [ ] **5. Record the video**: about 3 minutes, following `docs/VIDEO_SCRIPT.md`.
  - Show the 🔒 / ☁️ badge.
  - Show Hindi or Punjabi.
  - Show a scam turning red.
  - Show the family card appearing.
  - Upload it to YouTube (unlisted is fine).
- [ ] **6. Update the website** `site/index.html`: search for `TODO` and fill in the video embed, the APK link, the extension zip link and the GitHub link. Then deploy:
  ```bash
  npx firebase-tools@14 deploy --only hosting --project guido-40bad
  ```
- [ ] **7. Make downloadable builds.**
  - **APK:** `./gradlew assembleDebug` creates `android/app/build/outputs/apk/debug/app-debug.apk`. Attach it to a GitHub Release.
  - **Extension:** zip `chrome-extension/dist/` and attach it to the same release. Don't commit `dist/`.
- [ ] **8. Write the Devpost entry** from `docs/DEVPOST_DRAFT.md`.
  - Replace each "not yet tested on device" with what you actually tested.
  - Check the **"What existed before / what we built during the hackathon"** section with Shambhvi.
  - Add the repo link, video link and website link.
- [ ] **9. Final check before submitting:**
  - The repo is public, with LICENSE present.
  - `git ls-files | grep -E "google-services|firebase-config.ts$"` prints nothing.
  - Your App Check debug tokens are registered.
  - The video plays.

---

## 6. SLAY HACKS: checklist (deadline 7 Dec)

The platforms are **Android + Mac**. **Confirm the submission rules, judging criteria and required links on the SLAY HACKS page**; I couldn't find them online.

- [ ] **Android:** the same app as above. Use the week after 1 Dec to fix what real testing found.
- [ ] **Mac: your Waylo macOS app.** It is **not** in this repo; only a local reference copy was kept, and it's git-ignored. You have the real source. Decide with Shambhvi whether:
  - (a) it goes in this repo as `macos/`, renamed to Guido, or
  - (b) it stays in its own repo and links here.

  If it keeps its own server or AI setup, say so honestly in the entry. Only the Android and Chrome parts use Firebase AI Logic.
- [ ] **Hindi and Punjabi review by a native speaker.** Everything is machine-translated today:
  - `android/app/src/main/res/values-hi/`, `values-pa/`
  - `shared/scam-rules.json`
  - the `UI` table in `chrome-extension/src/prompts.ts`
- [ ] **Try it with 2–3 real older users.** Write down where they get stuck and fix the top 3. This is the strongest story for judges.
- [ ] Reuse the video, website and Devpost text. Add whatever SLAY HACKS asks for specifically.
- [ ] Optional if time: a production App Check provider (Play Integrity for Android), a release-signed APK, and expanding the bank/brand domain list in `chrome-extension/src/safety.ts`.

---

## 7. Rules we've kept so far (please keep them)

- **Never commit secrets.** The three config files in 1.1 and `test-logs/` stay git-ignored.
- **Guido points; it never taps or clicks for the user.**
- **`android/.../guidance/FinancialAppGuard.kt` stays exactly as it is.** Guido is off in banking and UPI apps.
- **Scam check:** the AI can raise amber to red, never lower a local result.
- **Passwords and typed values** are never read or sent.
- **The family feed** gets only the event type, the task text, the app or site, the language and the AI source. Never screens.
- **The extension UI stays small and plain:** one white card and a red dot. Shambhvi asked for this; the colourful version was rejected.

---

## 8. Where things are

| What | Where |
|---|---|
| Full product doc (aim, features → files, tests, what's left, risks) | `docs/PRD.md` |
| Android app (Kotlin; the package is still `com.waylo`, the app id is `com.guido.app`) | `android/app/src/main/java/com/waylo/` |
| Android AI calls (hybrid) | `ai/AiRouter.kt`, `ui/HelpPanelActivity.kt` |
| Chrome extension | `chrome-extension/src/`: `sidepanel.ts` (card logic), `content.ts` (page dot and step detection), `matcher.ts` (your ElementFinder, ported) |
| Family dashboard | `dashboard/src/main.ts` |
| Scam rules (shared by Android and Chrome) | `shared/scam-rules.json` |
| Firestore rules | `firestore.rules` |
| Website | `site/index.html` |
| Phone test script and checklist | `scripts/phone-test.sh`, `docs/PHONE_TEST.md` |
| Video script | `docs/VIDEO_SCRIPT.md` |
| Devpost draft | `docs/DEVPOST_DRAFT.md` |
| History of earlier work sessions | `SESSION_SUMMARY.md`, `SESSION_2_SUMMARY.md` … `SESSION_4_SUMMARY.md` |

**Known risks for the demo:**
- unregistered App Check tokens
- Nano not available on the demo device
- the scam rules being wrong on an unusual message (prepare demo SMS and pages in advance)
- Firestore rules that have never run live
- unreviewed translations
