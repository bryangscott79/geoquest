import {
  activities,
  projects,
  quotes,
  pos,
  documents,
  users,
  keywordRules,
  docHits,
  extractions,
  criteria as criteriaTable,
  eq,
  and,
  desc,
  sql,
  inArray,
  type Project,
  type NewProject,
} from "@gw/db";
import {
  canTransition,
  dedupeKey,
  findDuplicate,
  qualify,
  route,
  score as scoreFn,
  DEFAULT_CRITERIA,
  STAGE_LABEL,
  PROJECT_SUBFOLDERS,
  projectFolderName,
  type Criteria,
  type GuardContext,
  type KeywordHit,
  type ProductType,
  type Stage,
  type Territory,
} from "@gw/core";
import { audit, getSetting, notify, UserError, type Ctx } from "./context";
import { enqueue, JOBS } from "./jobs";

export async function activeCriteria(ctx: Ctx): Promise<{ id: string | null; version: number; rule: Criteria }> {
  const row = await ctx.db.query.criteria.findFirst({ where: eq(criteriaTable.active, true), orderBy: desc(criteriaTable.version) });
  return row ? { id: row.id, version: row.version, rule: { ...DEFAULT_CRITERIA, ...(row.rule as Partial<Criteria>) } } : { id: null, version: 0, rule: DEFAULT_CRITERIA };
}

export async function nextProjectNumber(ctx: Ctx): Promise<string> {
  const yy = String(ctx.now().getUTCFullYear()).slice(2);
  const prefix = `GQ-${yy}-`;
  const [row] = await ctx.db.execute<{ max: string | null }>(
    sql`SELECT max(substring(number from ${prefix.length + 1})::int)::text AS max FROM projects WHERE number LIKE ${prefix + "%"}`,
  );
  const n = Number(row?.max ?? 0) + 1;
  return `${prefix}${String(n).padStart(4, "0")}`;
}

export interface CreateProjectInput extends Omit<NewProject, "id" | "number" | "dedupeKey" | "createdAt" | "updatedAt"> {}

/** Create (or return the existing duplicate). Dedupe: exact key, then trigram similarity in the same state. */
export async function createProject(ctx: Ctx, input: CreateProjectInput): Promise<{ project: Project; duplicate: boolean }> {
  const key = dedupeKey({ name: input.name, city: input.city, state: input.state, bidDate: input.bidDate ?? null });
  const candidates = await ctx.db
    .select({ id: projects.id, name: projects.name, city: projects.city, state: projects.state, bidDate: projects.bidDate, dedupeKey: projects.dedupeKey })
    .from(projects)
    .where(sql`${projects.dedupeKey} = ${key} OR similarity(${projects.name}, ${input.name}) > 0.4`)
    .limit(20);
  const dup = findDuplicate({ id: "new", name: input.name, city: input.city, state: input.state, bidDate: input.bidDate ?? null }, candidates);
  if (dup) {
    const project = (await ctx.db.query.projects.findFirst({ where: eq(projects.id, dup.id) }))!;
    // Merge in a source ref if this is a new source for the same job.
    if (input.sourceRef && !project.sourceRef) await ctx.db.update(projects).set({ sourceRef: input.sourceRef, url: input.url ?? project.url }).where(eq(projects.id, project.id));
    return { project, duplicate: true };
  }
  for (let attempt = 0; attempt < 5; attempt++) {
    const number = await nextProjectNumber(ctx);
    try {
      const [project] = await ctx.db.insert(projects).values({ ...input, number, dedupeKey: key }).returning();
      await ctx.db.insert(activities).values({ projectId: project!.id, actorId: ctx.actor.id, kind: "created", toStage: project!.stage, note: `Created from ${project!.source}` });
      await audit(ctx, "project.create", "project", project!.id, { number, name: input.name, source: input.source });
      return { project: project!, duplicate: false };
    } catch (e) {
      if (!/projects_number_unique|duplicate key/.test((e as Error).message) || attempt === 4) throw e;
    }
  }
  throw new Error("unreachable");
}

