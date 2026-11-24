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
- **Guido for Chrome:** the same dot-and-voice guidance on websites in English, Hindi or Punjabi, plus "Is this page safe?" (spots a bank name on the wrong website, card + CVV or OTP requests on unknown sites), "Explain this form" (field by field, click to point at the field) and remembered "Which one?" choices. Passwords and typed values are never read. *(not yet loaded in Chrome)*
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

## What we built during the hackathon

Everything in this repository. Guido is a from-scratch rebuild on Firebase of an earlier prototype called Waylo. Waylo used its own server for AI and object detection; Guido removes that server entirely and uses Firebase AI Logic (hybrid on-device + cloud), App Check, Firestore and Anonymous Auth. During the hackathon we built: the hybrid AI router, the foreground help panel, the "Which one?" flow, Hindi and Punjabi support, plan memory, Read this to me, the scam shield, learns-to-let-go, the caregiver feed and dashboard, and the Chrome extension.
