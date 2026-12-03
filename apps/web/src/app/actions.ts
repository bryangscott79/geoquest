"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import {
  transition, updateProject, addNote, createProject, addDocument, reviewExtraction, recordQuote, recordPo, generatePds,
  requestEngineering, updateEngRequest, updateProduction, regenerateFollowup, saveFollowupDraft, sendFollowup, snoozeFollowup,
  dismissFollowup, approveSync, rejectSync, setSetting, audit, enqueue, JOBS, UserError, HANDLERS, rescore, type FieldDecision, type ReviewField,
} from "@gw/services";
import { getDb, keywordRules, criteria, notifications, users, eq, and, isNull, desc } from "@gw/db";
import { STAGES, type Stage, type Criteria } from "@gw/core";
import { requireActor, ctxFor, can } from "@/lib/session";

type Result<T = unknown> = { ok: true; data?: T; message?: string } | { ok: false; error: string };

async function run<T>(fn: () => Promise<T>, paths: string[] = [], message?: string): Promise<Result<T>> {
  try {
    const data = await fn();
    for (const p of paths) revalidatePath(p);
    return { ok: true, data, message };
  } catch (e) {
    if (e instanceof UserError) return { ok: false, error: e.message };
    if (e instanceof z.ZodError) return { ok: false, error: e.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") };
    if ((e as { digest?: string }).digest?.startsWith("NEXT_REDIRECT")) throw e;
    console.error(e);
    return { ok: false, error: (e as Error).message || "Something went wrong" };
  }
}

const stageSchema = z.enum(STAGES);
const uuid = z.string().uuid();

/* ── Projects ───────────────────────────────────────────────────── */
export async function moveStage(projectId: string, to: Stage, note?: string) {
  const a = await requireActor();
  if (!can.edit(a) && !(can.engineer(a) && ["SHOP_DRAWINGS", "DRAWINGS_APPROVED"].includes(to)) && !(a.role === "plant_viewer" && ["IN_PRODUCTION", "READY_TO_SHIP", "SHIPPED"].includes(to)))
    return { ok: false, error: "Your role can't move this stage." } as Result;
  const ctx = await ctxFor(a);
  return run(async () => {
    await transition(ctx, uuid.parse(projectId), stageSchema.parse(to), note);
  }, ["/pipeline", "/radar", `/projects/${projectId}`], `Moved to ${to}`);
}

const projectPatch = z.object({
  name: z.string().min(2).max(200).optional(),
  city: z.string().max(100).nullable().optional(),
  state: z.string().max(2).nullable().optional(),
  bidDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  ownerAgency: z.string().max(200).nullable().optional(),
  estSqFt: z.coerce.number().int().nonnegative().nullable().optional(),
  estValueUsd: z.coerce.number().nonnegative().nullable().optional(),
  assignedTo: uuid.nullable().optional(),
  specStatus: z.enum(["direct_ours", "direct_competitor", "value_engineer", "unknown"]).optional(),
  description: z.string().max(5000).nullable().optional(),
});

export async function saveProject(projectId: string, patch: z.input<typeof projectPatch>) {
  const a = await requireActor();
  if (!can.edit(a)) return { ok: false, error: "Read-only role." } as Result;
  const ctx = await ctxFor(a);
  return run(async () => {
    await updateProject(ctx, uuid.parse(projectId), projectPatch.parse(patch) as never);
    await rescore(ctx, projectId);
  }, [`/projects/${projectId}`, "/pipeline", "/radar"], "Saved");
}

export async function logNote(projectId: string, note: string, customerContact: boolean) {
  const a = await requireActor();
  const ctx = await ctxFor(a);
  return run(() => addNote(ctx, uuid.parse(projectId), z.string().min(1).max(5000).parse(note), { customerContact }), [`/projects/${projectId}`], "Note added");
}

const newProject = z.object({
  name: z.string().min(2).max(200),
  city: z.string().max(100).optional().default(""),
  state: z.string().max(2).optional().default(""),
  bidDate: z.string().optional().default(""),
  ownerAgency: z.string().max(200).optional().default(""),
  description: z.string().max(5000).optional().default(""),
});

export async function createProjectAction(formData: FormData) {
  const a = await requireActor();
  if (!can.edit(a)) return { ok: false, error: "Read-only role." } as Result;
  const ctx = await ctxFor(a);
  let id = "";
  const res = await run(async () => {
    const v = newProject.parse(Object.fromEntries(formData));
    const { project, duplicate } = await createProject(ctx, {
      name: v.name,
      city: v.city || null,
      state: v.state ? v.state.toUpperCase() : null,
      bidDate: v.bidDate || null,
      ownerAgency: v.ownerAgency || null,
      description: v.description || null,
      source: "manual",
    } as never);
    id = project.id;
    const files = formData.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);
    for (const f of files) {
      await addDocument(ctx, project.id, { filename: f.name, bytes: new Uint8Array(await f.arrayBuffer()), kind: guessKind(f.name), mime: f.type || "application/pdf" });
    }
    await rescore(ctx, project.id);
    return { id: project.id, duplicate };
  }, ["/radar", "/pipeline"]);
  if (res.ok && id) redirect(`/projects/${id}${res.data && (res.data as { duplicate: boolean }).duplicate ? "?duplicate=1" : ""}`);
  return res;
}

