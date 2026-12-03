export const DAY_MS = 86_400_000;

export function addDays(d: Date, days: number): Date {
  return new Date(d.getTime() + days * DAY_MS);
}

/** Whole days from `now` until `target` (negative if past). Date-only semantics (UTC). */
export function daysUntil(target: Date | string | null | undefined, now: Date): number | null {
  if (!target) return null;
  const t = typeof target === "string" ? new Date(`${target.slice(0, 10)}T00:00:00Z`) : target;
  const a = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const b = Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate());
  return Math.round((b - a) / DAY_MS);
}

export function daysSince(from: Date | string | null | undefined, now: Date): number | null {
  const d = daysUntil(from, now);
  return d === null ? null : -d;
}

export function monthKey(d: Date | string): string {
  const x = typeof d === "string" ? new Date(d) : d;
  return `${x.getUTCFullYear()}-${String(x.getUTCMonth() + 1).padStart(2, "0")}`;
}
