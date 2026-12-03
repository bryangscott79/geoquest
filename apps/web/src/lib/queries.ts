import "server-only";
import {
  getDb, projects, users, documents, docHits, extractions, quotes, pos, engRequests, followups, production, activities, notifications,
  contacts, organizations, projectContacts, keywordRules, criteria, integrationRuns, syncQueue, settings, llmCalls,
  eq, and, or, desc, asc, inArray, isNull, sql, ilike, ne,
} from "@gw/db";
import { STAGES, type Stage, DEFAULT_STAGE_PROBABILITY, DEFAULT_STAGE_SLA_DAYS } from "@gw/core";

export const db = () => getDb();

export async function userMap() {
  const rows = await db().select({ id: users.id, name: users.name, role: users.role, email: users.email, territory: users.territory, title: users.title, active: users.active }).from(users).orderBy(asc(users.name));
  return { list: rows, byId: new Map(rows.map((u) => [u.id, u])) };
}

export async function getSettingValue<T>(key: string, fallback: T): Promise<T> {
  const r = await db().query.settings.findFirst({ where: eq(settings.key, key) });
  return (r?.value as T) ?? fallback;
}

export type ProjectRow = typeof projects.$inferSelect;

/** Radar: new and qualified opportunities, plus which have an unreviewed extraction. */
export async function radarData() {
  const rows = await db()
    .select()
    .from(projects)
    .where(inArray(projects.stage, ["DISCOVERED", "QUALIFIED", "PURSUING"]))
    .orderBy(sql`${projects.score} DESC NULLS LAST`);
  const ids = rows.map((r) => r.id);
  const drafts = ids.length
    ? await db()
        .select({ projectId: documents.projectId, id: extractions.id })
        .from(extractions)
        .innerJoin(documents, eq(extractions.documentId, documents.id))
        .where(and(inArray(documents.projectId, ids), eq(extractions.status, "draft")))
    : [];
  const draftBy = new Map(drafts.map((d) => [d.projectId, d.id]));
  const scanning = ids.length
    ? await db().select({ projectId: documents.projectId }).from(documents).where(and(inArray(documents.projectId, ids), eq(documents.textStatus, "pending")))
    : [];
  const scanSet = new Set(scanning.map((s) => s.projectId));
  return rows.map((p) => ({ ...p, draftExtractionId: draftBy.get(p.id) ?? null, scanning: scanSet.has(p.id) }));
}

export async function pipelineProjects(opts: { q?: string; owner?: string; includeClosed?: boolean } = {}) {
  const where = [
    opts.includeClosed ? sql`true` : sql`${projects.stage} NOT IN ('CLOSED','LOST','DISMISSED')`,
    opts.owner ? eq(projects.assignedTo, opts.owner) : sql`true`,
    opts.q ? or(ilike(projects.name, `%${opts.q}%`), ilike(projects.number, `%${opts.q}%`), ilike(projects.city, `%${opts.q}%`)) : sql`true`,
  ];
  return db().select().from(projects).where(and(...where)).orderBy(desc(projects.updatedAt));
}

export async function projectDetail(id: string) {
  const p = await db().query.projects.findFirst({ where: eq(projects.id, id) });
  if (!p) return null;
  const [docs, hits, exs, qs, ps, eng, fus, prod, acts, ctcs] = await Promise.all([
    db().select().from(documents).where(eq(documents.projectId, id)).orderBy(desc(documents.createdAt)),
    db()
      .select({ id: docHits.id, documentId: docHits.documentId, page: docHits.page, term: docHits.term, kind: docHits.kind, snippet: docHits.snippet, weight: docHits.weight })
      .from(docHits)
      .innerJoin(documents, eq(docHits.documentId, documents.id))
      .where(eq(documents.projectId, id))
      .orderBy(desc(docHits.weight), asc(docHits.page)),
    db()
      .select({ e: extractions, filename: documents.filename })
      .from(extractions)
      .innerJoin(documents, eq(extractions.documentId, documents.id))
      .where(eq(documents.projectId, id))
      .orderBy(desc(extractions.createdAt)),
    db().select().from(quotes).where(eq(quotes.projectId, id)).orderBy(desc(quotes.createdAt)),
    db().select().from(pos).where(eq(pos.projectId, id)).orderBy(desc(pos.receivedAt)),
    db().select().from(engRequests).where(eq(engRequests.projectId, id)).orderBy(desc(engRequests.createdAt)),
    db().select().from(followups).where(eq(followups.projectId, id)).orderBy(desc(followups.dueAt)),
    db().select().from(production).where(eq(production.projectId, id)).orderBy(desc(production.updatedAt)).limit(1),
    db().select().from(activities).where(eq(activities.projectId, id)).orderBy(desc(activities.createdAt)).limit(200),
    db()
      .select({ id: contacts.id, name: contacts.name, title: contacts.title, email: contacts.email, phone: contacts.phone, role: contacts.role, relation: projectContacts.relation, org: organizations.name, orgType: organizations.type })
      .from(projectContacts)
      .innerJoin(contacts, eq(projectContacts.contactId, contacts.id))
      .leftJoin(organizations, eq(contacts.orgId, organizations.id))
      .where(eq(projectContacts.projectId, id)),
  ]);
  return { p, docs, hits, extractions: exs, quotes: qs, pos: ps, eng, followups: fus, production: prod[0] ?? null, activities: acts, contacts: ctcs };
}

