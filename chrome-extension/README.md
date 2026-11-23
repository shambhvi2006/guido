# Guido for Chrome (Guido Hybrid)

Guido is a hackathon rebuild of an earlier prototype called Waylo. Everything in this folder was written during the hackathon.

A Manifest V3 side-panel extension. You type what you want to do on the current page; Guido puts a pulsing red dot on the next thing to click and says the step out loud in **English, Hindi or Punjabi**. When you click it, Guido looks at the page again and gives the next step.

AI runs through **Firebase AI Logic hybrid inference**: Gemini Nano inside Chrome when it's available (`InferenceMode.PREFER_ON_DEVICE`), the cloud model otherwise. The badge shows where it ran: "🔒 On your computer" or "☁️ Cloud help".

## Build

```bash
npm install
cp src/firebase-config.example.ts src/firebase-config.ts   # then fill in your Firebase web config
npm run build        # → dist/
npm run typecheck
npm test             # prompt/parse unit tests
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
- Logs to look for in the side panel console: `GUIDO_AI`, `GUIDO_LANG`, `GUIDO_APPCHECK`.

Hindi and Punjabi UI text is machine-translated; please have a native speaker check it.

License: Apache-2.0 (see `../LICENSE`).
