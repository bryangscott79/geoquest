import { STAGE_GROUP, STAGE_LABEL, SPEC_STATUS_LABEL, type Stage, type StageGroup, type SpecStatus } from "@gw/core";

/** Single source for stage & status → color + icon. Never rely on color alone: every chip gets text + icon. */

export const GROUP_CLASS: Record<StageGroup, string> = {
  chasing: "bg-chasing text-chasing-fg",
  quoting: "bg-quoting text-quoting-fg",
  delivery: "bg-delivery text-delivery-fg",
  done: "bg-done text-done-fg",
  negative: "bg-negative text-negative-fg",
};

export const GROUP_LABEL: Record<StageGroup, string> = {
  chasing: "Chasing",
  quoting: "Quoting",
  delivery: "Won / delivery",
  done: "Done",
  negative: "Closed out",
};

/** lucide icon names per group (resolved in components). */
export const GROUP_ICON: Record<StageGroup, "radar" | "file-text" | "truck" | "check-check" | "circle-slash"> = {
  chasing: "radar",
  quoting: "file-text",
  delivery: "truck",
  done: "check-check",
  negative: "circle-slash",
};

export function stageClass(stage: Stage) {
  return GROUP_CLASS[STAGE_GROUP[stage]];
}

export const SPEC_CLASS: Record<SpecStatus, string> = {
  direct_ours: "bg-delivery text-delivery-fg",
  direct_competitor: "bg-quoting text-quoting-fg",
  value_engineer: "bg-info text-info-fg",
  unknown: "bg-done text-done-fg",
};

export const SPEC_ICON: Record<SpecStatus, "badge-check" | "swords" | "scale" | "circle-help"> = {
  direct_ours: "badge-check",
  direct_competitor: "swords",
  value_engineer: "scale",
  unknown: "circle-help",
};

export { STAGE_LABEL, SPEC_STATUS_LABEL, STAGE_GROUP };
