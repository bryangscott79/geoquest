import { addDays, daysSince, daysUntil } from "./dates";
import { DEFAULT_STAGE_SLA_DAYS, STAGE_LABEL, type Stage } from "./stages";

/**
 * Follow-up Engine rules. Pure: given a snapshot and a clock, return the
 * follow-ups that SHOULD exist. The service layer inserts any whose `key`
 * isn't already present (idempotent — safe to run hourly).
 */

export const QUOTE_FOLLOWUP_DAYS = [14, 28] as const; // [C] "two weeks or four weeks"
export const PRE_BID_DAYS = 7;

export interface FollowupSnapshotProject {
  id: string;
  name: string;
  stage: Stage;
  stageEnteredAt: Date;
  assignedTo: string | null;
  bidDate: string | null;
  lastCustomerContactAt: Date | null;
  quotes: Array<{ id: string; number: string; sentAt: Date | null; sentBy: string | null; amountUsd: number | null }>;
  engRequests: Array<{
    id: string;
    type: string;
    requestedBy: string | null;
    assignee: string | null;
    due: Date | null;
    status: string;
    createdAt: Date;
  }>;
}

export type FollowupReason = "quote_14" | "quote_28" | "stage_sla" | "waiting_on_you" | "pre_bid";

export interface FollowupPlan {
  key: string;
  projectId: string;
  target: "customer" | "internal";
  assignee: string | null;
  reason: FollowupReason;
  summary: string;
  dueAt: Date;
  channel: "email" | "teams";
  context: Record<string, unknown>;
}

export interface FollowupOptions {
  stageSlaDays?: Partial<Record<Stage, number>>;
}

export function planFollowups(projects: FollowupSnapshotProject[], now: Date, opts: FollowupOptions = {}): FollowupPlan[] {
  const sla = { ...DEFAULT_STAGE_SLA_DAYS, ...opts.stageSlaDays };
  const out: FollowupPlan[] = [];

  for (const p of projects) {
    // 1) Customer follow-ups on quiet quotes (14 / 28 days)
    if (p.stage === "QUOTED" || p.stage === "FOLLOW_UP") {
      for (const q of p.quotes) {
        if (!q.sentAt) continue;
        const repliedSince = p.lastCustomerContactAt && p.lastCustomerContactAt > q.sentAt;
        if (repliedSince) continue;
        const age = daysSince(q.sentAt, now) ?? 0;
        // Only the latest threshold reached: day 14 → touch 1; day 28 → touch 2 (never both at once).
        const reached = QUOTE_FOLLOWUP_DAYS.filter((d) => age >= d);
        for (const d of reached.slice(-1)) {
          {
            out.push({
              key: `${p.id}:quote_${d}:${q.id}`,
              projectId: p.id,
              target: "customer",
              assignee: q.sentBy ?? p.assignedTo,
              reason: d === 14 ? "quote_14" : "quote_28",
              summary: `Quote ${q.number} has had no reply for ${age} days.`,
              dueAt: addDays(q.sentAt, d),
              channel: "email",
              context: { quoteId: q.id, quoteNumber: q.number, amountUsd: q.amountUsd, ageDays: age, touch: d === 14 ? 1 : 2 },
            });
          }
        }
      }
    }

    // 2) Internal nudge: stage SLA breached
    const limit = sla[p.stage];
    if (limit != null) {
      const inStage = daysSince(p.stageEnteredAt, now) ?? 0;
      if (inStage > limit) {
        out.push({
          key: `${p.id}:stage_sla:${p.stage}:${p.stageEnteredAt.toISOString().slice(0, 10)}`,
          projectId: p.id,
          target: "internal",
          assignee: p.assignedTo,
          reason: "stage_sla",
          summary: `${p.name} has been in ${STAGE_LABEL[p.stage]} for ${inStage} days (SLA ${limit}).`,
          dueAt: addDays(p.stageEnteredAt, limit),
          channel: "teams",
          context: { stage: p.stage, daysInStage: inStage, slaDays: limit },
        });
      }
    }

    // 3) Internal nudge: someone is waiting on someone (e.g. sales waiting on a takeoff)
    for (const r of p.engRequests) {
      if (r.status === "done" || r.status === "cancelled") continue;
      const overdue = r.due ? r.due < now : (daysSince(r.createdAt, now) ?? 0) > 5;
      if (!overdue) continue;
      out.push({
        key: `${p.id}:waiting:${r.id}`,
        projectId: p.id,
        target: "internal",
        assignee: r.assignee,
        reason: "waiting_on_you",
        summary: `Sales is waiting on you: ${r.type} for ${p.name}.`,
        dueAt: r.due ?? addDays(r.createdAt, 5),
        channel: "teams",
        context: { engRequestId: r.id, type: r.type, requestedBy: r.requestedBy },
      });
    }

    // 4) Pre-bid nudge: qualified with no contact logged by bid date − 7
    if ((p.stage === "QUALIFIED" || p.stage === "PURSUING") && p.bidDate && !p.lastCustomerContactAt) {
      const d = daysUntil(p.bidDate, now);
      if (d != null && d >= 0 && d <= PRE_BID_DAYS) {
        out.push({
          key: `${p.id}:pre_bid:${p.bidDate}`,
          projectId: p.id,
          target: "internal",
          assignee: p.assignedTo,
          reason: "pre_bid",
          summary: `Bid in ${d} days and no contact logged for ${p.name}.`,
          dueAt: now,
          channel: "email",
          context: { daysToBid: d },
        });
      }
    }
  }
  return out;
}
