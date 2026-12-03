import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  documents,
  documentPages,
  docHits,
  extractions,
  keywordRules,
  llmCalls,
  projects,
  contacts,
  organizations,
  projectContacts,
  activities,
  eq,
  and,
  desc,
  sql,
  type Extraction,
} from "@gw/db";
import { scanPages, topPages, projectFolderName, DOC_KIND_FOLDER, PROJECT_SUBFOLDERS, type PlanExtraction } from "@gw/core";
import { storageRoot, type LlmMeta, LlmRefusalError, WebsiteInquirySchema, type WebsiteInquiry } from "@gw/adapters";
import { audit, notify, UserError, withRun, type Ctx } from "./context";
import { createProject, rescore } from "./projects";
import { enqueue, JOBS } from "./jobs";

type DocKind = (typeof documents.$inferInsert)["kind"];

export async function logLlmCall(ctx: Ctx, purpose: string, meta: Partial<LlmMeta> & { model: string; promptVersion: string; mode: string }, ok: boolean, entity?: { entity: string; id: string }, error?: string) {
  await ctx.db.insert(llmCalls).values({
    purpose,
    model: meta.model,
    promptVersion: meta.promptVersion,
    mode: meta.mode,
    inputChars: meta.inputChars ?? null,
    inputTokens: meta.inputTokens ?? null,
    outputTokens: meta.outputTokens ?? null,
    stopReason: meta.stopReason ?? null,
    ok,
    error: error ?? null,
    entity: entity?.entity ?? null,
    entityId: entity?.id ?? null,
  });
}

/** Store a file in the project's folder and create the document row. Plans/specs get scanned. */
export async function addDocument(ctx: Ctx, projectId: string, file: { filename: string; bytes: Uint8Array; kind: DocKind; mime?: string }) {
  const p = await ctx.db.query.projects.findFirst({ where: eq(projects.id, projectId) });
  if (!p) throw new UserError("Project not found");
  const folder = projectFolderName(p);
  const sub = DOC_KIND_FOLDER[file.kind ?? "other"] ?? PROJECT_SUBFOLDERS[8];
  const stored = await ctx.adapters.files.put(folder, sub, file.filename, file.bytes, file.mime ?? "application/pdf");
  const checksum = createHash("sha256").update(file.bytes).digest("hex");
  const existing = await ctx.db.query.documents.findFirst({ where: and(eq(documents.projectId, projectId), eq(documents.checksum, checksum)) });
  if (existing) return { document: existing, duplicate: true };
  const [doc] = await ctx.db
    .insert(documents)
    .values({ projectId, kind: file.kind, filename: file.filename, fileRef: stored.ref, mime: file.mime ?? "application/pdf", sizeBytes: file.bytes.byteLength, checksum, uploadedBy: ctx.actor.id })
    .returning();
  await ctx.db.insert(activities).values({ projectId, actorId: ctx.actor.id, kind: "document", note: `Added ${file.kind}: ${file.filename}` });
  await audit(ctx, "document.create", "document", doc!.id, { projectId, filename: file.filename, kind: file.kind });
  if (file.kind === "plans" || file.kind === "specs" || file.kind === "addendum") await enqueue(JOBS.scanDocument, { documentId: doc!.id });
  return { document: doc!, duplicate: false };
}

