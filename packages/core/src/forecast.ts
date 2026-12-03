import { monthKey } from "./dates";
import { DEFAULT_STAGE_PROBABILITY, type Stage } from "./stages";
import type { ProductType } from "./types";

export interface ForecastProject {
  id: string;
  stage: Stage;
  valueUsd: number | null;
  sqFt: number | null;
  productType: ProductType | null;
  /** Expected close / ship month anchor: bid date, quote date or PO date. */
  expectedDate: string | Date | null;
}

export interface ForecastCell {
  month: string;
  productType: ProductType | "unspecified";
  weightedUsd: number;
  pipelineUsd: number;
  weightedSqFt: number;
  count: number;
}

export function weightedForecast(
  projects: ForecastProject[],
  probabilities: Partial<Record<Stage, number>> = {},
): ForecastCell[] {
  const prob = { ...DEFAULT_STAGE_PROBABILITY, ...probabilities };
  const map = new Map<string, ForecastCell>();
  for (const p of projects) {
    if (!p.expectedDate || p.valueUsd == null) continue;
    const w = prob[p.stage] ?? 0;
    if (w <= 0) continue;
    const month = monthKey(p.expectedDate);
    const pt = p.productType ?? "unspecified";
    const k = `${month}|${pt}`;
    const cell = map.get(k) ?? { month, productType: pt, weightedUsd: 0, pipelineUsd: 0, weightedSqFt: 0, count: 0 };
    cell.weightedUsd += p.valueUsd * w;
    cell.pipelineUsd += p.valueUsd;
    cell.weightedSqFt += (p.sqFt ?? 0) * w;
    cell.count += 1;
    map.set(k, cell);
  }
  return [...map.values()].sort((a, b) => a.month.localeCompare(b.month) || a.productType.localeCompare(b.productType));
}

export function totalsByMonth(cells: ForecastCell[]): Array<{ month: string; weightedUsd: number; pipelineUsd: number }> {
  const m = new Map<string, { month: string; weightedUsd: number; pipelineUsd: number }>();
  for (const c of cells) {
    const t = m.get(c.month) ?? { month: c.month, weightedUsd: 0, pipelineUsd: 0 };
    t.weightedUsd += c.weightedUsd;
    t.pipelineUsd += c.pipelineUsd;
    m.set(c.month, t);
  }
  return [...m.values()].sort((a, b) => a.month.localeCompare(b.month));
}
