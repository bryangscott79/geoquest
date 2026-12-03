/**
 * Dedupe key = normalized name + city/state + bid date. Fuzzy matching (pg_trgm)
 * happens in the DB; `similarity` here mirrors trigram similarity for tests and
 * in-memory candidates.
 */

const STOP = new Set(["the", "of", "and", "project", "phase", "improvements", "improvement", "for", "a", "an", "at", "to"]);

export function normalizeName(name: string): string {
  return name
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w && !STOP.has(w))
    .join(" ")
    .trim();
}

export function dedupeKey(p: { name: string; city?: string | null; state?: string | null; bidDate?: string | Date | null }): string {
  const bid = p.bidDate ? (typeof p.bidDate === "string" ? p.bidDate.slice(0, 10) : p.bidDate.toISOString().slice(0, 10)) : "nobid";
  const loc = [p.city, p.state].filter(Boolean).join(" ").toLowerCase().replace(/[^a-z0-9]/g, "");
  return `${normalizeName(p.name).replace(/\s/g, "-")}|${loc || "noloc"}|${bid}`;
}

function trigrams(s: string): Set<string> {
  const out = new Set<string>();
  for (const word of normalizeName(s).split(" ")) {
    const padded = `  ${word} `;
    for (let i = 0; i < padded.length - 2; i++) out.add(padded.slice(i, i + 3));
  }
  return out;
}

/** Jaccard similarity over trigrams (same definition pg_trgm uses). */
export function similarity(a: string, b: string): number {
  const A = trigrams(a);
  const B = trigrams(b);
  if (A.size === 0 && B.size === 0) return 1;
  let inter = 0;
  for (const t of A) if (B.has(t)) inter++;
  return inter / (A.size + B.size - inter);
}

export const DUPLICATE_THRESHOLD = 0.55;

export interface DedupeCandidate {
  id: string;
  name: string;
  city?: string | null;
  state?: string | null;
  bidDate?: string | Date | null;
  dedupeKey?: string | null;
}

/** Return the best existing match for an incoming project, or null. */
export function findDuplicate<T extends DedupeCandidate>(incoming: DedupeCandidate, existing: T[]): T | null {
  const key = dedupeKey(incoming);
  const exact = existing.find((e) => (e.dedupeKey ?? dedupeKey(e)) === key);
  if (exact) return exact;
  let best: { e: T; s: number } | null = null;
  for (const e of existing) {
    const sameState = !incoming.state || !e.state || incoming.state.toLowerCase() === e.state.toLowerCase();
    if (!sameState) continue;
    const s = similarity(incoming.name, e.name);
    if (s >= DUPLICATE_THRESHOLD && (!best || s > best.s)) best = { e, s };
  }
  return best?.e ?? null;
}