function guessKind(name: string) {
  const n = name.toLowerCase();
  if (/addend/.test(n)) return "addendum" as const;
  if (/spec/.test(n)) return "specs" as const;
  if (/\bpo\b|purchase/.test(n)) return "po" as const;
  if (/quote/.test(n)) return "quote" as const;
  if (/shop/.test(n)) return "shop_drawing" as const;
  if (/takeoff/.test(n)) return "takeoff" as const;
  return "plans" as const;
}

const DOC_KINDS = ["plans", "specs", "addendum", "takeoff", "quote", "po", "shop_drawing", "pds", "other"] as const;

export async function uploadDocuments(projectId: string, formData: FormData) {
  const a = await requireActor();
  if (a.role === "plant_viewer") return { ok: false, error: "Read-only role." } as Result;
  const ctx = await ctxFor(a);
  return run(async () => {
    const kindRaw = String(formData.get("kind") || "");
    const files = formData.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);
    if (!files.length) throw new UserError("Choose at least one file.");
    for (const f of files) {
      if (f.size > 200 * 1024 * 1024) throw new UserError(`${f.name} is over 200 MB.`);
      const kind = (DOC_KINDS as readonly string[]).includes(kindRaw) ? (kindRaw as (typeof DOC_KINDS)[number]) : guessKind(f.name);
      await addDocument(ctx, uuid.parse(projectId), { filename: f.name, bytes: new Uint8Array(await f.arrayBuffer()), kind, mime: f.type || "application/pdf" });
    }
    return files.length;
  }, [`/projects/${projectId}`], "Uploaded — scanning in the background");
}

/* ── Human checkpoint: extraction review ────────────────────────── */
export async function submitReview(projectId: string, extractionId: string, decisions: Partial<Record<ReviewField, { decision: FieldDecision; value?: unknown }>>) {
  const a = await requireActor();
  if (!can.edit(a)) return { ok: false, error: "Read-only role." } as Result;
  const ctx = await ctxFor(a);
  return run(() => reviewExtraction(ctx, uuid.parse(extractionId), decisions), [`/projects/${projectId}`, "/radar"], "Review saved");
}

/* ── Commercial ─────────────────────────────────────────────────── */
const quoteSchema = z.object({
  number: z.string().min(1).max(50),
  amountUsd: z.coerce.number().nonnegative().nullable(),
  sqFt: z.coerce.number().int().nonnegative().nullable(),
  productType: z.string().max(50).nullable(),
  sentAt: z.string().optional(),
});
export async function addQuote(projectId: string, input: z.input<typeof quoteSchema>) {
  const a = await requireActor();
  if (!can.edit(a)) return { ok: false, error: "Read-only role." } as Result;
  const ctx = await ctxFor(a);
  return run(async () => {
    const q = quoteSchema.parse(input);
    await recordQuote(ctx, uuid.parse(projectId), { ...q, sentAt: q.sentAt ? new Date(q.sentAt) : null, advance: true });
  }, [`/projects/${projectId}`, "/pipeline", "/forecast"], "Quote recorded — Salesforce write queued for approval");
}

const addr = z.object({ name: z.string().optional(), attn: z.string().optional(), line1: z.string().optional(), line2: z.string().optional(), city: z.string().optional(), state: z.string().optional(), zip: z.string().optional(), phone: z.string().optional() });
export async function addPo(projectId: string, input: { poNumber: string; billTo: z.input<typeof addr>; shipTo: z.input<typeof addr> }) {
  const a = await requireActor();
  if (!can.edit(a)) return { ok: false, error: "Read-only role." } as Result;
  const ctx = await ctxFor(a);
  return run(async () => {
    await recordPo(ctx, uuid.parse(projectId), { poNumber: z.string().min(1).max(60).parse(input.poNumber), billTo: addr.parse(input.billTo), shipTo: addr.parse(input.shipTo) });
  }, [`/projects/${projectId}`, "/pipeline", "/forecast"], "PO recorded — project won, Project Data Sheet generated");
}

