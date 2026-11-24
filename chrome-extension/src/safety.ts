// "Is this page safe?" — pure logic, unit-tested. Same rules as Android
// (shared/scam-rules.json) plus website-only red flags.
import rulesJson from "../../shared/scam-rules.json";
import type { Lang } from "./prompts";
import { languageName } from "./prompts";

export type Risk = "safe" | "careful" | "danger";
export interface Verdict { risk: Risk; reason: string; todo: string }
export interface LocalHit { level: "danger" | "careful"; phrase: string; why: "rules" | "brand" | "card" | "otp-domain"; detail?: string }

interface RuleGroup { risky: string[]; pressure: string[]; alwaysRed: string[]; negations: string[] }
const RULES = rulesJson as unknown as { latin: RuleGroup; indic: RuleGroup };

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const word = (phrase: string) =>
  new RegExp("(?<![\\p{L}\\p{N}])" + phrase.split(" ").map(esc).join("\\s+") + "(?![\\p{L}\\p{N}])", "iu");
const L = {
  risky: RULES.latin.risky.map((p) => [p, word(p)] as const),
  pressure: RULES.latin.pressure.map((p) => [p, word(p)] as const),
  alwaysRed: RULES.latin.alwaysRed.map((p) => [p, word(p)] as const),
  negations: RULES.latin.negations.map((p) => new RegExp(word(p).source, "giu")),
};

/** Same algorithm as Android's ScamShield.localCheck. */
export function textCheck(text: string): LocalHit | null {
  if (!text.trim()) return null;
  const red = L.alwaysRed.find(([, r]) => r.test(text))?.[0] ?? RULES.indic.alwaysRed.find((p) => text.includes(p));
  if (red) return { level: "danger", phrase: red, why: "rules" };
  const risky = L.risky.find(([, r]) => r.test(text))?.[0] ?? RULES.indic.risky.find((p) => text.includes(p));
  if (!risky) return null;
  let un = text;
  for (const n of L.negations) un = un.replace(n, " ");
  for (const n of RULES.indic.negations) un = un.split(n).join(" ");
  const pressure = L.pressure.find(([, r]) => r.test(un))?.[0] ?? RULES.indic.pressure.find((p) => un.includes(p));
  return pressure ? { level: "danger", phrase: risky, why: "rules", detail: pressure } : { level: "careful", phrase: risky, why: "rules" };
}

/** Brands people get phished with, and the domains that really belong to them. */
export const BRANDS: { name: string; match: RegExp; domains: string[]; bank: boolean }[] = [
  { name: "SBI", match: /\b(SBI|State Bank of India)\b/, domains: ["sbi.co.in", "onlinesbi.sbi", "sbi.bank.in", "sbi"], bank: true },
  { name: "HDFC Bank", match: /\bHDFC\b/, domains: ["hdfcbank.com", "hdfc.bank.in", "hdfc.com"], bank: true },
  { name: "ICICI Bank", match: /\bICICI\b/, domains: ["icicibank.com", "icici.bank.in"], bank: true },
  { name: "Axis Bank", match: /\bAxis Bank\b/, domains: ["axisbank.com", "axis.bank.in"], bank: true },
  { name: "Punjab National Bank", match: /\b(PNB|Punjab National Bank)\b/, domains: ["pnbindia.in", "pnb.bank.in", "netpnb.com"], bank: true },
  { name: "Bank of Baroda", match: /\bBank of Baroda\b/, domains: ["bankofbaroda.in", "bankofbaroda.bank.in"], bank: true },
  { name: "Kotak", match: /\bKotak\b/, domains: ["kotak.com", "kotak.bank.in"], bank: true },
  { name: "Paytm", match: /\bPaytm\b/, domains: ["paytm.com"], bank: false },
  { name: "PhonePe", match: /\bPhonePe\b/, domains: ["phonepe.com"], bank: false },
  { name: "Aadhaar / UIDAI", match: /\b(UIDAI|Aadhaar)\b/, domains: ["uidai.gov.in", "gov.in"], bank: false },
  { name: "Income Tax", match: /\bIncome Tax\b/i, domains: ["incometax.gov.in", "gov.in"], bank: false },
  { name: "IRCTC", match: /\bIRCTC\b/, domains: ["irctc.co.in"], bank: false },
  { name: "Amazon", match: /\bAmazon\b/, domains: ["amazon.in", "amazon.com"], bank: false },
  { name: "Flipkart", match: /\bFlipkart\b/, domains: ["flipkart.com"], bank: false },
];

