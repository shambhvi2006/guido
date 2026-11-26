# Guido for Chrome (Guido Hybrid)

Guido is a hackathon rebuild of an earlier prototype called Waylo (Shambhvi Sharma and Yash). The extension was written during the hackathon. Its planning and matching logic is a TypeScript port of Yash's Waylo macOS app:
- `src/matcher.ts` comes from its ElementFinder.
- Plan once, clarifying questions, follow-ups and learned plans come from its guidance engine.

A Manifest V3 extension that shows a small Guido card on the page. You type what you want to do; Guido puts a red dot on the next thing to click and says the step out loud in **English, Hindi or Punjabi**. When you click it, Guido looks at the page again and gives the next step.

AI runs through **Firebase AI Logic hybrid inference**: Gemini Nano inside Chrome when it's available (`InferenceMode.PREFER_ON_DEVICE`), the cloud model otherwise. The badge shows where it ran: "🔒 On your computer", "☁️ Cloud help" or "⚡ Remembered" (a "Which one?" choice you made before).

## How it works for the user

Click the **Guido icon** in the toolbar (or press **Alt+G**). A small, plain **Guido card** (300 px wide) appears at the bottom right of the page. There's no side panel. Drag it by its top bar, shrink it to a small dot button with **–**, close it with **×**. It comes back by itself when the page changes.

1. Pick a language at the top (English · हिंदी · ਪੰਜਾਬੀ).
2. Type (or use the mic) what you want and press **Go**. Your recent tasks on this site appear as links.
3. A red dot and outline mark the next thing to click, with a small label: "3. Click the Search button." For typing steps the label shows exactly what to type. Guido also says it out loud (Settings → Sound to turn off).
4. Just do it. Guido notices on its own when you:
   - click the thing (even on sites that block click events)
   - click into a box it pointed at
   - type the words it showed, with or without pressing Enter
   - or the page address changes

   **I did it** moves on if something wasn't noticed; **Repeat** says it again; **Stop** or **Esc** stops.
5. When the task is done, a small "Done" note appears and Guido asks "Anything else?".

While guiding, the card shrinks to just the current step. It moves to the other side of the screen if it would cover the thing you need to click.

## How a task runs (plan once, match locally)

1. **One AI call plans the whole task** from the current page: a list of steps, each naming its target's visible label and kind (button, link, field…). If the task is too vague, the AI asks one short question instead, and your answer is added to the task.
2. **Each step is found on the page locally** by text scoring (`matcher.ts`). Whole words beat substrings, the right kind of control wins, British and American spellings match, and when a dialog is open only the dialog counts. Guido looks a couple of steps ahead in case one was already done.
3. **The AI is asked again only when a step can't be found** on the page as planned.
4. **A plan that worked is remembered** per site, task and language, so next time there's no AI call at all (badge: Remembered).
5. **Follow-ups:** after a task, the next task on the same tab tells the AI what you just did, so "now open the second one" makes sense.

## Features

- **Step-by-step help** on any page, across page loads.
- **Languages:** English, Hindi, Punjabi for every button, message and spoken line. Hindi/Punjabi are machine-translated.
- **Which one?** Numbered circles only when 2–4 options really look alike; your pick is remembered per site + step (⚡ Remembered).
- **🛡️ Is this safe?** An offline check (no AI) with the same rules as the Android app (`../shared/scam-rules.json`) plus website red flags:
  - a bank or brand name (SBI, HDFC, Aadhaar…) on a website that isn't theirs
  - card number + CVV on a site Guido doesn't recognise
  - an OTP request on a non-bank website

  Then the model looks at the URL and visible text. The result is a short note marked green, amber or red, spoken; dangerous pages also get a red bar across the top. The AI can raise amber to red, never lower it.
- **📝 Explain form:** lists the visible form fields; the model explains each one in a sentence; click an item to put the dot on that field.
- **📖 Explain page:** a short, simple summary of the page, spoken (the web version of the Android app's "Read this to me").
- **From the Mac app:** Alt+G shortcut, mic input, recent tasks, Esc to stop, "Anything else?" after a task.
- **⚙️ Settings:** sound on/off, speak slowly, family link, "Open as side panel" (the old panel is still there if you prefer it).
- **👪 Family:** type the 6-digit code from Guido on your phone; the computer joins the same family feed. Fails silently if Firestore isn't set up.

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
npm run e2e          # optional: real Chromium run with fake AI answers (downloads ~80 MB Chrome for Testing once); screenshots in e2e/shots/
```

Without `src/firebase-config.ts` the build still works and the panel says "AI help isn't set up yet."

## Load it (unpacked)

1. Open `chrome://extensions`.
2. Turn on **Developer mode** (top right).
3. Click **Load unpacked** and pick the `dist/` folder.
4. Pin Guido (🧩 → 📌) and click its icon: the Guido card appears on the page. (Chrome's own pages like `chrome://…` and the Web Store don't allow extensions.)

## Turn on Gemini Nano (on-device)

Needs desktop Chrome **139 or newer** and Firebase JS SDK **12.5+** (this uses 13.2.0).

1. Open `chrome://flags/#prompt-api-for-gemini-nano-multimodal-input` and set it to **Enabled**. Restart Chrome.
2. The first time you press **Go** (or a tool), Guido calls `initializeDeviceModel()` (it has to happen on a click) and the model starts downloading; progress shows under the result box. Until the download finishes, answers come from the cloud.
3. To check it yourself, open DevTools on any page and run `await LanguageModel.availability()`. You want `"available"`.

## App Check (debug)

The Guido app sets `self.FIREBASE_APPCHECK_DEBUG_TOKEN` before `initializeAppCheck`. The floating card and the side panel are the same extension page, so they share one debug token. To see it: right-click inside the Guido card → **Inspect**, and in the Console pick the **Guido** frame from the context dropdown (top left), or open the side panel and Inspect it. Copy the debug token it prints, and add it in **Firebase console → App Check → Apps → Manage debug tokens**. To keep the same token between reinstalls, put it in `appCheckDebugToken` in `src/firebase-config.ts`.

## How it works

- `src/content.ts` lists visible buttons, links, inputs, selects and `role=button/link/...` elements as a numbered list (text / aria-label / placeholder), draws the dot and ring, or numbered circles when the model isn't sure ("Which one?"), and reports the click.
- `src/sidepanel.ts` sends the task and the numbered list to the model, which answers `{"number": N, "choices": [...], "instruction": "..."}` in the chosen language, then speaks it with `speechSynthesis` (`en-IN` / `hi-IN` / `pa-IN`).
- `src/safety.ts` is the page check; `src/family.ts` the caregiver feed.
- `src/widget-host.ts` draws the floating card/bubble on the page (closed shadow DOM, iframe of `sidepanel.html?mode=widget`); `src/background.ts` handles the icon and Alt+G and remembers per tab whether the card is open.
- Logs to look for in the Guido frame's console: `GUIDO_AI`, `GUIDO_SAFE`, `GUIDO_FAMILY`, `GUIDO_LANG`, `GUIDO_APPCHECK`.

Hindi and Punjabi UI text is machine-translated; please have a native speaker check it.

License: Apache-2.0 (see `../LICENSE`).