export async function regeneratePds(projectId: string) {
  const a = await requireActor();
  const ctx = await ctxFor(a);
  return run(() => generatePds(ctx, uuid.parse(projectId)), [`/projects/${projectId}`], "Project Data Sheet regenerated");
}

export async function newEngRequest(projectId: string, input: { type: "takeoff" | "drawings" | "info" | "calc"; assignee: string | null; due: string | null; note?: string }) {
  const a = await requireActor();
  const ctx = await ctxFor(a);
  return run(
    () =>
      requestEngineering(ctx, uuid.parse(projectId), {
        type: z.enum(["takeoff", "drawings", "info", "calc"]).parse(input.type),
        assignee: input.assignee ? uuid.parse(input.assignee) : null,
        due: input.due ? new Date(`${input.due}T17:00:00`) : null,
        note: input.note?.slice(0, 2000),
      }),
    [`/projects/${projectId}`, "/engineering"],
    "Engineering request created",
  );
}

export async function setEngStatus(id: string, status: "open" | "in_progress" | "done" | "cancelled", projectId?: string) {
  const a = await requireActor();
  const ctx = await ctxFor(a);
  return run(() => updateEngRequest(ctx, uuid.parse(id), status), ["/engineering", ...(projectId ? [`/projects/${projectId}`] : [])], "Updated");
}

export async function setProduction(projectId: string, input: { status: "queued" | "in_progress" | "pct" | "ready" | "shipped" | "delayed"; pct?: number; estComplete?: string; note?: string }) {
  const a = await requireActor();
  if (!can.production(a)) return { ok: false, error: "Your role can't update production." } as Result;
  const ctx = await ctxFor(a);
  return run(() => updateProduction(ctx, uuid.parse(projectId), input as never), [`/projects/${projectId}`, "/pipeline"], "Production updated");
}

/* ── Follow-ups (human click required to send) ──────────────────── */
export async function followupRegenerate(id: string) {
  const a = await requireActor();
  const ctx = await ctxFor(a);
  return run(() => regenerateFollowup(ctx, uuid.parse(id)), ["/followups"], "New draft generated");
}
export async function followupSave(id: string, patch: { subject?: string; body?: string; toEmail?: string }) {
  const a = await requireActor();
  const ctx = await ctxFor(a);
  return run(() => saveFollowupDraft(ctx, uuid.parse(id), patch), ["/followups"], "Draft saved");
}
export async function followupSend(id: string, input: { subject: string; body: string; to: string }) {
  const a = await requireActor();
  if (!can.send(a)) return { ok: false, error: "Your role can't send customer email." } as Result;
  const ctx = await ctxFor(a);
  return run(async () => {
    const v = z.object({ subject: z.string().min(1).max(300), body: z.string().min(1).max(20000), to: z.string().email() }).parse(input);
    await sendFollowup(ctx, uuid.parse(id), v);
  }, ["/followups", "/pipeline"], "Sent");
}
export async function followupSnooze(id: string, days: number) {
  const a = await requireActor();
  const ctx = await ctxFor(a);
  return run(() => snoozeFollowup(ctx, uuid.parse(id), new Date(Date.now() + Math.max(1, Math.min(60, days)) * 86_400_000)), ["/followups"], `Snoozed ${days}d`);
}
export async function followupDismiss(id: string, reason?: string) {
  const a = await requireActor();
  const ctx = await ctxFor(a);
  return run(() => dismissFollowup(ctx, uuid.parse(id), reason), ["/followups"], "Dismissed");
}

/* ── Sync queue (Salesforce writes need a click) ────────────────── */
export async function syncApprove(id: string) {
  const a = await requireActor(["admin", "sales", "leadership"]);
  const ctx = await ctxFor(a);
  return run(() => approveSync(ctx, uuid.parse(id)), ["/settings"], "Approved and sent");
}
export async function syncReject(id: string) {
  const a = await requireActor(["admin", "sales", "leadership"]);
  const ctx = await ctxFor(a);
  return run(() => rejectSync(ctx, uuid.parse(id)), ["/settings"], "Rejected");
}