/** True if [host] is [domain] or a subdomain of it. */
export function hostIs(host: string, domain: string): boolean {
  const h = host.toLowerCase().replace(/^www\./, "");
  return h === domain || h.endsWith("." + domain);
}

export interface PageFacts { url: string; title: string; text: string; fieldLabels: string[] }

/**
 * Website red flags. A brand counts as "named on the page" if it's in the
 * title, or in the text of a page that has a form (news articles that merely
 * mention SBI don't count).
 */
export function webCheck(p: PageFacts): LocalHit | null {
  let host = "";
  try { host = new URL(p.url).hostname; } catch { return null; }
  const fields = p.fieldLabels.join(" | ");
  const hasForm = p.fieldLabels.length > 0;

  for (const b of BRANDS) {
    const named = b.match.test(p.title) || (hasForm && b.match.test(p.text));
    if (named && !b.domains.some((d) => hostIs(host, d))) {
      return { level: "danger", phrase: b.name, why: "brand", detail: host };
    }
  }
  const asksCard = /card\s*number|\b(debit|credit)\s*card\b/i.test(fields);
  const asksCvv = /\bcvv\b|\bcvc\b|security code/i.test(fields);
  if (asksCard && asksCvv && !BRANDS.some((b) => b.domains.some((d) => hostIs(host, d)))) {
    // Card number + CVV on a site we don't recognise = red (the spec's rule).
    // Big known shops/banks are allowed; small genuine shops will also show red.
    return { level: "danger", phrase: "card number + CVV", why: "card", detail: host };
  }
  if (/\botp\b|one[\s-]time password/i.test(fields)) {
    const bankHost = BRANDS.some((b) => b.bank && b.domains.some((d) => hostIs(host, d)));
    const knownHost = BRANDS.some((b) => b.domains.some((d) => hostIs(host, d)));
    if (!bankHost && !knownHost) return { level: "danger", phrase: "OTP", why: "otp-domain", detail: host };
  }
  return null;
}

export function safetyPrompt(p: PageFacts, lang: Lang): string {
  return `You protect an elderly person in India from online scams. Decide if this web page is safe.
Red flags: asks for OTP, UPI PIN, CVV, card number, Aadhaar or PAN; "KYC update"; "your account will be blocked"; lottery or prize; urgent deadlines; a bank or company name that doesn't match the website address; asks to install AnyDesk or TeamViewer.
Website address: ${p.url}
Page title: ${p.title}
Form fields on the page: ${p.fieldLabels.join(" | ") || "none"}
Visible page text:
"""
${p.text.slice(0, 4000)}
"""
Write "reason" and "do" as one short sentence each in simple ${languageName(lang)}.
Answer ONLY with JSON, no other text:
{"risk":"safe|careful|danger","reason":"<one sentence>","do":"<one sentence: what to do>"}`;
}

export function parseVerdict(text: string): Verdict | null {
  const s = text.indexOf("{"), e = text.lastIndexOf("}");
  if (s < 0 || e <= s) return null;
  try {
    const o = JSON.parse(text.slice(s, e + 1));
    const risk = String(o.risk ?? "").trim().toLowerCase();
    if (risk !== "safe" && risk !== "careful" && risk !== "danger") return null;
    const reason = String(o.reason ?? "").trim();
    return reason ? { risk, reason, todo: String(o.do ?? "").trim() } : null;
  } catch { return null; }
}
