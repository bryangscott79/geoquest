import { DEFAULT_CRITERIA, estimateValue, sizeTier, type Criteria, type OpportunityFacts } from "./rules";
import { daysUntil } from "./dates";
import type { KeywordHit, ProductType } from "./types";
import { keywordDensity } from "./keywords";

/**
 * Score 0–100 = spec status + keyword density + size tier + bid-date runway
 * + competitor-displacement bonus. Every factor is stored so the score is never a black box.
 */

export interface ScoreFactor {
  key: "spec" | "keywords" | "size" | "runway" | "displacement";
  label: string;
  points: number;
  max: number;
  detail: string;
}

export interface ScoreResult {
  score: number;
  factors: ScoreFactor[];
}

export const SCORE_WEIGHTS = { spec: 35, keywords: 20, size: 20, runway: 15, displacement: 10 } as const;

export interface ScoreInput extends OpportunityFacts {
  hits: KeywordHit[];
  productTypes: ProductType[];
}

function clamp(n: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, n));
}

export function score(input: ScoreInput, c: Criteria = DEFAULT_CRITERIA, now = new Date()): ScoreResult {
  const factors: ScoreFactor[] = [];

  // 1. Spec status
  const specPts: Record<string, number> = {
    direct_ours: SCORE_WEIGHTS.spec,
    direct_competitor: 28,
    value_engineer: 16,
    unknown: 4,
  };
  factors.push({
    key: "spec",
    label: "Spec status",
    points: specPts[input.specStatus] ?? 0,
    max: SCORE_WEIGHTS.spec,
    detail: input.specStatus.replace(/_/g, " "),
  });

  // 2. Keyword density (log-scaled so a 400-page set doesn't saturate instantly)
  const density = Math.max(0, keywordDensity(input.hits));
  const kwPts = Math.round(clamp((Math.log10(1 + density) / Math.log10(1 + 120)) * SCORE_WEIGHTS.keywords, 0, SCORE_WEIGHTS.keywords));
  const distinctTerms = new Set(input.hits.map((h) => h.term.toLowerCase())).size;
  factors.push({
    key: "keywords",
    label: "Keyword density",
    points: kwPts,
    max: SCORE_WEIGHTS.keywords,
    detail: `${input.hits.length} hits, ${distinctTerms} distinct terms, weight ${density}`,
  });

  // 3. Size tier
  const value = estimateValue(input, c);
  const tier = sizeTier(value, c);
  const tierPts: Record<string, number> = { mega: 20, sweet: 17, good: 14, small: 5, unknown: 6 };
  factors.push({
    key: "size",
    label: "Size tier",
    points: tierPts[tier] ?? 0,
    max: SCORE_WEIGHTS.size,
    detail: value != null ? `${tier} · ~$${Math.round(value).toLocaleString("en-US")}` : "value unknown",
  });

  // 4. Bid-date runway — more runway = more time to get specified/quote.
  const d = daysUntil(input.bidDate ?? null, now);
  let runway = 0;
  let runwayDetail = "no bid date";
  if (d != null) {
    if (d < 0) {
      runway = 0;
      runwayDetail = `bid passed ${-d}d ago`;
    } else if (d <= 7) {
      runway = 5;
      runwayDetail = `${d}d to bid — urgent`;
    } else if (d <= 21) {
      runway = 10;
      runwayDetail = `${d}d to bid`;
    } else {
      runway = 15;
      runwayDetail = `${d}d to bid — good runway`;
    }
  } else runway = 6;
  factors.push({ key: "runway", label: "Bid-date runway", points: runway, max: SCORE_WEIGHTS.runway, detail: runwayDetail });

  // 5. Competitor displacement — ACB/riprap specified where fabric-formed concrete fits.
  const competitorSpecified =
    input.specStatus === "direct_competitor" ||
    input.productTypes.some((p) => p === "acb" || p === "riprap") ||
    input.hits.some((h) => h.kind === "competitor");
  const displacement = competitorSpecified ? SCORE_WEIGHTS.displacement : 0;
  factors.push({
    key: "displacement",
    label: "Competitor displacement",
    points: displacement,
    max: SCORE_WEIGHTS.displacement,
    detail: competitorSpecified ? "ACB / riprap specified" : "none detected",
  });

  const total = clamp(Math.round(factors.reduce((a, f) => a + f.points, 0)), 0, 100);
  return { score: total, factors };
}
