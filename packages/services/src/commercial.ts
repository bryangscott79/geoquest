import {
  activities,
  documents,
  engRequests,
  pos,
  production,
  projects,
  projectContacts,
  contacts,
  organizations,
  quotes,
  syncQueue,
  users,
  eq,
  and,
  desc,
} from "@gw/db";
import { buildPds, projectFolderName, type Address } from "@gw/core";
import { audit, notify, UserError, type Ctx } from "./context";
import { transition } from "./projects";
import { renderPdsPdf } from "./pdsPdf";
import { addDocument } from "./intel";

/** Queue an outbound Salesforce change. Phase 1: nothing reaches Salesforce without a user approving it. */
export async function queueSync(ctx: Ctx, operation: string, entity: string, entityId: string, payload: Record<string, unknown>) {
  await ctx.db.insert(syncQueue).values({ adapter: "salesforce", operation, entity, entityId, payload });
}

export interface QuoteInput {
  number: string;
  amountUsd: number | null;
  sqFt: number | null;
  productType: string | null;
  sentAt?: Date | null;
  advance?: boolean;
}

export async function recordQuote(ctx: Ctx, projectId: string, q: QuoteInput) {
  const [quote] = await ctx.db
    .insert(quotes)
    .values({ projectId, number: q.number, amountUsd: q.amountUsd, sqFt: q.sqFt, productType: q.productType, sentAt: q.sentAt ?? ctx.now(), sentBy: ctx.actor.id })
    .returning();
  await ctx.db.insert(activities).values({ projectId, actorId: ctx.actor.id, kind: "quote", note: `Quote ${q.number} recorded${q.amountUsd ? ` — $${q.amountUsd.toLocaleString("en-US")}` : ""}` });
  await audit(ctx, "quote.create", "quote", quote!.id, q);
  const p = (await ctx.db.query.projects.findFirst({ where: eq(projects.id, projectId) }))!;
  await ctx.db.update(projects).set({ estValueUsd: q.amountUsd ?? p.estValueUsd, estSqFt: q.sqFt ?? p.estSqFt, productTypes: q.productType && !p.productTypes.includes(q.productType) ? [q.productType, ...p.productTypes] : p.productTypes }).where(eq(projects.id, projectId));
  await queueSync(ctx, "logQuote", "quote", quote!.id, { opportunityId: p.sfOpportunityId, number: q.number, amount: q.amountUsd, sentAt: (q.sentAt ?? ctx.now()).toISOString(), productType: q.productType, project: p.name });
  if (q.advance !== false && ["PURSUING", "TAKEOFF_REQUESTED", "FOLLOW_UP"].includes(p.stage)) await transition(ctx, projectId, "QUOTED", `Quote ${q.number}`);
  return quote!;
}

export interface PoInput {
  poNumber: string;
  billTo: Address;
  shipTo: Address;
  receivedAt?: Date;
}

/** Recording a PO → mark Won → generate the PDS (no re-keying) → file it. */
export async function recordPo(ctx: Ctx, projectId: string, input: PoInput) {
  const [po] = await ctx.db
    .insert(pos)
    .values({ projectId, poNumber: input.poNumber, billTo: input.billTo, shipTo: input.shipTo, receivedAt: input.receivedAt ?? ctx.now() })
    .returning();
  await ctx.db.insert(activities).values({ projectId, actorId: ctx.actor.id, kind: "po", note: `PO ${input.poNumber} received` });
  await audit(ctx, "po.create", "po", po!.id, input);
  const p = (await ctx.db.query.projects.findFirst({ where: eq(projects.id, projectId) }))!;
  if (["QUOTED", "FOLLOW_UP"].includes(p.stage)) await transition(ctx, projectId, "WON", `PO ${input.poNumber}`);
  await queueSync(ctx, "upsertOpportunity", "project", projectId, { name: p.name, stageName: "Closed Won", closeDate: ctx.now().toISOString().slice(0, 10), amount: p.estValueUsd, groundworkId: p.number });
  const pds = await generatePds(ctx, projectId);
  return { po: po!, pds };
}

