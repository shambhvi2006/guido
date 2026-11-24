// Guido family dashboard. Anonymous sign-in → enter the 6-digit code from the
// phone → live cards from families/{familyId}/events (onSnapshot).
import { initializeApp } from "firebase/app";
import { initializeAppCheck, ReCaptchaV3Provider } from "firebase/app-check";
import { getAuth, signInAnonymously } from "firebase/auth";
import {
  getFirestore, doc, getDoc, setDoc, collection, query, orderBy, limit, onSnapshot, serverTimestamp, Timestamp,
} from "firebase/firestore";
import { firebaseConfig, appCheckSiteKey, appCheckDebugToken, personName } from "@firebase-config";
import { GuidoEvent, sentence, completedToday, isValidCode } from "./format";

const $ = (id: string) => document.getElementById(id)!;
const FAMILY_KEY = "guido_family_id";

function store(key: string, value?: string | null): string | null {
  try {
    if (value === undefined) return localStorage.getItem(key);
    if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, value);
  } catch { /* private mode: pairing lasts for this tab only */ }
  return value ?? null;
}

const app = initializeApp(firebaseConfig);
if (appCheckSiteKey !== "REPLACE_ME") {
  (self as unknown as { FIREBASE_APPCHECK_DEBUG_TOKEN?: string | boolean }).FIREBASE_APPCHECK_DEBUG_TOKEN = appCheckDebugToken;
  initializeAppCheck(app, { provider: new ReCaptchaV3Provider(appCheckSiteKey), isTokenAutoRefreshEnabled: true });
}
const auth = getAuth(app);
const db = getFirestore(app);

function status(text: string) { $("status").textContent = text; }

async function join(code: string, uid: string) {
  const clean = code.replace(/\s+/g, "");
  if (!isValidCode(clean)) { status("Please type the 6 numbers shown on the phone."); return; }
  status("Connecting…");
  try {
    const snap = await getDoc(doc(db, "pairCodes", clean));
    const familyId = snap.exists() ? (snap.data().familyId as string) : null;
    const expires = snap.exists() ? (snap.data().expiresAt as Timestamp).toDate() : null;
    if (!familyId || !expires || expires < new Date()) { status("That code didn't work or has expired. Make a new one on the phone."); return; }
    await setDoc(doc(db, "families", familyId, "members", uid), { role: "family", code: clean, joinedAt: serverTimestamp() });
    store(FAMILY_KEY, familyId);
    watch(familyId);
  } catch (e) {
    console.error("GUIDO_FAMILY join failed", e);
    status("Couldn't connect. Is Firestore set up? (see README)");
  }
}

function card(e: GuidoEvent): HTMLElement {
  const div = document.createElement("div");
  div.className = "card " + e.type;
  div.textContent = sentence(e, personName);
  const meta = document.createElement("small");
  meta.textContent = [e.app, e.language, e.ai === "on_device" ? "🔒 on the phone" : e.ai === "cloud" ? "☁️ cloud" : ""]
    .filter(Boolean).join(" · ");
  div.appendChild(meta);
  return div;
}

function watch(familyId: string) {
  $("pair").hidden = true;
  $("feed").hidden = false;
  status("Live — updates appear by themselves.");
  const q = query(collection(db, "families", familyId, "events"), orderBy("at", "desc"), limit(60));
  onSnapshot(q, (snap) => {
    const events: GuidoEvent[] = snap.docs.map((d) => {
      const x = d.data();
      return { type: x.type, task: x.task ?? "", app: x.app ?? "", language: x.language ?? "", ai: x.ai ?? "",
        at: x.at instanceof Timestamp ? x.at.toDate() : null };
    });
    const alerts = events.filter((e) => e.type === "stuck" || e.type === "scam_warning");
    $("alerts").replaceChildren(...alerts.slice(0, 10).map(card));
    const done = completedToday(events);
    $("done").replaceChildren(...done.map((t) => Object.assign(document.createElement("li"), { textContent: t })));
    $("done-empty").hidden = done.length > 0;
    $("all").replaceChildren(...events.map(card));
  }, (err) => {
    console.error("GUIDO_FAMILY feed error", err);
    status("Can't read the feed (" + err.code + "). If you were removed, pair again.");
  });
}

$("forget").addEventListener("click", () => { store(FAMILY_KEY, null); location.reload(); });

signInAnonymously(auth).then((cred) => {
  const uid = cred.user.uid;
  const familyId = store(FAMILY_KEY);
  if (familyId) { watch(familyId); return; }
  status("Type the code from the phone (Guido → Settings → Connect a family member).");
  $("pair-form").addEventListener("submit", (ev) => {
    ev.preventDefault();
    join(($("code") as HTMLInputElement).value, uid);
  });
}).catch((e) => {
  console.error("GUIDO_FAMILY sign-in failed", e);
  status("Sign-in failed. Turn on Anonymous sign-in in Firebase Authentication (see README).");
});
