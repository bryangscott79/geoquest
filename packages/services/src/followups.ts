import {
  activities,
  contacts,
  engRequests,
  followups,
  organizations,
  projectContacts,
  projects,
  quotes,
  users,
  eq,
  and,
  inArray,
  sql,
  desc,
  type Followup,
} from "@gw/db";
import { planFollowups, isOpen, daysUntil, type FollowupSnapshotProject, type Stage } from "@gw/core";
import type { DraftKind } from "@gw/adapters";
import { audit, getSetting, notify, UserError, type Ctx } from "./context";
import { logLlmCall } from "./intel";
import { followupHtml } from "./emails";
import { transition } from "./projects";

async function snapshot(ctx: Ctx): Promise<FollowupSnapshotProject[]> {
  const rows = await ctx.db.select().from(projects);
  const open = rows.filter((p) => isOpen(p.stage as Stage));
  if (!open.length) return [];
  const ids = open.map((p) => p.id);
  const q = await ctx.db.select().from(quotes).where(inArray(quotes.projectId, ids));
  const e = await ctx.db.select().from(engRequests).where(inArray(engRequests.projectId, ids));
  return open.map((p) => ({
    id: p.id,
    name: p.name,
    stage: p.stage as Stage,
    stageEnteredAt: p.stageEnteredAt,
    assignedTo: p.assignedTo,
    bidDate: p.bidDate,
    lastCustomerContactAt: p.lastCustomerContactAt,
    quotes: q.filter((x) => x.projectId === p.id).map((x) => ({ id: x.id, number: x.number, sentAt: x.sentAt, sentBy: x.sentBy, amountUsd: x.amountUsd })),
    engRequests: e
      .filter((x) => x.projectId === p.id)
      .map((x) => ({ id: x.id, type: x.type, requestedBy: x.requestedBy, assignee: x.assignee, due: x.due, status: x.status, createdAt: x.createdAt })),
  }));
}

/** Hourly sweep. Idempotent via followups.key. Returns the follow-ups it created. */
export async function sweepFollowups(ctx: Ctx) {
  const sla = await getSetting<Partial<Record<Stage, number>>>(ctx, "stage_sla_days", {});
  const plans = planFollowups(await snapshot(ctx), ctx.now(), { stageSlaDays: sla });
  if (!plans.length) return [];
  const existing = new Set(
    (await ctx.db.select({ key: followups.key }).from(followups).where(inArray(followups.key, plans.map((p) => p.key)))).map((r) => r.key),
  );
  const created: Followup[] = [];
  for (const plan of plans.filter((p) => !existing.has(p.key))) {
    const p = (await ctx.db.query.projects.findFirst({ where: eq(projects.id, plan.projectId) }))!;
    let draft: { subject: string; body: string; model: string } | null = null;
    let toEmail: string | null = null;
    if (plan.target === "customer" || plan.reason === "pre_bid") {
      const r = await draftFor(ctx, plan.reason === "pre_bid" ? "pre_bid" : "quote_followup", p.id, plan.assignee, plan.summary, plan.context, 0);
      draft = r;
      toEmail = r.toEmail;
    } else {
      draft = { subject: plan.summary, body: `${plan.summary}\n\nOpen ${p.number} in Groundwork to unblock it.`, model: "template" };
    }
    const [row] = await ctx.db
      .insert(followups)
      .values({
        key: plan.key,
        projectId: plan.projectId,
        target: plan.target,
        assignee: plan.assignee,
        dueAt: plan.dueAt,
        reason: plan.reason,
        summary: plan.summary,
        context: plan.context,
        channel: plan.channel,
        toEmail,
        draftSubject: draft.subject,
        draftBody: draft.body,
        draftModel: draft.model,
      })
      .onConflictDoNothing({ target: followups.key })
      .returning();
    if (!row) continue;
    created.push(row);
    const href = plan.target === "customer" ? `/followups?id=${row.id}` : `/projects/${plan.projectId}`;
    await notify(ctx, [plan.assignee], { kind: `followup_${plan.reason}`, title: plan.target === "internal" && plan.reason === "waiting_on_you" ? plan.summary : `Follow-up: ${p.name}`, body: plan.summary, href });
    if (plan.target === "internal" && plan.assignee) {
      const u = await ctx.db.query.users.findFirst({ where: eq(users.id, plan.assignee) });
      await ctx.adapters.teams.notify({ userEmail: u?.email }, { title: plan.summary, text: `${p.number} · ${p.name}`, url: `${appUrl()}${href}` }).catch((e) => ctx.log("teams notify failed", { error: (e as Error).message }));
    }
  }
  if (created.length) await audit(ctx, "followups.sweep", "followup", null, { created: created.length });
  return created;
}

