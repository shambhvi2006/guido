# Guido for Chrome (Guido Hybrid)

Guido is a hackathon rebuild of an earlier prototype called Waylo. Everything in this folder was written during the hackathon.

A Manifest V3 side-panel extension. You type what you want to do on the current page; Guido puts a pulsing red dot on the next thing to click and says the step out loud in **English, Hindi or Punjabi**. When you click it, Guido looks at the page again and gives the next step.

AI runs through **Firebase AI Logic hybrid inference**: Gemini Nano inside Chrome when it's available (`InferenceMode.PREFER_ON_DEVICE`), the cloud model otherwise. The badge shows where it ran: "🔒 On your computer", "☁️ Cloud help" or "⚡ Remembered" (a "Which one?" choice you made before).

## Features

- **Step-by-step help** on any page: type a task → red dot + spoken step → click → next step.
- **Languages:** English, Hindi, Punjabi for every button, message and spoken line (`speechSynthesis` with `en-IN` / `hi-IN` / `pa-IN`). Hindi/Punjabi are machine-translated.
- **Which one?** When the model isn't sure, numbered circles appear on 2–4 options. Your click is remembered per site + step (`chrome.storage.local`), so next time Guido points straight at it.
- **🛡️ Is this page safe?** First an offline check (no AI) with the same rules as the Android app (`../shared/scam-rules.json`) plus website red flags:
  - the page names a bank or brand (SBI, HDFC, Aadhaar…) but the website address doesn't belong to it
  - it asks for card number + CVV on a site Guido doesn't recognise
  - it asks for an OTP on a non-bank website

  Then the model looks at the URL and visible text. The result is a green, amber or red card, spoken aloud. The AI can raise amber to red, never lower it.
- **📝 Explain this form:** lists the visible form fields (label, hint, type); the model explains each one in a simple sentence; click an item to put the dot on that field.
- **🔁 Say it again** and a **Sound** switch (off = text only).
- **👪 Family:** type the 6-digit code from Guido on your phone (Settings → Connect a family member). The computer joins the same family, so the dashboard shows phone and computer together. Events: task started / completed, stuck (no click for a minute), scam warning. Fails silently if Firestore isn't set up.

## Privacy

- **Passwords are never read**: `input[type=password]` is skipped everywhere.
- **What you type into forms never leaves the page.** Only labels, hints, field types and the page's visible text (max 4,000 characters, text inside inputs/textareas/editable areas skipped) go to the model.
- The family feed gets only the event type, your task text (long numbers masked as ••••), the site name, the language and where the AI ran. Never page text or screenshots.

## Build

```bash
npm install
cp src/firebase-config.example.ts src/firebase-config.ts   # then fill in your Firebase web config
npm run build        # → dist/
npm run typecheck
npm test             # prompts, safety rules, form helper, pick memory, family helpers
```

Without `src/firebase-config.ts` the build still works and the panel says "AI help isn't set up yet."

## Load it (unpacked)

1. Open `chrome://extensions`.
2. Turn on **Developer mode** (top right).
3. Click **Load unpacked** and pick the `dist/` folder.
4. Pin Guido and click its icon: the side panel opens.

## Turn on Gemini Nano (on-device)

Needs desktop Chrome **139 or newer** and Firebase JS SDK **12.5+** (this uses 13.2.0).

1. Open `chrome://flags/#prompt-api-for-gemini-nano-multimodal-input` and set it to **Enabled**. Restart Chrome.
2. The first time you press **Go**, Guido calls `initializeDeviceModel()` (it has to happen on a click) and the model starts downloading; progress shows under the result box. Until the download finishes, answers come from the cloud.
3. To check it yourself, open DevTools on any page and run `await LanguageModel.availability()`. You want `"available"`.

## App Check (debug)

The side panel sets `self.FIREBASE_APPCHECK_DEBUG_TOKEN` before `initializeAppCheck`. Open DevTools for the side panel (right-click inside it → Inspect), copy the debug token it prints, and add it in **Firebase console → App Check → Apps → Manage debug tokens**. To keep the same token between reinstalls, put it in `appCheckDebugToken` in `src/firebase-config.ts`.

## How it works

- `src/content.ts` lists visible buttons, links, inputs, selects and `role=button/link/...` elements as a numbered list (text / aria-label / placeholder), draws the dot and ring, or numbered circles when the model isn't sure ("Which one?"), and reports the click.
- `src/sidepanel.ts` sends the task and the numbered list to the model, which answers `{"number": N, "choices": [...], "instruction": "..."}` in the chosen language, then speaks it with `speechSynthesis` (`en-IN` / `hi-IN` / `pa-IN`).
- `src/safety.ts` is the page check; `src/family.ts` the caregiver feed.
- Logs to look for in the side panel console: `GUIDO_AI`, `GUIDO_SAFE`, `GUIDO_FAMILY`, `GUIDO_LANG`, `GUIDO_APPCHECK`.

Hindi and Punjabi UI text is machine-translated; please have a native speaker check it.

License: Apache-2.0 (see `../LICENSE`).
