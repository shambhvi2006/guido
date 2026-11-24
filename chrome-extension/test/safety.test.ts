import { test } from "node:test";
import assert from "node:assert/strict";
import { textCheck, webCheck, parseVerdict, hostIs } from "../src/safety";
import { formPrompt, parseFormExplain, pickKey } from "../src/prompts";
import { cleanTask, isValidCode } from "../src/family";

test("bank OTP SMS is careful, KYC scam is danger (same rules as Android)", () => {
  assert.equal(textCheck("Your OTP is 123456. Do not share it with anyone.")?.level, "careful");
  assert.equal(textCheck("Your KYC expired, share OTP to avoid block")?.level, "danger");
  assert.equal(textCheck("आपका केवाईसी समाप्त हो गया है, तुरंत ओटीपी बताएं")?.level, "danger");
  assert.equal(textCheck("ਤੁਹਾਡਾ ਓਟੀਪੀ 482913 ਹੈ। ਇਸ ਨੂੰ ਕਿਸੇ ਨਾਲ ਸਾਂਝਾ ਨਾ ਕਰੋ।")?.level, "careful");
  assert.equal(textCheck("Company news and Japan cards"), null);
});

const page = (url: string, title: string, text = "", fieldLabels: string[] = []) => ({ url, title, text, fieldLabels });

test("brand named on a different domain is danger", () => {
  assert.equal(webCheck(page("https://sbi-kyc-update.xyz/login", "SBI KYC Update"))?.why, "brand");
  assert.equal(webCheck(page("https://secure.example.top/", "Login", "State Bank of India net banking", ["Username"]))?.why, "brand");
});

test("the real brand domain passes; a news article mentioning SBI passes", () => {
  assert.equal(webCheck(page("https://retail.onlinesbi.sbi/retail/login.htm", "State Bank of India", "", ["Username"])), null);
  assert.equal(webCheck(page("https://news.example.com/a", "Markets today", "SBI shares rose 2% today")), null);
});

test("card number + CVV on an unknown site is danger, on a known shop it's fine", () => {
  assert.equal(webCheck(page("https://cheap-deals.top/pay", "Checkout", "", ["Card number", "CVV", "Name"]))?.why, "card");
  assert.equal(webCheck(page("https://www.amazon.in/checkout", "Checkout", "", ["Card number", "CVV"])), null);
});

test("OTP on a non-bank domain is danger", () => {
  assert.equal(webCheck(page("https://free-gift.example.org", "Claim", "", ["Enter OTP"]))?.why, "otp-domain");
  assert.equal(webCheck(page("https://netbanking.hdfcbank.com/x", "NetBanking", "", ["Enter OTP"])), null);
});

test("hostIs matches subdomains only", () => {
  assert.ok(hostIs("www.sbi.co.in", "sbi.co.in"));
  assert.ok(!hostIs("sbi.co.in.evil.com", "sbi.co.in"));
});

test("parseVerdict", () => {
  assert.equal(parseVerdict('```json\n{"risk":"Danger","reason":"Fake site.","do":"Close it."}\n```')?.risk, "danger");
  assert.equal(parseVerdict('{"risk":"maybe","reason":"x"}'), null);
});

test("form prompt + parse; values never in the prompt", () => {
  const p = formPrompt([{ n: 1, label: "Mobile number", placeholder: "10 digits", type: "tel" }], "Sign up", "hi-IN");
  assert.match(p, /Mobile number/);
  assert.match(p, /Hindi/);
  assert.deepEqual(parseFormExplain('{"fields":[{"n":1,"explain":"Your phone number."},{"n":9,"explain":"x"}]}', 1), [{ n: 1, explain: "Your phone number." }]);
  assert.deepEqual(parseFormExplain("nope", 1), []);
});

test("pick memory key is per site + step", () => {
  assert.equal(pickKey("https://www.irctc.co.in/a", "Click  Book Now"), "irctc.co.in|click book now");
});

test("family helpers", () => {
  assert.equal(cleanTask("tell OTP 482913"), "tell OTP ••••");
  assert.ok(isValidCode("482 913"));
  assert.ok(!isValidCode("012345"));
});