export async function guardContext(ctx: Ctx, projectId: string): Promise<GuardContext> {
  const [q] = await ctx.db.select({ n: sql<number>`count(*)::int` }).from(quotes).where(eq(quotes.projectId, projectId));
  const [p] = await ctx.db.select({ n: sql<number>`count(*)::int` }).from(pos).where(eq(pos.projectId, projectId));
  const docs = await ctx.db.select({ kind: documents.kind }).from(documents).where(eq(documents.projectId, projectId));
  const acts = await ctx.db
    .select({ n: sql<number>`count(*)::int` })
    .from(activities)
    .where(and(eq(activities.projectId, projectId), eq(activities.kind, "drawings_approved")));
  const project = await ctx.db.query.projects.findFirst({ where: eq(projects.id, projectId), columns: { stage: true } });
  return {
    quoteCount: q?.n ?? 0,
    poCount: p?.n ?? 0,
    hasPds: docs.some((d) => d.kind === "pds"),
    hasShopDrawing: docs.some((d) => d.kind === "shop_drawing"),
    drawingsApproved: (acts[0]?.n ?? 0) > 0 || project?.stage === "DRAWINGS_APPROVED",
  };
}

/** The only way a stage changes. Enforces guards, writes activity + audit, runs side effects. */
export async function transition(ctx: Ctx, projectId: string, to: Stage, note?: string): Promise<Project> {
  const project = await ctx.db.query.projects.findFirst({ where: eq(projects.id, projectId) });
  if (!project) throw new UserError("Project not found");
  const gc = await guardContext(ctx, projectId);
  const res = canTransition(project.stage, to, gc);
  if (!res.ok) throw new UserError(res.reasons[0] ?? "Transition not allowed", res.reasons);

  const [updated] = await ctx.db
    .update(projects)
    .set({ stage: to, stageEnteredAt: ctx.now(), updatedAt: ctx.now() })
    .where(and(eq(projects.id, projectId), eq(projects.stage, project.stage)))
    .returning();
  if (!updated) throw new UserError("Project changed while you were editing — refresh and try again.");

  await ctx.db.insert(activities).values({
    projectId,
    actorId: ctx.actor.id,
    kind: to === "DRAWINGS_APPROVED" ? "drawings_approved" : "stage_change",
    fromStage: project.stage,
    toStage: to,
    note: note ?? null,
  });
  await audit(ctx, "project.transition", "project", projectId, { from: project.stage, to, note });

  // Side effects
  if (to === "QUALIFIED") await enqueue(JOBS.ensureFolder, { projectId });
  if (to === "WON") {
    const leaders = await ctx.db.select({ id: users.id }).from(users).where(eq(users.role, "leadership"));
    await notify(ctx, leaders.map((l) => l.id), { kind: "won", title: `Won: ${project.name}`, href: `/projects/${projectId}` });
  }
  if (to === "SENT_TO_PLANT") {
    const plant = await ctx.db.select({ id: users.id }).from(users).where(eq(users.role, "plant_viewer"));
    await notify(ctx, plant.map((l) => l.id), { kind: "sent_to_plant", title: `New job for the plant: ${project.number} ${project.name}`, href: `/projects/${projectId}` });
  }
  return updated;
}

export async function ensureProjectFolder(ctx: Ctx, projectId: string) {
  const p = await ctx.db.query.projects.findFirst({ where: eq(projects.id, projectId) });
  if (!p || p.sharepointFolderUrl) return p?.sharepointFolderUrl ?? null;
  const folder = await ctx.adapters.files.ensureProjectFolder(projectFolderName(p), PROJECT_SUBFOLDERS);
  await ctx.db.update(projects).set({ sharepointFolderUrl: folder.url }).where(eq(projects.id, projectId));
  await ctx.db.insert(activities).values({ projectId, actorId: null, kind: "folder_created", note: `Project folder created (${ctx.adapters.files.mode})` });
  await audit(ctx, "files.ensure_folder", "project", projectId, { url: folder.url });
  return folder.url;
}

export async function updateProject(ctx: Ctx, projectId: string, patch: Partial<Pick<Project, "name" | "city" | "state" | "bidDate" | "ownerAgency" | "estSqFt" | "estValueUsd" | "specStatus" | "productTypes" | "assignedTo" | "description" | "designStage">>) {
  const before = await ctx.db.query.projects.findFirst({ where: eq(projects.id, projectId) });
  if (!before) throw new UserError("Project not found");
  await ctx.db.update(projects).set({ ...patch, updatedAt: ctx.now() }).where(eq(projects.id, projectId));
  const changed = Object.fromEntries(Object.entries(patch).filter(([k, v]) => JSON.stringify((before as Record<string, unknown>)[k]) !== JSON.stringify(v)));
  if (Object.keys(changed).length) {
    await ctx.db.insert(activities).values({ projectId, actorId: ctx.actor.id, kind: "edit", note: `Updated ${Object.keys(changed).join(", ")}` });
    await audit(ctx, "project.update", "project", projectId, changed);
  }
  await rescore(ctx, projectId);
}

