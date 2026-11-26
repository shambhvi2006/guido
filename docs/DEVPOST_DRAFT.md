# Guido — Devpost draft

> Draft. Claims below are limited to features that build and have unit tests. Nothing has been tested on a real phone yet; every Android feature is marked **not yet tested on device** until that happens.

## Inspiration

Many older people in India own a smartphone but depend on a child or grandchild for anything beyond a phone call. Help is usually given by grabbing the phone and doing it for them, so they never learn. Many are also targeted by scam calls and messages asking for OTPs and "KYC updates". We wanted a patient helper that points instead of doing, speaks their language, and backs off as they learn.

## What it does

- **Step-by-step guidance on the real app:** say or type a task; Guido puts a dot on the next thing to tap and says the step in English, Hindi or Punjabi. *(not yet tested on device)*
- **"Which one?":** when two buttons look alike, Guido numbers them and asks; it remembers the choice. *(not yet tested on device)*
- **Read this to me:** photograph a bill, letter, medicine box or SMS; Guido explains what it is, what matters (amounts, dates) and what to do, and warns if it asks for an OTP or PIN. The photo is never saved. *(not yet tested on device)*
- **Is this safe?:** a scam check of the current screen or a pasted message: an instant offline check in three languages (a risky word like OTP alone is amber; together with pressure like "share" or "account will be blocked" it's red), then an AI verdict as a green, amber or red card, spoken aloud. *(not yet tested on device)*
- **Learns to let go:** after a few successful runs of the same task Guido says less, and later waits for the user to try first. *(not yet tested on device)*
- **Guido Family:** a family member pairs with a 6-digit code and sees live cards ("Mom got stuck on 'send photo on WhatsApp' at 4:12 PM", scam warnings in red). Only the event type and task text are shared, never the screen. *(not yet tested against a live Firestore database)*
- **Guido for Chrome:** click the icon (or Alt+G) and a small, colourful Guido card floats on the page. It puts a red dot, a spotlight and a speech bubble on the next thing to click, follows you across pages, and celebrates when you're done. It also has "Is this safe?" (spots a bank name on the wrong website, card + CVV or OTP requests on unknown sites, with a red banner), "Explain this form", "Explain this page", remembered "Which one?" choices, voice input and English/Hindi/Punjabi. Passwords and typed values are never read. *(tested end-to-end in Chromium with simulated AI answers; one real on-device run in Chrome)*
- **Works silently:** every feature works by typing, and a Sound-off setting shows big captions instead of speech. *(not yet tested on device)*
- Guido turns itself off inside banking and payment apps.

## How we built it

- Android (Kotlin) accessibility service + overlay; Chrome MV3 extension (TypeScript); family dashboard (TypeScript).
- **Firebase AI Logic hybrid inference** everywhere: `firebase-ai` + `firebase-ai-ondevice` on Android with `InferenceMode.PREFER_ON_DEVICE`, and `firebase/ai` hybrid mode in Chrome. The SDK's inference source drives the 🔒 / ☁️ badge.
- **App Check** (debug provider during the hackathon) on every AI call.
- **Firestore + Anonymous Auth** for the caregiver feed, with security rules that only let family members read a family's events.
- ML Kit text recognition (Latin + Devanagari) to find buttons on screen without AI.
- 126 Android unit tests, plus tests for the extension and dashboard.

## Challenges

- **Gemini Nano on Android only runs in the foreground.** Guido's guidance lives in a background accessibility service, so a call from there can never be on-device. We solved this with a translucent help panel that opens on top of the user's app: every AI call (planning, "Which one?", the screenshot fallback, the scam check) is made from that panel, and it closes again.
- **Punjabi OCR:** ML Kit has no on-device Gurmukhi recognizer, so for Punjabi Guido relies on the accessibility tree and the AI instead of OCR.
- **Matching Hindi and Punjabi labels:** the original matcher stripped every non-Latin character; it is now Unicode-aware.
- **App Check in an extension:** reCAPTCHA can't load in an extension page, so the extension uses the debug provider for now.
- **Hindi/Punjabi with Nano:** on-device models are best in English, so the cloud fallback matters more for Hindi and Punjabi.

## What's next

- Test on real phones with elderly users, and have native speakers review every Hindi and Punjabi sentence.
- A practice mode with safe fake screens.
- A production App Check provider for the extension.

## Team

- **Shambhvi Sharma**
- **Yash** (built the earlier Waylo prototype's Android and macOS apps)

## What existed before, and what we built during the hackathon

Guido grew out of **Waylo**, our earlier prototype: an Android accessibility app and a macOS app that guided people with a red dot, using their own server for AI and object detection.

**Reused from Waylo** (written before the hackathon, mostly by Yash):
- The Android app's foundation: the accessibility service, overlay, guidance engine and on-device element finder. This was the starting commit of this repo.
- The ideas and logic from the Waylo macOS app, ported to the Chrome extension:
  - planning a whole task once, then finding each step on the page by local text scoring (`chrome-extension/src/matcher.ts` is a port of its ElementFinder)
  - asking a clarifying question when a task is too vague
  - follow-up tasks
  - remembering plans that worked
  - US/UK spelling matching
  - focusing on an open dialog

**Built during the hackathon:**
- The move to Firebase: the Waylo server, YOLO detector and paywall were removed. In their place: Firebase AI Logic with hybrid on-device and cloud inference, App Check, Firestore and Anonymous Auth.
- The foreground help panel. On-device Gemini Nano only runs in the foreground, and this panel is how Guido gets around that.
- "Which one?" numbered choices.
- Hindi and Punjabi.
- Plan memory on Android.
- Read this to me.
- The scam shield, with shared rules on Android and the web.
- Learns to let go.
- The caregiver feed and dashboard.
- The Chrome extension: floating card, step detection, Is this page safe?, Explain this form, Explain this page, family link.
- The phone-test script and Diagnostics screen.
