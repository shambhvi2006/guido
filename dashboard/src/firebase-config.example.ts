// Copy to src/firebase-config.ts (git-ignored) and fill in the "Guido" web app
// config from Firebase console → Project settings → Your apps.
export const firebaseConfig = {
  apiKey: "REPLACE_ME",
  authDomain: "REPLACE_ME.firebaseapp.com",
  projectId: "REPLACE_ME",
  storageBucket: "REPLACE_ME.appspot.com",
  messagingSenderId: "REPLACE_ME",
  appId: "REPLACE_ME",
};
// App Check (only needed if you turn on enforcement for Firestore).
// Leave the site key as REPLACE_ME to skip App Check on the dashboard.
export const appCheckSiteKey = "REPLACE_ME";
export const appCheckDebugToken: string | boolean = true;
// What the dashboard calls the person using the phone.
export const personName = "Mom";
