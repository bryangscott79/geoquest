import type { KeywordHit, KeywordRule } from "./types";

/**
 * Deterministic keyword pass. Mirrors how the sales team works today:
 * the number (and weight) of keyword hits decides relevance.
 */

const SNIPPET_RADIUS = 90;

function escapeRegex(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Build a whole-word, case-insensitive, whitespace/hyphen-tolerant matcher. */
export function termPattern(term: string): RegExp {
  const parts = term
    .trim()
    .split(/[\s-]+/)
    .filter(Boolean)
    .map(escapeRegex);
  return new RegExp(`\\b${parts.join("[\\s-]*")}\\b`, "gi");
}

export function snippetAround(text: string, index: number, length: number): string {
  const start = Math.max(0, index - SNIPPET_RADIUS);
  const end = Math.min(text.length, index + length + SNIPPET_RADIUS);
  const raw = text.slice(start, end).replace(/\s+/g, " ").trim();
  return `${start > 0 ? "…" : ""}${raw}${end < text.length ? "…" : ""}`;
}

/**
 * Scan pages (1-indexed by array position + 1 unless `pageNumbers` given).
 * Returns at most `maxPerRulePerPage` hits per rule per page to keep noise down.
 */
export function scanPages(
  pages: string[],
  rules: KeywordRule[],
  opts: { maxPerRulePerPage?: number } = {},
): KeywordHit[] {
  const max = opts.maxPerRulePerPage ?? 3;
  const active = rules.filter((r) => r.active !== false);
  const compiled = active.map((r) => ({ rule: r, re: termPattern(r.term) }));
  const hits: KeywordHit[] = [];
  pages.forEach((text, i) => {
    if (!text) return;
    for (const { rule, re } of compiled) {
      re.lastIndex = 0;
      let m: RegExpExecArray | null;
      let n = 0;
      while ((m = re.exec(text)) && n < max) {
        hits.push({
          ruleId: rule.id,
          term: rule.term,
          kind: rule.kind,
          page: i + 1,
          snippet: snippetAround(text, m.index, m[0].length),
          weight: rule.weight,
        });
        n++;
      }
    }
  });
  return hits;
}

export interface PageDensity {
  page: number;
  score: number;
  hits: number;
}

/** Rank pages by weighted hit density (exclude terms count negative). */
export function rankPages(hits: KeywordHit[]): PageDensity[] {
  const byPage = new Map<number, PageDensity>();
  for (const h of hits) {
    const d = byPage.get(h.page) ?? { page: h.page, score: 0, hits: 0 };
    d.score += h.kind === "exclude" ? -h.weight : h.weight;
    d.hits += 1;
    byPage.set(h.page, d);
  }
  return [...byPage.values()].sort((a, b) => b.score - a.score || a.page - b.page);
}

export function topPages(hits: KeywordHit[], n = 8): number[] {
  return rankPages(hits)
    .filter((p) => p.score > 0)
    .slice(0, n)
    .map((p) => p.page);
}

/** Sum of weights across hits (exclude terms subtract). */
export function keywordDensity(hits: KeywordHit[]): number {
  return hits.reduce((acc, h) => acc + (h.kind === "exclude" ? -h.weight : h.weight), 0);
}

export const SEED_KEYWORDS: Array<Omit<KeywordRule, "id">> = [
  { term: "fabric formed concrete", kind: "product", weight: 10, category: "ours" },
  { term: "concrete mattress", kind: "product", weight: 9, category: "ours" },
  { term: "articulated concrete block", kind: "competitor", weight: 6, category: "acb" },
  { term: "ACB", kind: "competitor", weight: 5, category: "acb" },
  { term: "cable concrete", kind: "competitor", weight: 6, category: "acb" },
  { term: "riprap", kind: "competitor", weight: 4, category: "riprap" },
  { term: "rip rap", kind: "competitor", weight: 4, category: "riprap" },
  { term: "revetment", kind: "include", weight: 5, category: "application" },
  { term: "scour protection", kind: "include", weight: 6, category: "application" },
  { term: "slope protection", kind: "include", weight: 5, category: "application" },
  { term: "channel lining", kind: "include", weight: 6, category: "application" },
  { term: "erosion control", kind: "include", weight: 3, category: "application" },
  { term: "armoring", kind: "include", weight: 3, category: "application" },
  { term: "geotextile", kind: "include", weight: 2, category: "geosynthetic" },
  { term: "geosynthetic", kind: "include", weight: 2, category: "geosynthetic" },
  { term: "toe trench", kind: "include", weight: 4, category: "detail" },
  { term: "wave action", kind: "include", weight: 3, category: "application" },
  { term: "shoreline protection", kind: "include", weight: 5, category: "application" },
  { term: "bulkhead", kind: "include", weight: 2, category: "marine" },
  { term: "port", kind: "include", weight: 1, category: "marine" },
  { term: "harbor", kind: "include", weight: 2, category: "marine" },
  { term: "levee", kind: "include", weight: 3, category: "application" },
  { term: "spillway", kind: "include", weight: 4, category: "application" },
  { term: "MSE wall", kind: "include", weight: 2, category: "geosynthetic" },
  { term: "geogrid", kind: "include", weight: 2, category: "geosynthetic" },
];
