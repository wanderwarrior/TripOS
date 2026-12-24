// Snoozing a follow-up moves it one day on from when it's due, or from now
// if it's already overdue: a task due on Friday never jumps back to tomorrow.

const DAY_MS = 24 * 60 * 60 * 1000;

export function snoozedDue(dueAt: Date | string, now: Date = new Date()): Date {
  const due = new Date(dueAt);
  const base = Number.isNaN(due.getTime()) ? now.getTime() : Math.max(due.getTime(), now.getTime());
  return new Date(base + DAY_MS);
}
