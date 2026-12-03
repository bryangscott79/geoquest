import { daysUntil } from "./dates";
import type { SpecStatus } from "./types";

/** Qualification criteria (stored versioned in `criteria.rule`, editable in Settings). */
export interface Criteria {
  always_qualify: { spec_status_in: SpecStatus[] };
  value_engineer: { min_sq_ft: number; min_value_usd: number };
  tiers: {
    good: { min_value_usd: number };
    sweet: { min_value_usd: number; max_value_usd: number };
    mega: { min_value_usd: number };
  };
  timing: { must_be_before_bid_date: boolean; urgency_days: number[] };
  regions: string[];
  /** [A] supply-only $/sq ft used to estimate value when only sq ft is known. */
  usd_per_sq_ft: number;
}

export const DEFAULT_CRITERIA: Criteria = {
  always_qualify: { spec_status_in: ["direct_ours", "direct_competitor"] },
  value_engineer: { min_sq_ft: 20_000, min_value_usd: 20_000 },
  tiers: {
    good: { min_value_usd: 50_000 },
    sweet: { min_value_usd: 50_000, max_value_usd: 100_000 },
    mega: { min_value_usd: 250_000 },
  },
  timing: { must_be_before_bid_date: true, urgency_days: [21, 7] },
  regions: [],
  usd_per_sq_ft: 2.5,
};

export type SizeTier = "mega" | "sweet" | "good" | "small" | "unknown";

export interface OpportunityFacts {
  specStatus: SpecStatus;
  estSqFt: number | null;
  estValueUsd: number | null;
  bidDate: string | Date | null;
  state?: string | null;
  region?: string | null;
}

export interface QualifyResult {
  qualified: boolean;
  tier: SizeTier;
  urgency: "overdue" | "urgent" | "soon" | "normal" | "unknown";
  daysToBid: number | null;
  valueUsd: number | null;
  reasons: string[];
}

export function estimateValue(f: Pick<OpportunityFacts, "estSqFt" | "estValueUsd">, c: Criteria): number | null {
  if (f.estValueUsd != null) return f.estValueUsd;
  if (f.estSqFt != null) return Math.round(f.estSqFt * c.usd_per_sq_ft);
  return null;
}

export function sizeTier(valueUsd: number | null, c: Criteria): SizeTier {
  if (valueUsd == null) return "unknown";
  if (valueUsd >= c.tiers.mega.min_value_usd) return "mega";
  if (valueUsd >= c.tiers.sweet.min_value_usd && valueUsd <= c.tiers.sweet.max_value_usd) return "sweet";
  if (valueUsd >= c.tiers.good.min_value_usd) return "good";
  return "small";
}

export function urgencyFor(daysToBid: number | null, c: Criteria): QualifyResult["urgency"] {
  if (daysToBid == null) return "unknown";
  if (daysToBid < 0) return "overdue";
  const [soon = 21, urgent = 7] = c.timing.urgency_days;
  if (daysToBid <= urgent) return "urgent";
  if (daysToBid <= soon) return "soon";
  return "normal";
}

/**
 * Deterministic qualification.
 * - Direct specs (ours or a competitor's) always qualify, any size. [C]
 * - Value-engineer opportunities need ≥ min sq ft AND ≥ min value. [C]
 * - Must be found before bid day. [C]
 */
export function qualify(f: OpportunityFacts, c: Criteria = DEFAULT_CRITERIA, now = new Date()): QualifyResult {
  const reasons: string[] = [];
  const valueUsd = estimateValue(f, c);
  const tier = sizeTier(valueUsd, c);
  const daysToBid = daysUntil(f.bidDate ?? null, now);
  const urgency = urgencyFor(daysToBid, c);

  if (c.timing.must_be_before_bid_date && daysToBid != null && daysToBid < 0) {
    return { qualified: false, tier, urgency, daysToBid, valueUsd, reasons: ["Bid date has passed."] };
  }

  if (c.regions.length > 0) {
    const where = [f.region, f.state].filter(Boolean).map((s) => s!.toUpperCase());
    const inRegion = where.some((w) => c.regions.map((r) => r.toUpperCase()).includes(w));
    if (!inRegion) {
      return { qualified: false, tier, urgency, daysToBid, valueUsd, reasons: ["Outside configured regions."] };
    }
  }

  if (c.always_qualify.spec_status_in.includes(f.specStatus)) {
    reasons.push(
      f.specStatus === "direct_ours"
        ? "Our product is directly specified."
        : "A competitor product is directly specified (displacement opportunity).",
    );
    return { qualified: true, tier, urgency, daysToBid, valueUsd, reasons };
  }

  if (f.specStatus === "value_engineer") {
    const ve = c.value_engineer;
    if (f.estSqFt == null) {
      reasons.push("Value-engineer candidate, but square footage is unknown — needs review.");
      return { qualified: false, tier, urgency, daysToBid, valueUsd, reasons };
    }
    if (f.estSqFt < ve.min_sq_ft) {
      reasons.push(`Value-engineer under ${ve.min_sq_ft.toLocaleString("en-US")} sq ft is filtered out.`);
      return { qualified: false, tier, urgency, daysToBid, valueUsd, reasons };
    }
    if (valueUsd != null && valueUsd < ve.min_value_usd) {
      reasons.push(`Estimated value under $${ve.min_value_usd.toLocaleString("en-US")}.`);
      return { qualified: false, tier, urgency, daysToBid, valueUsd, reasons };
    }
    reasons.push(`Value-engineer opportunity ≥ ${ve.min_sq_ft.toLocaleString("en-US")} sq ft.`);
    return { qualified: true, tier, urgency, daysToBid, valueUsd, reasons };
  }

  reasons.push("Spec status unknown — needs review.");
  return { qualified: false, tier, urgency, daysToBid, valueUsd, reasons };
}
