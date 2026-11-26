# Guido

Guido helps elderly people and first-time smartphone users in India use their phone and the web on their own. It puts a dot on the next thing to tap and says the step out loud in **English, Hindi or Punjabi**. It also reads letters and bills aloud, warns about scams, and steps back as the user learns.

**Guido is a rebuild of an earlier prototype called Waylo**, by Shambhvi Sharma and Yash. The Android app started from Waylo's Android code. The Chrome extension borrows ideas and logic from Waylo's macOS app, ported to TypeScript: plan once, local element matching, clarifying questions, follow-ups and learned plans. For #BuildHybridAI we moved everything to **Firebase AI Logic** (hybrid on-device + cloud inference) with **App Check**, and built the features listed in `docs/DEVPOST_DRAFT.md`. The earlier Waylo backend (its own server) is not used here. The folder is still called `waylo-hybrid` and the Kotlin package is still `com.waylo`; the app's applicationId is `com.guido.app`.

Guido is free to use. License: Apache-2.0 (see `LICENSE`).

| Folder | What |
|---|---|
| `android/` | The Android app (accessibility service + overlay + help panel) |
| `chrome-extension/` | Guido for Chrome (Manifest V3 side panel) |
| `dashboard/` | Guido Family: a live web page for a family member |
| `firestore.rules`, `firebase.json` | Security rules for the caregiver feed |

## Who it's for

People who can't yet use a smartphone confidently, often older parents. They can say what they want ("send a photo to my son on WhatsApp") and be walked through it in their own language, step by step, on the real app.

## How hybrid inference is used

Every AI call goes through Firebase AI Logic (`AiRouter` on Android, `firebase/ai` in the extension), with `PREFER_ON_DEVICE` and a cloud fallback. On Android, on-device Gemini Nano only runs while Guido is the foreground app. So every AI call is made from Guido's own screens: the translucent help panel opens on top of the user's app for this.

| Feature | Where it runs | Why |
|---|---|---|
| Plan the steps for a task | On-device first, cloud fallback | Screen text stays on the phone when Nano is available; the cloud handles long or Hindi/Punjabi plans better |
| "Which one?" (pick among look-alike buttons) | On-device first, cloud fallback | One screenshot with numbers, a one-number answer: a good fit for Nano |
| Screenshot fallback (can't find a button) | On-device first via the help panel relay, cloud if the panel can't open | Runs in the foreground so Nano may answer |
| Read this to me (photo of a bill or letter) | On-device first, cloud fallback | The photo is never saved; on-device keeps it on the phone |
| Is this safe? (scam shield) | Local keyword check (no AI), then on-device first, cloud fallback | The keyword check works offline and instantly; the AI explains less obvious cases |
| Plan memory (⚡ Remembered) | No AI at all | A plan that worked before is reused from the phone's storage |
| Chrome extension next step | On-device (Chrome's Gemini Nano) first, cloud fallback | Same hybrid API on the web |

Every answer shows where it ran: 🔒 On your phone, ☁️ Cloud help, or ⚡ Remembered.

## Build and run

```bash
cd ~/waylo-hybrid && . ./env.sh
cd android && ./gradlew assembleDebug testDebugUnitTest
adb install -r app/build/outputs/apk/debug/app-debug.apk
```

```bash
cd ~/waylo-hybrid/chrome-extension && npm install && npm run build && npm test
```

```bash
cd ~/waylo-hybrid/dashboard && npm install && npm run build && npm test
```

## Firebase setup

1. `android/app/google-services.json` for the Android app `com.guido.app` (git-ignored; the build works without it, AI then says "not set up").
2. **App Check** is enforced for AI Logic. Register the debug token: run the app, read logcat tag `DebugAppCheckProvider`, then Firebase console → App Check → Apps → Manage debug tokens. For the extension, register the token its side panel prints.
3. Extension: copy `chrome-extension/src/firebase-config.example.ts` → `src/firebase-config.ts` and fill it in.

## Caregiver dashboard setup (console steps)

Firestore is not enabled yet, so the caregiver feed does nothing until these are done. The app only logs `GUIDO_FAMILY … not sent` until then.

1. Firebase console → **Build → Firestore Database → Create database** (production mode, region `asia-south1` (Mumbai) is closest to India).
2. Firebase console → **Build → Authentication → Get started → Sign-in method → Anonymous → Enable**.
3. Deploy the rules from this repo (Firebase CLI, logged in as you):
   ```bash
   cd ~/waylo-hybrid && npx firebase-tools@14 deploy --only firestore:rules --project guido-40bad
   ```
   Or paste `firestore.rules` into Firestore → Rules → Publish.
4. Firestore will ask for a single-field index only if you change the query; `orderBy("at")` on one collection needs none.
5. Dashboard config: copy `dashboard/src/firebase-config.example.ts` → `dashboard/src/firebase-config.ts` and fill in the "Guido Chrome" web app config (or register a separate "Guido Family" web app). Then `cd dashboard && npm install && npm run serve`.
6. On the phone: Guido → ⚙️ Settings → **Connect a family member** → type the 6-digit code on the dashboard within 15 minutes.
