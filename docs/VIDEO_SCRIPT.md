# Guido — 3-minute demo video script

Total 3:00. 📱 = needs a real phone screen recording (`adb shell screenrecord` or the phone's recorder). 💻 = screen recording on the Mac. 🎙️ = voice-over. Turn on captions for every Hindi line (Guido's Sound-off captions work well on screen too).

| Time | Section | Shot | Voice-over / on screen |
|---|---|---|---|
| 0:00–0:20 | **Problem** | Stills or B-roll: an older person holding a phone; a child taking the phone from them; a scam SMS ("Your KYC expired, share OTP…"). Title card "Guido". | 🎙️ "My grandmother has a smartphone, but every new thing means waiting for someone to do it for her. And she's exactly who scammers target. Guido is a patient helper that shows her where to tap, in her language, and never does it for her." |
| 0:20–1:20 | **Android demo in Hindi** | 📱 Home screen in Hindi → type "व्हाट्सऐप पर बेटे को फ़ोटो भेजो" → **🤝 मेरे फ़ोन में मदद करो**. Help panel: "सोच रहा हूँ…", then the **🔒 On your phone** badge. Red dot on WhatsApp → chat → 📎 → Gallery → Send, with Hindi speech or captions. Show "Which one?" numbered circles once if it happens. Show the 🔁 button. | 🎙️ "She types or says what she wants in Hindi. Guido plans the steps with Gemini Nano, right on the phone — see the lock badge — and puts a red dot on each tap. If two buttons look alike, it numbers them and asks. It remembers her choices, and after a few runs it says less and lets her try first." Lower third: "Firebase AI Logic · hybrid inference · on-device first". |
| 1:20–1:45 | **Is this safe?** | 📱 Open a scam SMS ("Your SBI account will be blocked, share OTP") → Guido's round button → 🛡️ → **red card**, spoken. Then a real bank OTP SMS → **amber card**. | 🎙️ "One tap checks any message. The red flags are checked offline first, in three languages; the AI explains the rest. A real bank OTP gets a gentle warning; a scam gets a clear stop." |
| 1:45–2:05 | **Read this to me** | 📱 Home → 📄 → camera on an electricity bill → answer in big text + speech + badge → 🔁. | 🎙️ "Bills, letters, medicine boxes: Guido reads them, picks out the amount and the due date, and says what to do. The photo is never saved." |
| 2:05–2:35 | **Chrome extension: form helper** | 💻 Chrome on a sign-up form (e.g. a railway or government form) → Guido side panel in Hindi → 📝 **Explain this form** → numbered list → click an item → red dot on that field. Then 🛡️ on a fake "SBI KYC" page → red: "this page says SBI, but the website is …". | 🎙️ "On the computer, the same Guido explains forms field by field, and spots fake websites that pretend to be a bank. Passwords and anything she types never leave the page." |
| 2:35–2:50 | **Caregiver dashboard** | 💻 Dashboard on a laptop or phone browser: live card "Mom got stuck on 'send photo on WhatsApp' at 4:12 PM", a red scam-warning card, "Done today". | 🎙️ "Her family can connect with a 6-digit code. They see tasks and warnings in real time — never her screen or messages." |
| 2:50–3:00 | **How hybrid works + privacy** | Simple diagram: phone/Chrome (Gemini Nano 🔒) → Firebase AI Logic → cloud fallback (☁️); App Check shield; "stays off in payment apps". End card: Guido logo + Hindi tagline + GitHub link. | 🎙️ "On-device first, cloud only as backup, App Check on every call, and Guido stays off inside payment apps. Guido: help that teaches, in your language." |

## Shots that need a real phone (📱)

- Android in Hindi with the 🔒 badge. This only shows on a phone that supports Gemini Nano; otherwise you'll see ☁️, so say "on-device when the phone supports it".
- Is this safe? on two SMS (send them to yourself first).
- Read this to me on a printed bill.

## Tips

- Record each phone segment separately with `adb shell screenrecord /sdcard/guido-1.mp4`, then `adb pull` it.
- Turn Developer options → "Show taps" on so viewers see where you tap.
- If speaking isn't possible while recording, turn Guido's Sound off and use the captions; add the voice-over afterwards.
- Keep the Diagnostics screen open in one clip to prove the on-device status, if Nano is AVAILABLE.