/** Doc Intel worker: text/OCR → page index → keyword hits → LLM extraction (top-N pages only) → rules. */
export async function scanDocument(ctx: Ctx, documentId: string) {
  const doc = await ctx.db.query.documents.findFirst({ where: eq(documents.id, documentId) });
  if (!doc) throw new Error(`Document ${documentId} not found`);
  const project = (await ctx.db.query.projects.findFirst({ where: eq(projects.id, doc.projectId) }))!;

  // 1. Text extraction (OCR fallback lives in the Python service)
  let filePath = ctx.adapters.files.localPath(doc.fileRef);
  if (!filePath) {
    const tmp = path.join(storageRoot(), "tmp");
    await mkdir(tmp, { recursive: true });
    filePath = path.join(tmp, `${doc.id}.pdf`);
    await writeFile(filePath, await ctx.adapters.files.get(doc.fileRef));
  }
  let text;
  try {
    text = await ctx.adapters.docIntel.extractText({ path: filePath, filename: doc.filename });
  } catch (e) {
    await ctx.db.update(documents).set({ textStatus: "failed" }).where(eq(documents.id, documentId));
    throw e;
  }
  const anyOcr = text.pages.some((p) => p.ocr);
  await ctx.db.delete(documentPages).where(eq(documentPages.documentId, documentId));
  for (let i = 0; i < text.pages.length; i += 200) {
    const chunk = text.pages.slice(i, i + 200);
    await ctx.db.insert(documentPages).values(chunk.map((p) => ({ documentId, page: p.page, text: p.text.replace(/\u0000/g, ""), ocr: p.ocr })));
  }
  await ctx.db.update(documents).set({ pages: text.pageCount, textStatus: anyOcr ? "ocr" : "done" }).where(eq(documents.id, documentId));

  // 2. Deterministic keyword pass with the client's weighted list
  const rules = (await ctx.db.select().from(keywordRules).where(eq(keywordRules.active, true))).map((r) => ({ ...r, category: r.category }));
  const ordered = [...text.pages].sort((a, b) => a.page - b.page);
  const pageTexts: string[] = [];
  for (const p of ordered) pageTexts[p.page - 1] = p.text;
  const hits = scanPages(Array.from(pageTexts, (t) => t ?? ""), rules);
  await ctx.db.delete(docHits).where(eq(docHits.documentId, documentId));
  for (let i = 0; i < hits.length; i += 500) {
    await ctx.db.insert(docHits).values(
      hits.slice(i, i + 500).map((h) => ({ documentId, page: h.page, keywordRuleId: h.ruleId || null, term: h.term, kind: h.kind, snippet: h.snippet, weight: h.weight })),
    );
  }

  // 3. Top-N pages (plus the first 3 — title sheet / advertisement) → LLM structured extraction
  const top = topPages(hits, 8);
  const selected = [...new Set([1, 2, 3, ...top])].filter((n) => n <= text.pageCount).sort((a, b) => a - b);
  const pagesForLlm = selected.map((n) => ({ page: n, text: (pageTexts[n - 1] ?? "").slice(0, 12_000) }));
  let extraction: Extraction | null = null;
  try {
    const { output, meta } = await ctx.adapters.llm.extractPlan({ projectName: project.name, pages: pagesForLlm });
    await logLlmCall(ctx, "extract_plan", meta, true, { entity: "document", id: documentId });
    const [row] = await ctx.db
      .insert(extractions)
      .values({ documentId, model: meta.model, promptVersion: meta.promptVersion, output, confidence: output.confidence, status: "draft" })
      .returning();
    extraction = row ?? null;
    await applyDraftExtraction(ctx, project.id, output);
  } catch (e) {
    const refusal = e instanceof LlmRefusalError;
    await logLlmCall(ctx, "extract_plan", { model: process.env.LLM_MODEL ?? "claude-opus-5-5", promptVersion: "extract", mode: ctx.adapters.llm.mode }, false, { entity: "document", id: documentId }, (e as Error).message);
    ctx.log(refusal ? "LLM declined extraction; keyword scoring only" : "LLM extraction failed; keyword scoring only", { documentId, error: (e as Error).message });
  }

  await ctx.db.insert(activities).values({
    projectId: project.id,
    actorId: null,
    kind: "scan",
    note: `Scanned ${doc.filename}: ${text.pageCount} pages, ${hits.length} keyword hits${extraction ? `, extraction drafted (${extraction.model})` : ""}`,
  });
  await audit(ctx, "document.scan", "document", documentId, { pages: text.pageCount, hits: hits.length, engine: text.engine });
  const scored = await rescore(ctx, project.id);

  const fresh = await ctx.db.query.projects.findFirst({ where: eq(projects.id, project.id) });
  if (fresh?.assignedTo && scored?.qualification.qualified) {
    await notify(ctx, [fresh.assignedTo], {
      kind: "radar",
      title: `New qualified opportunity: ${project.name}`,
      body: `Score ${scored.score.score} · ${scored.qualification.reasons[0] ?? ""}`,
      href: `/projects/${project.id}?tab=evidence`,
    });
  }
  return { pages: text.pageCount, hits: hits.length, extractionId: extraction?.id ?? null };
}

