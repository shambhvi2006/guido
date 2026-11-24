// Caregiver feed from the extension. The user types the 6-digit code made by
// Guido on their phone (Settings → Connect a family member); the extension
// then joins the SAME family, so phone and computer show in one feed.
// Writes only: event type, task text (long numbers masked), site name,
// language, where the AI ran. Fails silently (console only) if Firestore or
// Anonymous Auth isn't enabled yet.
import type { FirebaseApp } from "firebase/app";
import { getAuth, signInAnonymously } from "firebase/auth";
import { addDoc, collection, doc, getDoc, getFirestore, serverTimestamp, setDoc, Timestamp } from "firebase/firestore";

export type EventType = "task_started" | "task_completed" | "stuck" | "scam_warning";
const KEY = "familyId";

/** Same masking as Android's FamilyEvents.cleanTask. */
export function cleanTask(task: string): string {
  return task.replace(/\d{4,}/g, "••••").trim().slice(0, 120);
}

export function isValidCode(code: string): boolean {
  return /^[1-9]\d{5}$/.test(code.replace(/\s+/g, ""));
}

let app: FirebaseApp | null = null;
export function setApp(a: FirebaseApp | null) { app = a; }

async function uid(): Promise<string> {
  const auth = getAuth(app!);
  return auth.currentUser?.uid ?? (await signInAnonymously(auth)).user.uid;
}

export async function linkedFamily(): Promise<string | null> {
  const v = await chrome.storage.local.get(KEY);
  return (v[KEY] as string) ?? null;
}

export async function unlink() { await chrome.storage.local.remove(KEY); }

/** Join the family whose phone made [code]. Returns an error key or null on success. */
export async function join(code: string): Promise<"codeBad" | "codeExpired" | "familyFailed" | null> {
  const clean = code.replace(/\s+/g, "");
  if (!isValidCode(clean)) return "codeBad";
  if (!app) return "familyFailed";
  try {
    const db = getFirestore(app);
    const me = await uid();
    const snap = await getDoc(doc(db, "pairCodes", clean));
    if (!snap.exists()) return "codeExpired";
    const familyId = snap.data().familyId as string;
    if ((snap.data().expiresAt as Timestamp).toDate() < new Date()) return "codeExpired";
    await setDoc(doc(db, "families", familyId, "members", me), { role: "computer", code: clean, joinedAt: serverTimestamp() });
    await chrome.storage.local.set({ [KEY]: familyId });
    return null;
  } catch (e) {
    console.warn("GUIDO_FAMILY join failed", e);
    return "familyFailed";
  }
}

export async function logEvent(type: EventType, task: string, site: string, language: string, ai: string) {
  try {
    const familyId = await linkedFamily();
    if (!familyId || !app) return;
    await uid();
    await addDoc(collection(getFirestore(app), "families", familyId, "events"), {
      type, task: cleanTask(task), app: ("Chrome · " + site).slice(0, 60), language, ai, at: serverTimestamp(),
    });
    console.info(`GUIDO_FAMILY event ${type} sent`);
  } catch (e) {
    console.warn(`GUIDO_FAMILY event ${type} not sent`, e);
  }
}