export function appUrl() {
  return (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
}

async function recipientFor(ctx: Ctx, projectId: string) {
  const [c] = await ctx.db
    .select({ name: contacts.name, email: contacts.email, org: organizations.name, relation: projectContacts.relation })
    .from(projectContacts)
    .innerJoin(contacts, eq(projectContacts.contactId, contacts.id))
    .leftJoin(organizations, eq(contacts.orgId, organizations.id))
    .where(and(eq(projectContacts.projectId, projectId), sql`${contacts.email} IS NOT NULL`))
    .orderBy(sql`CASE ${projectContacts.relation} WHEN 'gc' THEN 0 WHEN 'eor' THEN 1 ELSE 2 END`)
    .limit(1);
  return c ?? null;
}

async function draftFor(ctx: Ctx, kind: DraftKind, projectId: string, repId: string | null, summary: string, context: Record<string, unknown>, variant: number) {
  const p = (await ctx.db.query.projects.findFirst({ where: eq(projects.id, projectId) }))!;
  const rep = repId ? await ctx.db.query.users.findFirst({ where: eq(users.id, repId) }) : null;
  const to = await recipientFor(ctx, projectId);
  const quote = context.quoteId ? await ctx.db.query.quotes.findFirst({ where: eq(quotes.id, String(context.quoteId)) }) : null;
  const input = {
    kind,
    repName: rep?.name ?? "GeoQuest Sales",
    repTitle: rep?.title ?? "GeoQuest Geosynthetics",
    recipientName: to?.name ?? null,
    recipientOrg: to?.org ?? null,
    projectName: p.name,
    location: [p.city, p.state].filter(Boolean).join(", "),
    quoteNumber: quote?.number ?? null,
    amountUsd: quote?.amountUsd ?? null,
    ageDays: (context.ageDays as number) ?? null,
    touch: (context.touch as number) ?? null,
    productType: quote?.productType ?? p.productTypes[0] ?? null,
    summary,
    variant,
  };
  try {
    const { output, meta } = await ctx.adapters.llm.draft(input);
    await logLlmCall(ctx, `draft_${kind}`, meta, true, { entity: "project", id: projectId });
    return { ...output, model: meta.model, toEmail: to?.email ?? null };
  } catch (e) {
    await logLlmCall(ctx, `draft_${kind}`, { model: "unknown", promptVersion: "draft", mode: ctx.adapters.llm.mode }, false, { entity: "project", id: projectId }, (e as Error).message);
    const { templateDraft } = await import("@gw/adapters");
    return { ...templateDraft(input), model: "template-fallback", toEmail: to?.email ?? null };
  }
}

async function load(ctx: Ctx, id: string) {
  const f = await ctx.db.query.followups.findFirst({ where: eq(followups.id, id) });
  if (!f) throw new UserError("Follow-up not found");
  return f;
}

export async function regenerateFollowup(ctx: Ctx, id: string) {
  const f = await load(ctx, id);
  const variant = ((f.context as { variant?: number })?.variant ?? 0) + 1;
  const d = await draftFor(ctx, f.reason === "pre_bid" ? "pre_bid" : "quote_followup", f.projectId, f.assignee, f.summary, (f.context as Record<string, unknown>) ?? {}, variant);
  await ctx.db
    .update(followups)
    .set({ draftSubject: d.subject, draftBody: d.body, draftModel: d.model, context: { ...((f.context as object) ?? {}), variant } })
    .where(eq(followups.id, id));
  await audit(ctx, "followup.regenerate", "followup", id, { variant, model: d.model });
  return d;
}

export async function saveFollowupDraft(ctx: Ctx, id: string, patch: { subject?: string; body?: string; toEmail?: string }) {
  await ctx.db.update(followups).set({ draftSubject: patch.subject, draftBody: patch.body, toEmail: patch.toEmail }).where(eq(followups.id, id));
  await audit(ctx, "followup.edit", "followup", id, patch);
}

/** Human click → send. Nothing customer-facing leaves without this call. */
export async function sendFollowup(ctx: Ctx, id: string, input: { subject: string; body: string; to: string }) {
  if (!ctx.actor.id) throw new UserError("A signed-in user must send follow-ups.");
  const f = await load(ctx, id);
  if (f.status === "sent") throw new UserError("Already sent.");
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(input.to)) throw new UserError("Enter a valid recipient email.");
  const rep = await ctx.db.query.users.findFirst({ where: eq(users.id, ctx.actor.id) });
  const res = await ctx.adapters.mail.sendMail({ from: rep?.email, to: [input.to], subject: input.subject, html: followupHtml(input.body), text: input.body });
  await ctx.db
    .update(followups)
    .set({ status: "sent", sentAt: ctx.now(), sentBy: ctx.actor.id, draftSubject: input.subject, draftBody: input.body, toEmail: input.to })
    .where(eq(followups.id, id));
  await ctx.db.insert(activities).values({ projectId: f.projectId, actorId: ctx.actor.id, kind: "email_sent", note: `Follow-up sent to ${input.to}: "${input.subject}"` });
  await audit(ctx, "followup.send", "followup", id, { to: input.to, subject: input.subject, mailId: res.id, mode: ctx.adapters.mail.mode });
  const p = (await ctx.db.query.projects.findFirst({ where: eq(projects.id, f.projectId) }))!;
  if (p.stage === "QUOTED") await transition(ctx, p.id, "FOLLOW_UP", "Customer follow-up sent");
  return res;
}

