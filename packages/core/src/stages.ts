/**
 * Lifecycle state machine — "work we're chasing → work we have → follow it through".
 * Pure and deterministic. The UI, worker and API all go through `canTransition`.
 */

export const STAGES = [
  "DISCOVERED",
  "QUALIFIED",
  "PURSUING",
  "TAKEOFF_REQUESTED",
  "QUOTED",
  "FOLLOW_UP",
  "WON",
  "SHOP_DRAWINGS",
  "DRAWINGS_APPROVED",
  "SENT_TO_PLANT",
  "IN_PRODUCTION",
  "READY_TO_SHIP",
  "SHIPPED",
  "CLOSED",
  "LOST",
  "DISMISSED",
] as const;

export type Stage = (typeof STAGES)[number];

export type StageGroup = "chasing" | "quoting" | "delivery" | "done" | "negative";

export const STAGE_GROUP: Record<Stage, StageGroup> = {
  DISCOVERED: "chasing",
  QUALIFIED: "chasing",
  PURSUING: "chasing",
  TAKEOFF_REQUESTED: "quoting",
  QUOTED: "quoting",
  FOLLOW_UP: "quoting",
  WON: "delivery",
  SHOP_DRAWINGS: "delivery",
  DRAWINGS_APPROVED: "delivery",
  SENT_TO_PLANT: "delivery",
  IN_PRODUCTION: "delivery",
  READY_TO_SHIP: "delivery",
  SHIPPED: "done",
  CLOSED: "done",
  LOST: "negative",
  DISMISSED: "negative",
};

export const STAGE_LABEL: Record<Stage, string> = {
  DISCOVERED: "Discovered",
  QUALIFIED: "Qualified",
  PURSUING: "Pursuing",
  TAKEOFF_REQUESTED: "Takeoff requested",
  QUOTED: "Quoted",
  FOLLOW_UP: "Follow-up",
  WON: "Won (PO)",
  SHOP_DRAWINGS: "Shop drawings",
  DRAWINGS_APPROVED: "Drawings approved",
  SENT_TO_PLANT: "Sent to plant",
  IN_PRODUCTION: "In production",
  READY_TO_SHIP: "Ready to ship",
  SHIPPED: "Shipped",
  CLOSED: "Closed",
  LOST: "Lost",
  DISMISSED: "Dismissed",
};

/** The main happy path, used by the StageStepper. */
export const HAPPY_PATH: Stage[] = [
  "DISCOVERED",
  "QUALIFIED",
  "PURSUING",
  "TAKEOFF_REQUESTED",
  "QUOTED",
  "FOLLOW_UP",
  "WON",
  "SHOP_DRAWINGS",
  "DRAWINGS_APPROVED",
  "SENT_TO_PLANT",
  "IN_PRODUCTION",
  "READY_TO_SHIP",
  "SHIPPED",
  "CLOSED",
];

/** Allowed edges. Anything not listed is rejected. */
export const TRANSITIONS: Record<Stage, Stage[]> = {
  DISCOVERED: ["QUALIFIED", "DISMISSED"],
  QUALIFIED: ["PURSUING", "DISMISSED"],
  PURSUING: ["TAKEOFF_REQUESTED", "QUOTED", "LOST"],
  TAKEOFF_REQUESTED: ["QUOTED", "PURSUING", "LOST"],
  QUOTED: ["FOLLOW_UP", "WON", "LOST"],
  FOLLOW_UP: ["WON", "LOST", "QUOTED"],
  WON: ["SHOP_DRAWINGS"],
  SHOP_DRAWINGS: ["DRAWINGS_APPROVED"],
  DRAWINGS_APPROVED: ["SENT_TO_PLANT", "SHOP_DRAWINGS"],
  SENT_TO_PLANT: ["IN_PRODUCTION"],
  IN_PRODUCTION: ["READY_TO_SHIP"],
  READY_TO_SHIP: ["SHIPPED"],
  SHIPPED: ["CLOSED"],
  CLOSED: [],
  LOST: ["PURSUING"],
  DISMISSED: ["DISCOVERED"],
};

/** Facts about a project that guards need. Loaded by the service layer. */
export interface GuardContext {
  quoteCount: number;
  poCount: number;
  hasPds: boolean;
  drawingsApproved: boolean;
  hasShopDrawing: boolean;
}

export interface TransitionResult {
  ok: boolean;
  /** Human-readable reasons a transition is blocked (shown as guard hints). */
  reasons: string[];
}

type Guard = (ctx: GuardContext) => string | null;

/** Guards keyed by target stage. */
export const GUARDS: Partial<Record<Stage, Guard[]>> = {
  QUOTED: [(c) => (c.quoteCount > 0 ? null : "Record a quote before moving to Quoted.")],
  FOLLOW_UP: [(c) => (c.quoteCount > 0 ? null : "A quote is required before follow-up.")],
  WON: [(c) => (c.poCount > 0 ? null : "Record the customer PO to mark this won.")],
  DRAWINGS_APPROVED: [
    (c) => (c.hasShopDrawing ? null : "Upload a shop drawing before approval."),
  ],
  SENT_TO_PLANT: [
    (c) => (c.hasPds ? null : "Generate the Project Data Sheet first."),
    (c) => (c.drawingsApproved ? null : "Shop drawings must be approved."),
  ],
};

export function allowedNext(from: Stage): Stage[] {
  return TRANSITIONS[from];
}

export function canTransition(from: Stage, to: Stage, ctx: GuardContext): TransitionResult {
  if (from === to) return { ok: false, reasons: ["Project is already in that stage."] };
  if (!TRANSITIONS[from].includes(to)) {
    return {
      ok: false,
      reasons: [`Can't move from ${STAGE_LABEL[from]} to ${STAGE_LABEL[to]}.`],
    };
  }
  const reasons = (GUARDS[to] ?? []).map((g) => g(ctx)).filter((r): r is string => r !== null);
  return { ok: reasons.length === 0, reasons };
}

export function isStage(value: unknown): value is Stage {
  return typeof value === "string" && (STAGES as readonly string[]).includes(value);
}

export function isOpen(stage: Stage): boolean {
  const g = STAGE_GROUP[stage];
  return g === "chasing" || g === "quoting" || g === "delivery";
}

/** Default stage SLAs in days (configurable in Settings). */
export const DEFAULT_STAGE_SLA_DAYS: Partial<Record<Stage, number>> = {
  DISCOVERED: 2,
  QUALIFIED: 5,
  PURSUING: 14,
  TAKEOFF_REQUESTED: 5,
  SHOP_DRAWINGS: 10,
  DRAWINGS_APPROVED: 3,
  SENT_TO_PLANT: 3,
  IN_PRODUCTION: 21,
  READY_TO_SHIP: 5,
};

/** Default win probability per stage for the forecast [A]. */
export const DEFAULT_STAGE_PROBABILITY: Record<Stage, number> = {
  DISCOVERED: 0.02,
  QUALIFIED: 0.05,
  PURSUING: 0.1,
  TAKEOFF_REQUESTED: 0.2,
  QUOTED: 0.35,
  FOLLOW_UP: 0.4,
  WON: 1,
  SHOP_DRAWINGS: 1,
  DRAWINGS_APPROVED: 1,
  SENT_TO_PLANT: 1,
  IN_PRODUCTION: 1,
  READY_TO_SHIP: 1,
  SHIPPED: 1,
  CLOSED: 1,
  LOST: 0,
  DISMISSED: 0,
};