export async function addNote(ctx: Ctx, projectId: string, note: string, opts: { customerContact?: boolean } = {}) {
  await ctx.db.insert(activities).values({ projectId, actorId: ctx.actor.id, kind: opts.customerContact ? "customer_contact" : "note", note });
  if (opts.customerContact) await ctx.db.update(projects).set({ lastCustomerContactAt: ctx.now() }).where(eq(projects.id, projectId));
  await audit(ctx, opts.customerContact ? "project.customer_contact" : "project.note", "project", projectId, { note });
}

/** Load all keyword hits for a project's documents. */
export async function projectHits(ctx: Ctx, projectId: string): Promise<KeywordHit[]> {
  const rows = await ctx.db
    .select({ ruleId: docHits.keywordRuleId, term: docHits.term, kind: docHits.kind, page: docHits.page, snippet: docHits.snippet, weight: docHits.weight })
    .from(docHits)
    .innerJoin(documents, eq(docHits.documentId, documents.id))
    .where(eq(documents.projectId, projectId));
  return rows.map((r) => ({ ...r, ruleId: r.ruleId ?? "" }));
}

/**
 * Deterministic rules pass: qualify → score → route. Uses reviewed values when present,
 * otherwise the latest draft extraction (flagged as unreviewed in the UI).
 */
export async function rescore(ctx: Ctx, projectId: string) {
  const p = await ctx.db.query.projects.findFirst({ where: eq(projects.id, projectId) });
  if (!p) return;
  const crit = await activeCriteria(ctx);
  const hits = await projectHits(ctx, projectId);
  const facts = {
    specStatus: p.specStatus,
    estSqFt: p.estSqFt,
    estValueUsd: p.estValueUsd,
    bidDate: p.bidDate,
    state: p.state,
  };
  const q = qualify(facts, crit.rule, ctx.now());
  const s = scoreFn({ ...facts, hits, productTypes: (p.productTypes ?? []) as ProductType[] }, crit.rule, ctx.now());

  const patch: Partial<Project> = {
    score: s.score,
    scoreBreakdown: s.factors,
    qualification: { ...q, criteriaVersion: crit.version, scoredAt: ctx.now().toISOString() },
    updatedAt: ctx.now(),
  };

  // Route unassigned projects by territory; megas notify leadership.
  if (!p.assignedTo) {
    const territories = await getSetting<Territory[]>(ctx, "territories", []);
    const fallback = await getSetting<string | null>(ctx, "default_owner_id", null);
    const leaders = await ctx.db.select({ id: users.id }).from(users).where(eq(users.role, "leadership"));
    const r = route({ state: p.state, tier: q.tier }, territories, { fallbackOwnerId: fallback, leadershipIds: leaders.map((l) => l.id) });
    if (r.assignedTo) patch.assignedTo = r.assignedTo;
    if (r.notify.length && q.qualified) {
      const already = await ctx.db.select({ n: sql<number>`count(*)::int` }).from(activities).where(and(eq(activities.projectId, projectId), eq(activities.kind, "mega_alert")));
      if (!already[0]?.n) {
        await notify(ctx, r.notify, { kind: "mega", title: `Mega opportunity: ${p.name}`, body: `~$${Math.round(q.valueUsd ?? 0).toLocaleString("en-US")} · ${p.city ?? ""} ${p.state ?? ""}`, href: `/projects/${projectId}` });
        await ctx.db.insert(activities).values({ projectId, actorId: null, kind: "mega_alert", note: "Leadership notified (mega tier)" });
      }
    }
  }
  await ctx.db.update(projects).set(patch).where(eq(projects.id, projectId));
  return { qualification: q, score: s };
}

export async function listKeywordRules(ctx: Ctx) {
  return ctx.db.select().from(keywordRules).orderBy(desc(keywordRules.weight));
}

export async function latestExtractions(ctx: Ctx, projectIds: string[]) {
  if (!projectIds.length) return [];
  return ctx.db
    .select({ projectId: documents.projectId, extraction: extractions })
    .from(extractions)
    .innerJoin(documents, eq(extractions.documentId, documents.id))
    .where(inArray(documents.projectId, projectIds))
    .orderBy(desc(extractions.createdAt));
}

export { STAGE_LABEL };