export async function snoozeFollowup(ctx: Ctx, id: string, until: Date) {
  await ctx.db.update(followups).set({ status: "snoozed", snoozedUntil: until }).where(eq(followups.id, id));
  await audit(ctx, "followup.snooze", "followup", id, { until });
}

export async function dismissFollowup(ctx: Ctx, id: string, reason?: string) {
  await ctx.db.update(followups).set({ status: "dismissed" }).where(eq(followups.id, id));
  await audit(ctx, "followup.dismiss", "followup", id, { reason });
}

/** Wake snoozed follow-ups whose time has come (part of the sweep). */
export async function wakeSnoozed(ctx: Ctx) {
  await ctx.db.update(followups).set({ status: "open", snoozedUntil: null }).where(and(eq(followups.status, "snoozed"), sql`${followups.snoozedUntil} <= ${ctx.now().toISOString()}`));
}

export async function openFollowupsFor(ctx: Ctx, userId?: string) {
  const rows = await ctx.db
    .select({ f: followups, projectName: projects.name, projectNumber: projects.number, stage: projects.stage })
    .from(followups)
    .innerJoin(projects, eq(followups.projectId, projects.id))
    .where(userId ? and(eq(followups.assignee, userId), inArray(followups.status, ["open", "snoozed"])) : inArray(followups.status, ["open", "snoozed"]))
    .orderBy(followups.dueAt);
  return rows.map((r) => ({ ...r.f, projectName: r.projectName, projectNumber: r.projectNumber, stage: r.stage, overdueDays: -(daysUntil(r.f.dueAt, ctx.now()) ?? 0) }));
}

export { desc };
