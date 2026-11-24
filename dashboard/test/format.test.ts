import { test } from "node:test";
import assert from "node:assert/strict";
import { sentence, timeLabel, completedToday, isValidCode, GuidoEvent } from "../src/format";

const at = new Date(2026, 10, 24, 16, 12);
const ev = (type: GuidoEvent["type"], task: string, d: Date | null = at): GuidoEvent =>
  ({ type, task, app: "WhatsApp", language: "hi-IN", ai: "on_device", at: d });

test("stuck sentence", () => {
  assert.equal(sentence(ev("stuck", "send photo on WhatsApp"), "Mom"), "Mom got stuck on 'send photo on WhatsApp' at 4:12 PM");
});
test("time labels", () => {
  assert.equal(timeLabel(new Date(2026, 0, 1, 0, 5)), "12:05 AM");
  assert.equal(timeLabel(null), "just now");
});
test("completed today dedupes and skips other days", () => {
  const now = new Date(2026, 10, 24, 20, 0);
  const list = completedToday([ev("task_completed", "Call Raj"), ev("task_completed", "call raj"),
    ev("task_started", "x"), ev("task_completed", "old", new Date(2026, 10, 20))], now);
  assert.deepEqual(list, ["Call Raj"]);
});
test("pair code validation", () => {
  assert.ok(isValidCode("482 913"));
  assert.ok(!isValidCode("012345"));
  assert.ok(!isValidCode("12345"));
});
