import { z } from "zod";
import { APPLICATIONS, PRODUCT_TYPES, SPEC_STATUSES, type PlanExtraction } from "@gw/core";

export const PROMPT_VERSIONS = {
  extract: "extract-plan@2026-12-03.1",
  draftFollowup: "draft-followup@2026-12-03.1",
  draftNudge: "draft-nudge@2026-12-03.1",
} as const;

/** Zod schema for the plan extraction (mirrors the spec in docs/architecture.md §7.1). */
export const PlanExtractionSchema = z.object({
  product_types: z.array(z.enum(PRODUCT_TYPES)),
  spec_status: z.enum(SPEC_STATUSES),
  est_sq_ft: z.number().nullable(),
  sq_ft_basis: z.string(),
  applications: z.array(z.enum(APPLICATIONS)),
  engineer_of_record: z.object({ firm: z.string(), name: z.string(), email: z.string(), phone: z.string() }),
  bid_date: z.string().nullable(),
  evidence: z.array(z.object({ page: z.number().int(), quote: z.string() })),
  confidence: z.number(),
});

export const DraftSchema = z.object({ subject: z.string(), body: z.string() });
export type Draft = z.infer<typeof DraftSchema>;

export interface LlmMeta {
  model: string;
  promptVersion: string;
  mode: "live" | "mock" | "off";
  inputChars: number;
  inputTokens?: number;
  outputTokens?: number;
  stopReason?: string | null;
}

export interface ExtractInput {
  projectName: string;
  pages: Array<{ page: number; text: string }>;
}

export type DraftKind = "quote_followup" | "internal_nudge" | "pre_bid";

export interface DraftInput {
  kind: DraftKind;
  repName: string;
  repTitle?: string | null;
  recipientName?: string | null;
  recipientOrg?: string | null;
  projectName: string;
  location?: string | null;
  quoteNumber?: string | null;
  amountUsd?: number | null;
  ageDays?: number | null;
  touch?: number | null;
  productType?: string | null;
  summary: string;
  /** "Regenerate" variety — changes the angle of the draft. */
  variant?: number;
}

export interface LLMProvider {
  readonly mode: "live" | "mock" | "off";
  extractPlan(input: ExtractInput): Promise<{ output: PlanExtraction; meta: LlmMeta }>;
  draft(input: DraftInput): Promise<{ output: Draft; meta: LlmMeta }>;
}

export class LlmRefusalError extends Error {
  constructor(public category: string | null) {
    super(`Model declined the request${category ? ` (${category})` : ""}`);
  }
}
