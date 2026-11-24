# Guido Family dashboard

A small web page for a family member: live cards when the Guido user gets stuck, finishes a task, or is warned about a scam. It shows only the event type, the task text the user asked for (long numbers masked), the app name, the language and whether the AI ran on the phone or in the cloud. It never shows screenshots or screen text.

```bash
cd dashboard && npm install && npm run build && npm test
npm run serve        # http://localhost:5173
```

Config: copy `src/firebase-config.example.ts` to `src/firebase-config.ts` (git-ignored) and fill in the web app config.

See the root `README.md` → "Caregiver dashboard setup" for the console steps (enable Firestore, Anonymous Auth, deploy rules).
