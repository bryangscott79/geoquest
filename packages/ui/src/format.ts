export const fmtUsd = (n: number | null | undefined, opts: { compact?: boolean } = {}) =>
  n == null
    ? "—"
    : opts.compact
      ? `$${Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(n)}`
      : `$${Math.round(n).toLocaleString("en-US")}`;

export const fmtNum = (n: number | null | undefined) => (n == null ? "—" : Math.round(n).toLocaleString("en-US"));

export const fmtSqFt = (n: number | null | undefined) => (n == null ? "—" : `${Math.round(n).toLocaleString("en-US")} sq ft`);

export const fmtDate = (d: string | Date | null | undefined, opts: Intl.DateTimeFormatOptions = { month: "short", day: "numeric", year: "numeric" }) => {
  if (!d) return "—";
  const x = typeof d === "string" ? new Date(d.length === 10 ? `${d}T12:00:00Z` : d) : d;
  return x.toLocaleDateString("en-US", { ...opts, timeZone: "UTC" });
};

export const fmtRelative = (d: Date | string | null | undefined, now = new Date()) => {
  if (!d) return "—";
  const x = typeof d === "string" ? new Date(d) : d;
  const s = Math.round((now.getTime() - x.getTime()) / 1000);
  const abs = Math.abs(s);
  const r = (n: number, u: string) => (s >= 0 ? `${n}${u} ago` : `in ${n}${u}`);
  if (abs < 60) return "just now";
  if (abs < 3600) return r(Math.floor(abs / 60), "m");
  if (abs < 86400) return r(Math.floor(abs / 3600), "h");
  if (abs < 86400 * 30) return r(Math.floor(abs / 86400), "d");
  return fmtDate(x);
};

/** Business time zone for display — server and browser must agree to avoid hydration drift. */
export const APP_TZ = "America/New_York";
export const fmtDateTime = (d: Date | string | null | undefined) =>
  !d ? "—" : (typeof d === "string" ? new Date(d) : d).toLocaleString("en-US", { timeZone: APP_TZ, month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
