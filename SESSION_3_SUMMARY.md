# Guido: session 3 summary (2026-11-24)

Everything is committed locally in `~/waylo-hybrid/`. Nothing was pushed, and no cloud console, EC2 or AWS was touched. Secrets are still git-ignored: `google-services.json`, every `firebase-config.ts`, and the new `test-logs/`.

At the end, after a clean build:
- **Android:** `./gradlew clean assembleDebug testDebugUnitTest` passes, **131 unit tests, 0 failures**.
- **Chrome extension:** build, typecheck and **13 tests** pass.
- **Dashboard:** build, typecheck and **4 tests** pass.
- **Not tested:** still no phone or Chrome. Every commit builds on its own.

## 1. Done

| Task | What | Commit |
|---|---|---|
| 1. Easy phone test | `scripts/phone-test.sh` handles the whole test from one command:<br>• checks adb and says clearly if no phone is connected or it shows "unauthorized"<br>• builds, installs and launches Guido<br>• prints the **App Check debug token in a yellow box** with the exact console path<br>• waits for Enter, then saves `test-logs/phone-test-<date-time>.txt` and prints a summary: AI calls by source, crashes, top errors<br>Also adds **Settings → 🩺 Diagnostics**: Nano status, a Download Nano button with progress, Firebase/App Check state, a Run a test button, and the last 10 AI calls. Plus `docs/PHONE_TEST.md`, a silent checklist that needs typing only. | `6437af3` |
| 2. Typing everywhere | **Settings → 🔊 Sound**: when off, nothing is spoken; every line appears as a big caption at the top of the screen. The one voice-only flow (the volume-button "what went wrong?") now opens the help panel for typing when Sound is off or the phone has no speech recognizer. The help panel, home screen and onboarding already had text boxes and buttons. | `ea926a9` |
| 3. Scam check less strict | The rules now live in one file, `shared/scam-rules.json`, used by Android and the extension:<br>• **red** = a risky word (OTP, KYC, Aadhaar…) **plus** pressure or sharing ("share", "will be blocked", "within 24 hours", "click this link"…), or an always-red phrase (lottery, AnyDesk…)<br>• **amber** = a risky word alone<br>• "Do not share" doesn't count as sharing<br>Tests use real-looking SMS in 3 languages: a bank OTP SMS is amber and a KYC scam is red. | `f32a18f` |
| 4. Say it again on the overlay | A 72dp round 🔁 button at the bottom centre while guiding. It repeats the step, spoken or as a caption, and moves to the bottom-left if the dot is in its spot. | `0050aff` |
| 5. Chrome extension | Added:<br>• **Which one?** memory per site + step, with the ⚡ Remembered badge<br>• **🛡️ Is this page safe?**: the same shared rules plus website red flags (a brand on the wrong domain, card + CVV on an unknown site, OTP on a non-bank site), then the model<br>• **📝 Explain this form**: click an item to put the dot on that field<br>• 🔁 Say it again and a Sound switch<br>• full EN/HI/PA UI<br>• **family link**, using the code from the phone<br>Never reads password fields or typed values. The README is updated. | `32f1099` |
| 6. Look and feel | Design tokens in one place per platform:<br>• accent **#F28C28** with dark text, a red dot, warm navy and warm white, 16px radius, text at 20/24/30<br>• a new Android icon (red dot + soft ring on orange)<br>• home screen: typed task box + big **🤝 Help me with my phone**, then big **Read this to me / Is this safe? / Settings**<br>• "Is this safe?" from home checks a pasted message (pre-filled from the clipboard)<br>• dashboard tidied for phone browsers | `52ae29a` |
| 7. Landing page | `site/index.html` (self-contained, light and dark, Hindi tagline, privacy section, placeholders for the video, downloads and GitHub). `firebase.json` now has `hosting` → `site/`. Not deployed. | `621241d` |
| 8. Video script | `docs/VIDEO_SCRIPT.md`: 3 minutes with timings, voice-over, and which shots need a real phone. | `58fe4eb` |
| Summary | This file. The Devpost draft now lists the new extension features and silent mode. | (next commit) |

## 2. Not done / partly done

- **Nothing was run on a phone or in Chrome**, and nothing ran against a real Firestore database. Everything below is "builds and has unit tests", not "seen working".
- **Diagnostics shows no base model name.** The on-device SDK has no call that returns it, so the screen says "Gemini Nano (Android AICore, chosen by the system)" and shows the cloud model name.
- **The extension has no icon images** (Chrome shows a letter), and the extension can't use the 🔒 / ☁️ source for "Explain this form" if the SDK doesn't report it.
- **The phone-test script's log summary was never run against real logs.** The syntax was checked and the "no phone" path was run.
- **The root README's hybrid-inference table** wasn't changed. It's still accurate, but it doesn't mention the extension's new safety or form features. The Devpost draft does.

