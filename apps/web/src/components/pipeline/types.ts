import type { SpecStatus, Stage } from "@gw/core";
export interface PipelineItem {
  id: string; number: string; name: string; city: string | null; state: string | null; stage: Stage; score: number | null;
  specStatus: SpecStatus; estValueUsd: number | null; sqFt: number | null; bidDate: string | null; owner: string | null; ownerId: string | null;
  urgency: string | null; tier: string | null; productTypes: string[]; source: string; updatedAt: string; stageEnteredAt: string;
}
