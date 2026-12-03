import { projects, syncQueue, eq, sql } from "@gw/db";
import { audit, UserError, withRun, type Ctx } from "./context";

/** Approve and push one sync-queue item to Salesforce (human click, Phase 1). */
export async function approveSync(ctx: Ctx, id: string) {
  const item = await ctx.db.query.syncQueue.findFirst({ where: eq(syncQueue.id, id) });
  if (!item) throw new UserError("Sync item not found");
  if (item.status === "sent") return item;
  const sf = ctx.adapters.salesforce;
  const payload = item.payload as Record<string, unknown>;
  try {
    const result = await withRun(ctx, "salesforce", sf.mode, "out", async (counts) => {
      counts.items = 1;
      switch (item.operation) {
        case "logQuote":
          return sf.logQuote(payload as never);
        case "upsertOpportunity": {
          const r = await sf.upsertOpportunity(payload as never);
          await ctx.db.update(projects).set({ sfOpportunityId: r.id }).where(eq(projects.id, item.entityId));
          return r;
        }
        case "createTask":
          return sf.createTask(payload as never);
        default:
          throw new Error(`Unknown operation ${item.operation}`);
      }
    });
    await ctx.db.update(syncQueue).set({ status: "sent", approvedBy: ctx.actor.id, result: result as object, updatedAt: ctx.now() }).where(eq(syncQueue.id, id));
    await audit(ctx, "salesforce.push", item.entity, item.entityId, { operation: item.operation, result });
  } catch (e) {
    await ctx.db.update(syncQueue).set({ status: "failed", approvedBy: ctx.actor.id, error: (e as Error).message, updatedAt: ctx.now() }).where(eq(syncQueue.id, id));
    await audit(ctx, "salesforce.push_failed", item.entity, item.entityId, { operation: item.operation, error: (e as Error).message });
    throw new UserError((e as Error).message);
  }
}

export async function rejectSync(ctx: Ctx, id: string) {
  await ctx.db.update(syncQueue).set({ status: "rejected", approvedBy: ctx.actor.id, updatedAt: ctx.now() }).where(eq(syncQueue.id, id));
  await audit(ctx, "salesforce.reject", "sync_queue", id);
}

/** Pull opportunities from Salesforce (API or report CSV) and link them by Groundwork ID / name. */
export async function pullSalesforce(ctx: Ctx, since?: Date) {
  const sf = ctx.adapters.salesforce;
  return withRun(ctx, "salesforce", sf.mode, "in", async (counts) => {
    const opps = await sf.pullOpportunities(since ?? new Date(ctx.now().getTime() - 30 * 86_400_000));
    counts.pulled = opps.length;
    counts.linked = 0;
    for (const o of opps) {
      const match = o.groundworkId
        ? await ctx.db.query.projects.findFirst({ where: eq(projects.number, o.groundworkId) })
        : await ctx.db.query.projects.findFirst({ where: sql`similarity(${projects.name}, ${o.name}) > 0.6` });
      if (match && o.id && match.sfOpportunityId !== o.id) {
        // Salesforce is the record of truth for Opportunities once live: last-writer-wins + audit.
        await ctx.db.update(projects).set({ sfOpportunityId: o.id }).where(eq(projects.id, match.id));
        await audit(ctx, "salesforce.link", "project", match.id, { sfOpportunityId: o.id });
        counts.linked++;
      }
    }
    return counts;
  });
}