export async function generatePds(ctx: Ctx, projectId: string) {
  const p = await ctx.db.query.projects.findFirst({ where: eq(projects.id, projectId) });
  if (!p) throw new UserError("Project not found");
  const quote = await ctx.db.query.quotes.findFirst({ where: eq(quotes.projectId, projectId), orderBy: desc(quotes.createdAt) });
  const po = await ctx.db.query.pos.findFirst({ where: eq(pos.projectId, projectId), orderBy: desc(pos.createdAt) });
  const lead = p.assignedTo ? await ctx.db.query.users.findFirst({ where: eq(users.id, p.assignedTo) }) : null;
  const [eor] = await ctx.db
    .select({ name: contacts.name, firm: organizations.name })
    .from(projectContacts)
    .innerJoin(contacts, eq(projectContacts.contactId, contacts.id))
    .leftJoin(organizations, eq(contacts.orgId, organizations.id))
    .where(and(eq(projectContacts.projectId, projectId), eq(projectContacts.relation, "eor")))
    .limit(1);

  const { data, missing } = buildPds({
    project: { id: p.id, number: p.number, name: p.name, city: p.city, state: p.state },
    leadSalesperson: lead ? { name: lead.name, email: lead.email } : null,
    quote: quote ? { number: quote.number, amountUsd: quote.amountUsd, sqFt: quote.sqFt, productType: quote.productType } : null,
    po: po ? { poNumber: po.poNumber, billTo: (po.billTo as Address) ?? null, shipTo: (po.shipTo as Address) ?? null, receivedAt: po.receivedAt } : null,
    engineer: eor ?? null,
  });
  const bytes = await renderPdsPdf(data, { generatedAt: ctx.now(), generatedBy: ctx.actor.name });
  const filename = `${p.number} Project Data Sheet.pdf`;
  // Regenerating replaces the previous PDS document row.
  await ctx.db.delete(documents).where(and(eq(documents.projectId, projectId), eq(documents.kind, "pds")));
  const { document } = await addDocument(ctx, projectId, { filename, bytes, kind: "pds" });
  await audit(ctx, "pds.generate", "project", projectId, { folder: projectFolderName(p), missing });
  return { documentId: document.id, data, missing };
}

export async function requestEngineering(ctx: Ctx, projectId: string, input: { type: "takeoff" | "drawings" | "info" | "calc"; assignee: string | null; due: Date | null; note?: string }) {
  const [r] = await ctx.db
    .insert(engRequests)
    .values({ projectId, type: input.type, requestedBy: ctx.actor.id, assignee: input.assignee, due: input.due, note: input.note ?? null })
    .returning();
  await ctx.db.insert(activities).values({ projectId, actorId: ctx.actor.id, kind: "eng_request", note: `${input.type} requested${input.note ? `: ${input.note}` : ""}` });
  await audit(ctx, "eng_request.create", "eng_request", r!.id, input);
  const p = (await ctx.db.query.projects.findFirst({ where: eq(projects.id, projectId) }))!;
  await notify(ctx, [input.assignee], { kind: "eng_request", title: `${input.type} requested: ${p.name}`, body: input.note, href: `/engineering` });
  await queueSync(ctx, "createTask", "eng_request", r!.id, { subject: `${input.type}: ${p.name}`, queue: "engineering", dueDate: input.due?.toISOString().slice(0, 10) });
  if (input.type === "takeoff" && p.stage === "PURSUING") await transition(ctx, projectId, "TAKEOFF_REQUESTED", input.note);
  return r!;
}

export async function updateEngRequest(ctx: Ctx, id: string, status: "open" | "in_progress" | "done" | "cancelled") {
  const [r] = await ctx.db
    .update(engRequests)
    .set({ status, completedAt: status === "done" ? ctx.now() : null })
    .where(eq(engRequests.id, id))
    .returning();
  if (!r) throw new UserError("Request not found");
  await ctx.db.insert(activities).values({ projectId: r.projectId, actorId: ctx.actor.id, kind: "eng_request", note: `${r.type} ${status.replace("_", " ")}` });
  await audit(ctx, "eng_request.update", "eng_request", id, { status });
  if (status === "done") await notify(ctx, [r.requestedBy], { kind: "eng_done", title: `${r.type} is done`, href: `/projects/${r.projectId}?tab=engineering` });
  return r;
}

export async function updateProduction(ctx: Ctx, projectId: string, input: { status: "queued" | "in_progress" | "pct" | "ready" | "shipped" | "delayed"; pct?: number | null; estComplete?: string | null; note?: string | null }) {
  const existing = await ctx.db.query.production.findFirst({ where: eq(production.projectId, projectId) });
  if (existing) await ctx.db.update(production).set({ ...input, updatedBy: ctx.actor.id, updatedAt: ctx.now() }).where(eq(production.id, existing.id));
  else await ctx.db.insert(production).values({ projectId, ...input, updatedBy: ctx.actor.id });
  await ctx.db.insert(activities).values({ projectId, actorId: ctx.actor.id, kind: "production", note: `Production: ${input.status}${input.pct != null ? ` ${input.pct}%` : ""}${input.note ? ` — ${input.note}` : ""}` });
  await audit(ctx, "production.update", "project", projectId, input);
  const p = (await ctx.db.query.projects.findFirst({ where: eq(projects.id, projectId) }))!;
  if (input.status === "delayed") await notify(ctx, [p.assignedTo], { kind: "production_delayed", title: `Production delayed: ${p.name}`, body: input.note ?? undefined, href: `/projects/${projectId}?tab=production` });
}
