// Pure helpers: turn an event into one big readable sentence. Unit-tested.
export type EventType = "task_started" | "task_completed" | "stuck" | "scam_warning";
export interface GuidoEvent {
  type: EventType;
  task: string;
  app: string;
  language: string;
  ai: string;
  at: Date | null;
}

export function timeLabel(d: Date | null): string {
  if (!d) return "just now";
  let h = d.getHours();
  const m = d.getMinutes().toString().padStart(2, "0");
  const ampm = h >= 12 ? "PM" : "AM";
  h = h % 12 || 12;
  return `${h}:${m} ${ampm}`;
}

export function sentence(e: GuidoEvent, person: string): string {
  const task = e.task ? `'${e.task}'` : "a task";
  const t = timeLabel(e.at);
  switch (e.type) {
    case "stuck": return `${person} got stuck on ${task} at ${t}`;
    case "task_completed": return `${person} finished ${task} at ${t}`;
    case "task_started": return `${person} started ${task} at ${t}`;
    case "scam_warning": return `⛔ Guido warned ${person} about a possible scam at ${t}`;
  }
}

export function isToday(d: Date | null, now = new Date()): boolean {
  if (!d) return true;
  return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
}

/** Today's completed tasks, newest first, without repeats of the same task text. */
export function completedToday(events: GuidoEvent[], now = new Date()): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const e of events) {
    if (e.type !== "task_completed" || !isToday(e.at, now)) continue;
    const k = e.task.toLowerCase();
    if (!seen.has(k)) { seen.add(k); out.push(e.task); }
  }
  return out;
}

export function isValidCode(code: string): boolean {
  return /^[1-9]\d{5}$/.test(code.replace(/\s+/g, ""));
}