## 3. Decisions I made

1. **Diagnostics is English only** (it's for testing and the demo, not for elderly users).
2. **AI call history stays in memory** (last 10: feature, source, ms, error) and never stores prompts or answers.
3. **The script waits up to 30 s for the debug token** and prints only the token from the `DebugAppCheckProvider` line. The saved log contains the token, so `test-logs/` is git-ignored and the script says not to post it publicly.
4. **Sound off = captions in an overlay** at the top of the screen, non-touchable, hidden after reading time (3.5 s + 60 ms per character, max 12 s). Screens that already show the text (Read this to me) don't add a caption.
5. **Scam rules:** I removed words that caused false alarms on genuine screens:
   - bare "pin" and "block" (WhatsApp's "Pin chat", bank SMS "call to block card")
   - "enter your" and "provide" as pressure words (a bank login says "Enter your PIN")
   - bare पिन / ਪਿੰਨ
   The AI can raise amber to red but never lowers a local result.
6. **"Is this safe?" from the home screen** checks a pasted message: checking Guido's own screen would be pointless. Android 12+ shows a small "pasted from clipboard" notice; that's expected.
7. **Card number + CVV on a site Guido doesn't recognise = red** (as specified). Big known shops and banks are allowed. **Genuine small shops will also show red**, so the reason text says Guido "doesn't recognise" the site rather than calling it a scam.
8. **Brand mismatch only counts** when the brand is in the page title, or the page has a form. A news article that mentions SBI isn't flagged.
9. **The extension joins the phone's family** using the phone's 6-digit code, so phone and computer show in one feed. There's no separate code flow for the computer and no rules change. Events from the computer show as "Chrome · <site>".
10. **"Stuck" in the extension** = no click on the pointed element for 60 s (once per step).
11. **Orange accent with dark text** (`#1A1206`, about 8:1). White on `#F28C28` fails contrast. The old colour names (`coral`, `navy`) now point at the new tokens, so every existing screen picked up the look.
12. **The extension is now minified** (sidepanel.js 715 KB instead of 1.4 MB, mostly Firestore).

## 4. What Shambhvi does next

1. **Run the phone test** (in a quiet place it's typing only):
   ```bash
   cd ~/waylo-hybrid && ./scripts/phone-test.sh
   ```
2. **Paste the token it prints**: Firebase console → project **guido** → App Check → Apps → Guido (Android) → ⋮ → Manage debug tokens → Add → Save.
3. **Follow `docs/PHONE_TEST.md`**: Diagnostics → Run a test; WhatsApp → round button → type "send a photo"; Read this to me on a printed page; Is this safe? on a bank OTP SMS (should be amber) and a scam-style SMS (should be red). Then press Enter in the script and send back the log file + notes.
4. If not done yet: **enable Firestore + Anonymous Auth and deploy the rules** (root `README.md` → "Caregiver dashboard setup"):
   ```bash
   cd ~/waylo-hybrid && npx firebase-tools@14 deploy --only firestore:rules --project guido-40bad
   ```
5. **Fill in `firebase-config.ts`** for `chrome-extension/src/` and `dashboard/src/`, load the extension (`npm run build`, then `dist/` in `chrome://extensions`), and register its debug token.
6. **Record the demo** using `docs/VIDEO_SCRIPT.md`.
7. **Native speakers review** the Hindi and Punjabi text (Android strings, `shared/scam-rules.json`, the `UI` table in `chrome-extension/src/prompts.ts`).
8. Later: replace the TODO links in `site/index.html`, then `firebase deploy --only hosting`, only when you decide to.

## 5. Risks for the demo

- **App Check token**: if it isn't registered for the exact install you demo with, every AI feature fails. Reinstalling or clearing data makes a new token, so run the script again.
- **Nano may not be on the demo phone**: Diagnostics will say UNAVAILABLE and everything will show ☁️. Check this early; the video script says "on-device when the phone supports it".
- **The overlay 🔁 button and captions are new and unseen**: they might overlap app UI on small screens. The button moves away from the dot but not from other app buttons.
- **Home screen text at 20sp+** may wrap on small phones.
- **Scam rules can still be wrong both ways**: a scam with no risky word relies on the AI, and an unusual genuine message with "share" + "OTP" in a non-negated way will be red. Prepare the demo SMS in advance.
- **The extension's "Is this page safe?" on real bank sites**: the brand domain list is short (SBI, HDFC, ICICI, Axis, PNB, BoB, Kotak, Paytm, PhonePe, UIDAI, Income Tax, IRCTC, Amazon, Flipkart). A real site on a domain not in the list that shows one of these names in its title will be red.
- **Firestore rules** are still unrun against a real database.
- **Machine translations** everywhere are unreviewed.
