# Guido: session 4 summary (2026-11-25), Chrome extension rework

> **Update (2026-11-26):** the colourful look described below (gradients, spotlight, confetti, emoji tiles) was replaced by a small, plain card after feedback, and step detection was rewritten (commit `ac73fb4`). See `chrome-extension/README.md` → "How it works for the user".

You asked for:
- no big side panel
- the extension to work on its own
- a smooth, colourful look
- the Mac app's good parts brought over

Everything is committed locally. Nothing was pushed.

## What to do when you're back (2 minutes)

1. Go to `chrome://extensions` and click ↻ on **Guido**. If Chrome asks about permissions, click **Allow**.
2. Open any website **in a new tab**, for example `https://www.wikipedia.org`.
3. Click the **Guido icon** in the toolbar, or press **Alt+G**. A small orange-and-navy **Guido card** appears at the bottom right of the page.
4. Tap **हिंदी** or **ਪੰਜਾਬੀ** at the top if you want, type `find india`, and press **Go**.

Your App Check debug token is still valid: the floating card and the old side panel are the same extension page, so they share it.

## What changed

**How it opens**
- The toolbar icon or **Alt+G** opens a **floating card on the page**, not the side panel.
- Drag it by the orange bar.
- **–** shrinks it to a pulsing Guido bubble; **×** closes it.
- It **comes back after the page changes**, and a running task **continues on the next page** by itself.

**Guidance on the page**
- A red dot with an **orange spotlight**.
- A **speech bubble** next to it: "2 · Click India in the results".
- For typing steps, a ⌨️ chip with **exactly what to type**.
- On a text box, the dot sits at the right end so it doesn't cover your text.

**While guiding**, the card shrinks to just the step, with these buttons:
- **✅ I did it** if a click wasn't noticed
- **🔁** to say it again
- **⏹** or **Esc** to stop

**Other behaviour**
- **When done:** 🎉 confetti and "Anything else?".
- **Covering:** the card moves to the other side if it covers the thing to click.

**Colourful home view**
- Language pills (English · हिंदी · ਪੰਜਾਬੀ).
- A big task box with 🎤.
- **Recent tasks** for this site, plus suggestion chips.
- Three tiles: 🛡️ **Is this safe?** (green), 📝 **Explain form** (blue), 📖 **Explain page** (purple, new: a short spoken summary of the page).

**Scam pages** now also get a **red banner across the top of the page**.

**From the Mac app:** the global shortcut (Alt+G), mic input, the recent tasks list, Esc to stop, and "Anything else?" after a task. I left out the Mac app's "do it for you" agent mode on purpose: Guido teaches and doesn't take over.

**Fixes:**
- No more reCAPTCHA errors in the console. With only a debug token, Guido no longer tries to load reCAPTCHA, which extensions block.
- A final page with nothing clickable (like the article you wanted) now ends with "Done" instead of "Sorry".

## How I tested it

I ran the real extension in Chromium (Chrome for Testing, a throwaway profile, not your Chrome). It used a small local test website and **fake AI answers**. All of this passed:
- open the card
- a 3-step task across 3 pages
- 🎉 at the end
- a fake "SBI KYC" page shows red with a banner
- the form helper lists fields and skips the password
- shrink to a bubble
- switch to Hindi

I looked at the screenshots and fixed what looked wrong:
- the spotlight dimmed the card
- the card didn't shrink while guiding
- the dot covered the text in the search box
- the red card was cut off

To re-run the test: `cd ~/waylo-hybrid/chrome-extension && npm run e2e`. The first run downloads about 80 MB; screenshots land in `e2e/shots/`. Unit tests: extension 18, dashboard 4 and Android all pass.

**Not tested:**
- real AI answers in the new card (your earlier on-device run was in the side panel)
- the mic inside the card, since some websites block microphone use in embedded frames; typing always works
- Alt+G on your Mac, in case another app already uses it

## Commits

- `b015ecf`: floating widget, on-page bubble, spotlight, confetti, scam banner, Mac app features, reCAPTCHA fix, e2e test
- next commit: language pills, README, Devpost draft, this summary