/* ── Settings (admin) ───────────────────────────────────────────── */
export async function saveKeyword(input: { id?: string; term: string; kind: "include" | "exclude" | "competitor" | "product"; weight: number; active: boolean }) {
  const a = await requireActor(["admin"]);
  const ctx = await ctxFor(a);
  return run(async () => {
    const v = z.object({ id: uuid.optional(), term: z.string().min(2).max(80), kind: z.enum(["include", "exclude", "competitor", "product"]), weight: z.coerce.number().int().min(-10).max(10), active: z.boolean() }).parse(input);
    if (v.id) await ctx.db.update(keywordRules).set({ term: v.term, kind: v.kind, weight: v.weight, active: v.active }).where(eq(keywordRules.id, v.id));
    else await ctx.db.insert(keywordRules).values({ term: v.term, kind: v.kind, weight: v.weight, active: v.active });
    await audit(ctx, "keyword.save", "keyword_rule", v.id ?? null, v);
  }, ["/settings"], "Keyword saved — rescans use it from now on");
}
export async function deleteKeyword(id: string) {
  const a = await requireActor(["admin"]);
  const ctx = await ctxFor(a);
  return run(async () => {
    await ctx.db.delete(keywordRules).where(eq(keywordRules.id, uuid.parse(id)));
    await audit(ctx, "keyword.delete", "keyword_rule", id);
  }, ["/settings"], "Keyword removed");
}

/** New criteria version (old versions are kept for audit). */
export async function saveCriteria(rule: Criteria) {
  const a = await requireActor(["admin"]);
  const ctx = await ctxFor(a);
  return run(async () => {
    const [latest] = await ctx.db.select().from(criteria).orderBy(desc(criteria.version)).limit(1);
    await ctx.db.update(criteria).set({ active: false }).where(eq(criteria.active, true));
    await ctx.db.insert(criteria).values({ name: "Qualification criteria", rule, active: true, version: (latest?.version ?? 0) + 1, createdBy: a.id });
    await audit(ctx, "criteria.save", "criteria", null, { version: (latest?.version ?? 0) + 1, rule });
  }, ["/settings"], "Criteria saved as a new version");
}

export async function saveSettingAction(key: "stage_sla_days" | "stage_probabilities" | "territories" | "email_templates" | "default_owner_id", value: unknown) {
  const a = await requireActor(["admin"]);
  const ctx = await ctxFor(a);
  return run(() => setSetting(ctx, key, value), ["/settings", "/forecast"], "Settings saved");
}

export async function runJobNow(job: "ingest" | "sweep" | "digest" | "sfpull" | "rescoreAll") {
  const a = await requireActor(["admin", "leadership", "sales"]);
  const ctx = await ctxFor(a);
  return run(async () => {
    if (job === "rescoreAll") {
      const { projects } = await import("@gw/db");
      const rows = await ctx.db.select({ id: projects.id }).from(projects);
      for (const r of rows) await rescore(ctx, r.id);
      return `${rows.length} projects rescored`;
    }
    const name = { ingest: JOBS.ingestPoll, sweep: JOBS.followupSweep, digest: JOBS.digest, sfpull: JOBS.sfPull }[job];
    // Run now, in-request, so the admin sees the outcome immediately.
    const out = await HANDLERS[name]({});
    return out;
  }, ["/settings", "/radar", "/followups", "/pipeline"], "Done");
}

export async function queueJob(job: "ingest" | "sweep") {
  await requireActor(["admin"]);
  await enqueue(job === "ingest" ? JOBS.ingestPoll : JOBS.followupSweep, {});
  return { ok: true } as Result;
}

/* ── Notifications ──────────────────────────────────────────────── */
export async function markAllRead() {
  const a = await requireActor();
  await getDb().update(notifications).set({ readAt: new Date() }).where(and(eq(notifications.userId, a.id!), isNull(notifications.readAt)));
  revalidatePath("/", "layout");
  return { ok: true } as Result;
}

export async function setUserRole(userId: string, role: "admin" | "sales" | "engineering" | "leadership" | "plant_viewer", active: boolean) {
  const a = await requireActor(["admin"]);
  const ctx = await ctxFor(a);
  return run(async () => {
    await ctx.db.update(users).set({ role, active }).where(eq(users.id, uuid.parse(userId)));
    await audit(ctx, "user.update", "user", userId, { role, active });
  }, ["/settings"], "User updated");
}