export async function followupList(opts: { userId?: string; status?: "open" | "snoozed" | "sent" | "dismissed" } = {}) {
  return db()
    .select({ f: followups, projectName: projects.name, projectNumber: projects.number, stage: projects.stage })
    .from(followups)
    .innerJoin(projects, eq(followups.projectId, projects.id))
    .where(and(eq(followups.status, opts.status ?? "open"), opts.userId ? eq(followups.assignee, opts.userId) : sql`true`))
    .orderBy(asc(followups.dueAt));
}

export async function engineeringQueue() {
  return db()
    .select({ r: engRequests, projectName: projects.name, projectNumber: projects.number, stage: projects.stage, bidDate: projects.bidDate })
    .from(engRequests)
    .innerJoin(projects, eq(engRequests.projectId, projects.id))
    .where(inArray(engRequests.status, ["open", "in_progress"]))
    .orderBy(sql`${engRequests.due} ASC NULLS LAST`);
}

export async function recentlyDoneEngineering() {
  return db()
    .select({ r: engRequests, projectName: projects.name })
    .from(engRequests)
    .innerJoin(projects, eq(engRequests.projectId, projects.id))
    .where(eq(engRequests.status, "done"))
    .orderBy(desc(engRequests.completedAt))
    .limit(10);
}

export async function forecastInputs() {
  const rows = await db().select().from(projects).where(sql`${projects.stage} NOT IN ('LOST','DISMISSED')`);
  const qs = await db().select({ projectId: quotes.projectId, sentAt: quotes.sentAt }).from(quotes).orderBy(desc(quotes.sentAt));
  const lastQuote = new Map<string, Date | null>();
  for (const q of qs) if (!lastQuote.has(q.projectId)) lastQuote.set(q.projectId, q.sentAt);
  const probs = await getSettingValue<Partial<Record<Stage, number>>>("stage_probabilities", DEFAULT_STAGE_PROBABILITY);
  return { rows, lastQuote, probs };
}

export async function notificationsFor(userId: string) {
  return db().select().from(notifications).where(eq(notifications.userId, userId)).orderBy(desc(notifications.createdAt)).limit(30);
}

export async function settingsData() {
  const [kw, crit, runs, sync, llm, stageSla, stageProb, territories, templates] = await Promise.all([
    db().select().from(keywordRules).orderBy(desc(keywordRules.weight), asc(keywordRules.term)),
    db().select().from(criteria).orderBy(desc(criteria.version)),
    db().select().from(integrationRuns).orderBy(desc(integrationRuns.startedAt)).limit(40),
    db().select().from(syncQueue).orderBy(desc(syncQueue.createdAt)).limit(50),
    db().select().from(llmCalls).orderBy(desc(llmCalls.createdAt)).limit(20),
    getSettingValue("stage_sla_days", DEFAULT_STAGE_SLA_DAYS),
    getSettingValue("stage_probabilities", DEFAULT_STAGE_PROBABILITY),
    getSettingValue<Array<{ name: string; states: string[]; ownerId: string | null }>>("territories", []),
    getSettingValue<Record<string, string>>("email_templates", {}),
  ]);
  return { kw, crit, runs, sync, llm, stageSla, stageProb, territories, templates };
}

export async function searchAll(q: string) {
  if (!q.trim()) return { projects: [], contacts: [], orgs: [] };
  const like = `%${q.trim()}%`;
  const [ps, cs, os] = await Promise.all([
    db()
      .select({ id: projects.id, name: projects.name, number: projects.number, city: projects.city, state: projects.state, stage: projects.stage })
      .from(projects)
      .where(or(ilike(projects.name, like), ilike(projects.number, like), ilike(projects.city, like), sql`similarity(${projects.name}, ${q}) > 0.25`))
      .orderBy(sql`similarity(${projects.name}, ${q}) DESC`)
      .limit(8),
    db().select({ id: contacts.id, name: contacts.name, email: contacts.email }).from(contacts).where(or(ilike(contacts.name, like), ilike(contacts.email, like))).limit(5),
    db().select({ id: organizations.id, name: organizations.name, type: organizations.type }).from(organizations).where(ilike(organizations.name, like)).limit(5),
  ]);
  return { projects: ps, contacts: cs, orgs: os };
}

export { STAGES, isNull, ne };
