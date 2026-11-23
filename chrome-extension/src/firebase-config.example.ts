// Copy this file to src/firebase-config.ts (git-ignored) and fill in your
// Firebase web app config from the Firebase console (Project settings → Your apps).
// The build uses firebase-config.ts if it exists, otherwise this placeholder.
export const firebaseConfig = {
  apiKey: "REPLACE_ME",
  authDomain: "REPLACE_ME.firebaseapp.com",
  projectId: "REPLACE_ME",
  storageBucket: "REPLACE_ME.appspot.com",
  messagingSenderId: "REPLACE_ME",
  appId: "REPLACE_ME",
};

// App Check: a reCAPTCHA v3 site key (required by the SDK even in debug mode)
// and, optionally, a fixed debug token you registered in the console.
// Leave appCheckDebugToken = true to have the SDK generate one and print it
// to the side panel's DevTools console.
export const appCheckSiteKey = "REPLACE_ME";
export const appCheckDebugToken: string | boolean = true;

// Cloud model used when on-device Gemini Nano isn't available.
export const cloudModel = "gemini-3.5-flash-lite";
