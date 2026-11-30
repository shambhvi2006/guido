// FAKE config for the e2e test only (all Firebase/Gemini traffic is intercepted).
export const firebaseConfig = {
  apiKey: "fake-e2e-key",
  authDomain: "guido-e2e.firebaseapp.com",
  projectId: "guido-e2e",
  storageBucket: "guido-e2e.appspot.com",
  messagingSenderId: "000000000000",
  appId: "1:000000000000:web:e2e",
};
export const appCheckSiteKey = "REPLACE_ME";
export const appCheckDebugToken: string | boolean = "e2e-debug-token";
export const cloudModel = "gemini-3.5-flash-lite";
