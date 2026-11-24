# Guido phone test (silent: typing only)

Everything below works without speaking. Turn **Sound off** in Guido → ⚙️ Settings if you're in a quiet place: Guido then shows captions instead of talking.

## 0. Before you start

- Phone: Android 10+ (Gemini Nano needs a supported phone, e.g. Pixel 8/9/10 or Galaxy S24/S25; other phones use the cloud).
- On the phone: Settings → About phone → tap *Build number* 7 times → Developer options → **USB debugging** on.
- Plug in with USB. On the popup, tap **Allow** (tick *Always allow*).

## 1. Install and register the token

```bash
cd ~/waylo-hybrid && ./scripts/phone-test.sh
```

1. The script builds, installs and opens Guido, then prints the **App Check debug token** in a yellow box.
2. Firebase console → project **guido** → Build → **App Check** → **Apps** → Guido (Android) → ⋮ → **Manage debug tokens** → Add → paste → Save.
3. On the phone: pick a language, then go through the setup screens (overlay, Accessibility, screen capture). On Android 13+, if Accessibility is greyed out, follow Guido's "Allow restricted settings" screen.
4. Leave the script waiting. Don't press Enter yet.

## 2. The tests

Write down the badge you see each time: 🔒 On your phone / ☁️ Cloud help / ⚡ Remembered / an error.

1. **Diagnostics:** Guido → ⚙️ Settings → 🩺 Diagnostics.
   - Note the **Nano status**. If it says DOWNLOADABLE, tap ⬇️ Download Nano and wait for 100%.
   - Tap ▶️ **Run a test**. Note: the badge, the time in ms, any error.
2. **Help with WhatsApp:** open WhatsApp → tap Guido's round button (bottom right) → type `send a photo` → **Go**.
   - Note the badge. Follow the dot for 2–3 steps. Did the dot land on the right thing?
   - Use the 🔁 button near the bottom if you want the step again.
3. **Read this to me:** Guido home → 📄 Read this to me → allow the camera → point at a printed page or bill → 📸 Take photo.
   - Note: badge, time, was the explanation right? (Check the gallery: no photo should be saved.)
4. **Is this safe?:** open an SMS (a real bank OTP SMS is a good test) → Guido's round button → 🛡️ Is this safe?
   - A real bank OTP SMS should be **amber** ("be careful"), not red. A message like "share your OTP to avoid account block" should be **red**.
5. Back on the Mac, press **Enter** in the script. It saves the log and prints a summary.

## 3. What to send back

- The file the script printed (`test-logs/phone-test-….txt`). It contains the debug token, so don't post it publicly.
- Your notes: phone model, Nano status, the badge and time for each test, anything that looked wrong (a screenshot helps).