/**
 * Draft values only fill EMPTY project fields so the opportunity can be scored right away.
 * Reviewed (accepted) values always win — see reviewExtraction().
 */
async function applyDraftExtraction(ctx: Ctx, projectId: string, out: PlanExtraction) {
  const p = (await ctx.db.query.projects.findFirst({ where: eq(projects.id, projectId) }))!;
  const patch: Partial<typeof projects.$inferInsert> = {};
  if (p.specStatus === "unknown" && out.spec_status !== "unknown") patch.specStatus = out.spec_status;
  if (p.estSqFt == null && out.est_sq_ft != null) patch.estSqFt = Math.round(out.est_sq_ft);
  if (!p.bidDate && out.bid_date) patch.bidDate = out.bid_date;
  if (!p.productTypes?.length && out.product_types.length) patch.productTypes = out.product_types;
  if (!p.applications?.length && out.applications.length) patch.applications = out.applications;
  if (Object.keys(patch).length) await ctx.db.update(projects).set(patch).where(eq(projects.id, projectId));
}

export type FieldDecision = "accept" | "edit" | "reject";
export const REVIEW_FIELDS = ["spec_status", "product_types", "est_sq_ft", "bid_date", "applications", "engineer_of_record"] as const;
export type ReviewField = (typeof REVIEW_FIELDS)[number];

/** Human checkpoint: field-by-field accept / edit / reject. Accepted values become the project's facts. */
export async function reviewExtraction(
  ctx: Ctx,
  extractionId: string,
  decisions: Partial<Record<ReviewField, { decision: FieldDecision; value?: unknown }>>,
) {
  const ex = await ctx.db.query.extractions.findFirst({ where: eq(extractions.id, extractionId) });
  if (!ex) throw new UserError("Extraction not found");
  const doc = (await ctx.db.query.documents.findFirst({ where: eq(documents.id, ex.documentId) }))!;
  const out = ex.output as PlanExtraction;
  const reviewed: Partial<PlanExtraction> = {};
  const patch: Partial<typeof projects.$inferInsert> = {};

  for (const f of REVIEW_FIELDS) {
    const d = decisions[f];
    if (!d || d.decision === "reject") continue;
    const value = (d.decision === "edit" ? d.value : out[f]) as never;
    (reviewed as Record<string, unknown>)[f] = value;
    if (f === "spec_status") patch.specStatus = value;
    if (f === "product_types") patch.productTypes = value;
    if (f === "applications") patch.applications = value;
    if (f === "est_sq_ft") patch.estSqFt = value == null ? null : Math.round(Number(value));
    if (f === "bid_date") patch.bidDate = value || null;
  }

  const anyAccepted = Object.values(decisions).some((d) => d && d.decision !== "reject");
  await ctx.db
    .update(extractions)
    .set({ reviewed, fieldDecisions: decisions as object, status: anyAccepted ? "accepted" : "rejected", reviewedBy: ctx.actor.id, reviewedAt: ctx.now() })
    .where(eq(extractions.id, extractionId));
  if (Object.keys(patch).length) await ctx.db.update(projects).set({ ...patch, updatedAt: ctx.now() }).where(eq(projects.id, doc.projectId));

  // Engineer-of-record capture → organization + contact, linked to the project. [C] "specifying engineers don't know them"
  const eor = reviewed.engineer_of_record;
  if (eor && (eor.firm || eor.name)) {
    let orgId: string | null = null;
    if (eor.firm) {
      const existing = await ctx.db.query.organizations.findFirst({ where: sql`similarity(${organizations.name}, ${eor.firm}) > 0.6` });
      orgId = existing?.id ?? (await ctx.db.insert(organizations).values({ name: eor.firm, type: "engineer" }).returning())[0]!.id;
    }
    const existingContact = eor.email ? await ctx.db.query.contacts.findFirst({ where: eq(contacts.email, eor.email) }) : null;
    const contactId =
      existingContact?.id ??
      (await ctx.db.insert(contacts).values({ orgId, name: eor.name || eor.firm, email: eor.email || null, phone: eor.phone || null, role: "engineer_of_record", source: "plan_extraction" }).returning())[0]!.id;
    await ctx.db.insert(projectContacts).values({ projectId: doc.projectId, contactId, relation: "eor" }).onConflictDoNothing();
  }

  await ctx.db.insert(activities).values({ projectId: doc.projectId, actorId: ctx.actor.id, kind: "review", note: `Extraction reviewed: ${Object.entries(decisions).map(([k, v]) => `${k} ${v?.decision}`).join(", ")}` });
  await audit(ctx, "extraction.review", "extraction", extractionId, decisions);
  return rescore(ctx, doc.projectId);
}

