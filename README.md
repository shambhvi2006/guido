# Guido

Guido helps elderly people and first-time smartphone users use their phone and the web. It puts a dot on the next thing to tap and says the step out loud in English, Hindi or Punjabi.

**Guido is a rebuild of an earlier prototype called Waylo.** Everything in this repository was written for the #BuildHybridAI hackathon, on Firebase AI Logic (hybrid on-device + cloud inference) with App Check. The source folder is still called `waylo-hybrid` and the Kotlin package is still `com.waylo`; the app's applicationId is `com.guido.app`.

- `android/`: the Android app
- `chrome-extension/`: the Chrome extension

License: Apache-2.0 (see `LICENSE`).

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