/** ConstructConnect poll: normalize → dedupe → project + documents → scan. */
export async function ingestConstructConnect(ctx: Ctx, since?: Date) {
  const cc = ctx.adapters.constructConnect;
  return withRun(ctx, "constructconnect", cc.mode, "in", async (counts) => {
    const list = await cc.listNewProjects(since ?? new Date(ctx.now().getTime() - 7 * 86_400_000));
    counts.listed = list.length;
    counts.created = 0;
    counts.duplicates = 0;
    counts.documents = 0;
    for (const item of list) {
      const { project, duplicate } = await createProject(ctx, {
        name: item.name,
        source: "constructconnect",
        sourceRef: item.sourceRef,
        url: item.url ?? null,
        city: item.city ?? null,
        state: item.state ?? null,
        ownerAgency: item.ownerAgency ?? null,
        bidDate: item.bidDate ?? null,
        designStage: item.designStage ?? null,
        description: item.description ?? null,
      });
      if (duplicate) {
        counts.duplicates++;
        continue;
      }
      counts.created++;
      const docs = await cc.listDocuments(item.sourceRef);
      for (const d of docs) {
        const bytes = await cc.downloadDocument(d.ref);
        await addDocument(ctx, project.id, { filename: d.filename, bytes, kind: d.kind });
        counts.documents++;
      }
      if (!docs.length) await rescore(ctx, project.id);
    }
    return counts;
  });
}

export async function ingestWebsiteInquiry(ctx: Ctx, payload: unknown) {
  const inq: WebsiteInquiry = WebsiteInquirySchema.parse(payload);
  const { project, duplicate } = await createProject(ctx, {
    name: inq.projectName || `Website inquiry — ${inq.company ?? inq.name}`,
    source: "website",
    city: inq.city ?? null,
    state: inq.state?.toUpperCase() ?? null,
    bidDate: inq.bidDate ?? null,
    estSqFt: inq.estSqFt ?? null,
    description: inq.message,
  });
  const org = inq.company ? (await ctx.db.insert(organizations).values({ name: inq.company, type: "contractor" }).returning())[0] : null;
  const [contact] = await ctx.db.insert(contacts).values({ orgId: org?.id ?? null, name: inq.name, email: inq.email, phone: inq.phone ?? null, role: "buyer", source: "website" }).returning();
  await ctx.db.insert(projectContacts).values({ projectId: project.id, contactId: contact!.id, relation: "gc" }).onConflictDoNothing();
  await ctx.db.insert(activities).values({ projectId: project.id, actorId: null, kind: "customer_contact", note: `Website inquiry from ${inq.name} <${inq.email}>: ${inq.message.slice(0, 300)}` });
  await ctx.db.update(projects).set({ lastCustomerContactAt: ctx.now() }).where(eq(projects.id, project.id));
  await audit(ctx, "ingest.website", "project", project.id, { email: inq.email, duplicate });
  await rescore(ctx, project.id);
  return { projectId: project.id, duplicate };
}

export async function latestExtractionForProject(ctx: Ctx, projectId: string) {
  const [row] = await ctx.db
    .select({ e: extractions })
    .from(extractions)
    .innerJoin(documents, eq(extractions.documentId, documents.id))
    .where(eq(documents.projectId, projectId))
    .orderBy(desc(extractions.createdAt))
    .limit(1);
  return row?.e ?? null;
}
