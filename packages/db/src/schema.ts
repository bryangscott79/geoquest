import {
  customType,
  pgTable,
  pgEnum,
  text,
  integer,
  doublePrecision,
  numeric,
  boolean,
  timestamp,
  date,
  jsonb,
  uuid,
  primaryKey,
  index,
  uniqueIndex,
  real,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { STAGES, SPEC_STATUSES } from "@gw/core";

const id = () => uuid("id").primaryKey().defaultRandom();
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () => timestamp("updated_at", { withTimezone: true }).notNull().defaultNow();
/** Money stored as numeric, read as number. */
const usd = (name: string) => numeric(name, { precision: 14, scale: 2, mode: "number" });

export const userRole = pgEnum("user_role", ["admin", "sales", "engineering", "leadership", "plant_viewer"]);
export const orgType = pgEnum("org_type", ["engineer", "contractor", "owner", "agency", "distributor", "competitor"]);
export const contactRole = pgEnum("contact_role", ["engineer_of_record", "estimator", "pm", "buyer", "other"]);
export const projectSource = pgEnum("project_source", ["constructconnect", "website", "gov", "manual", "outreach"]);
export const stageEnum = pgEnum("stage", STAGES);
export const specStatus = pgEnum("spec_status", SPEC_STATUSES);
export const projectRelation = pgEnum("project_relation", ["eor", "gc", "sub", "owner"]);
export const docKind = pgEnum("doc_kind", ["plans", "specs", "addendum", "takeoff", "quote", "po", "shop_drawing", "pds", "other"]);
export const textStatus = pgEnum("text_status", ["pending", "done", "ocr", "failed"]);
export const extractionStatus = pgEnum("extraction_status", ["draft", "accepted", "rejected"]);
export const keywordKind = pgEnum("keyword_kind", ["include", "exclude", "competitor", "product"]);
export const engRequestType = pgEnum("eng_request_type", ["takeoff", "drawings", "info", "calc"]);
export const engRequestStatus = pgEnum("eng_request_status", ["open", "in_progress", "done", "cancelled"]);
export const followupTarget = pgEnum("followup_target", ["customer", "internal"]);
export const followupStatus = pgEnum("followup_status", ["open", "sent", "snoozed", "dismissed"]);
export const channel = pgEnum("channel", ["email", "teams"]);
export const productionStatus = pgEnum("production_status", ["queued", "in_progress", "pct", "ready", "shipped", "delayed"]);
export const direction = pgEnum("direction", ["in", "out"]);
export const runStatus = pgEnum("run_status", ["running", "ok", "error"]);
export const syncStatus = pgEnum("sync_status", ["pending", "approved", "sent", "failed", "rejected"]);

export const users = pgTable("users", {
  id: id(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  role: userRole("role").notNull().default("sales"),
  territory: text("territory"),
  title: text("title"),
  active: boolean("active").notNull().default(true),
  createdAt: createdAt(),
});

export const organizations = pgTable(
  "organizations",
  {
    id: id(),
    name: text("name").notNull(),
    type: orgType("type").notNull(),
    website: text("website"),
    region: text("region"),
    sfAccountId: text("sf_account_id"),
    createdAt: createdAt(),
  },
  (t) => [index("organizations_name_trgm").using("gin", sql`${t.name} gin_trgm_ops`)],
);

export const contacts = pgTable("contacts", {
  id: id(),
  orgId: uuid("org_id").references(() => organizations.id, { onDelete: "set null" }),
  name: text("name").notNull(),
  title: text("title"),
  email: text("email"),
  phone: text("phone"),
  role: contactRole("role").notNull().default("other"),
  source: text("source"),
  sfContactId: text("sf_contact_id"),
  createdAt: createdAt(),
});

export const projects = pgTable(
  "projects",
  {
    id: id(),
    number: text("number").notNull().unique(),
    name: text("name").notNull(),
    source: projectSource("source").notNull().default("manual"),
    sourceRef: text("source_ref"),
    url: text("url"),
    city: text("city"),
    state: text("state"),
    country: text("country").notNull().default("US"),
    lat: doublePrecision("lat"),
    lng: doublePrecision("lng"),
    ownerAgency: text("owner_agency"),
    bidDate: date("bid_date", { mode: "string" }),
    designStage: text("design_stage"),
    specStatus: specStatus("spec_status").notNull().default("unknown"),
    productTypes: text("product_types").array().notNull().default(sql`'{}'::text[]`),
    applications: text("applications").array().notNull().default(sql`'{}'::text[]`),
    estSqFt: integer("est_sq_ft"),
    estValueUsd: usd("est_value_usd"),
    score: integer("score"),
    scoreBreakdown: jsonb("score_breakdown"),
    qualification: jsonb("qualification"),
    stage: stageEnum("stage").notNull().default("DISCOVERED"),
    stageEnteredAt: timestamp("stage_entered_at", { withTimezone: true }).notNull().defaultNow(),
    assignedTo: uuid("assigned_to").references(() => users.id, { onDelete: "set null" }),
    lastCustomerContactAt: timestamp("last_customer_contact_at", { withTimezone: true }),
    sfOpportunityId: text("sf_opportunity_id"),
    sharepointFolderUrl: text("sharepoint_folder_url"),
    dedupeKey: text("dedupe_key"),
    description: text("description"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("projects_stage_idx").on(t.stage),
    index("projects_bid_idx").on(t.bidDate),
    uniqueIndex("projects_dedupe_idx").on(t.dedupeKey),
    index("projects_name_trgm").using("gin", sql`${t.name} gin_trgm_ops`),
  ],
);

export const projectContacts = pgTable(
  "project_contacts",
  {
    projectId: uuid("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
    contactId: uuid("contact_id").notNull().references(() => contacts.id, { onDelete: "cascade" }),
    relation: projectRelation("relation").notNull(),
  },
  (t) => [primaryKey({ columns: [t.projectId, t.contactId, t.relation] })],
);

export const documents = pgTable(
  "documents",
  {
    id: id(),
    projectId: uuid("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
    kind: docKind("kind").notNull().default("other"),
    filename: text("filename").notNull(),
    fileRef: text("file_ref").notNull(),
    mime: text("mime").notNull().default("application/pdf"),
    sizeBytes: integer("size_bytes"),
    pages: integer("pages"),
    textStatus: textStatus("text_status").notNull().default("pending"),
    checksum: text("checksum"),
    uploadedBy: uuid("uploaded_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [index("documents_project_idx").on(t.projectId)],
);

export const documentPages = pgTable(
  "document_pages",
  {
    documentId: uuid("document_id").notNull().references(() => documents.id, { onDelete: "cascade" }),
    page: integer("page").notNull(),
    text: text("text").notNull(),
    ocr: boolean("ocr").notNull().default(false),
  },
  (t) => [primaryKey({ columns: [t.documentId, t.page] })],
);

export const keywordRules = pgTable("keyword_rules", {
  id: id(),
  term: text("term").notNull(),
  kind: keywordKind("kind").notNull(),
  weight: integer("weight").notNull().default(1),
  category: text("category"),
  active: boolean("active").notNull().default(true),
  createdAt: createdAt(),
});

export const docHits = pgTable(
  "doc_hits",
  {
    id: id(),
    documentId: uuid("document_id").notNull().references(() => documents.id, { onDelete: "cascade" }),
    page: integer("page").notNull(),
    keywordRuleId: uuid("keyword_rule_id").references(() => keywordRules.id, { onDelete: "set null" }),
    term: text("term").notNull(),
    kind: keywordKind("kind").notNull(),
    snippet: text("snippet").notNull(),
    weight: integer("weight").notNull(),
  },
  (t) => [index("doc_hits_doc_idx").on(t.documentId)],
);

export const extractions = pgTable("extractions", {
  id: id(),
  documentId: uuid("document_id").notNull().references(() => documents.id, { onDelete: "cascade" }),
  model: text("model").notNull(),
  promptVersion: text("prompt_version").notNull(),
  output: jsonb("output").notNull(),
  /** Reviewer edits applied field-by-field on top of `output`. */
  reviewed: jsonb("reviewed"),
  fieldDecisions: jsonb("field_decisions"),
  confidence: real("confidence"),
  status: extractionStatus("status").notNull().default("draft"),
  reviewedBy: uuid("reviewed_by").references(() => users.id, { onDelete: "set null" }),
  reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
  createdAt: createdAt(),
});

export const criteria = pgTable("criteria", {
  id: id(),
  name: text("name").notNull(),
  rule: jsonb("rule").notNull(),
  active: boolean("active").notNull().default(true),
  version: integer("version").notNull(),
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: createdAt(),
});

export const quotes = pgTable("quotes", {
  id: id(),
  projectId: uuid("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  number: text("number").notNull(),
  amountUsd: usd("amount_usd"),
  sqFt: integer("sq_ft"),
  productType: text("product_type"),
  sentAt: timestamp("sent_at", { withTimezone: true }),
  sentBy: uuid("sent_by").references(() => users.id, { onDelete: "set null" }),
  fileRef: text("file_ref"),
  sfQuoteId: text("sf_quote_id"),
  createdAt: createdAt(),
});

export const pos = pgTable("pos", {
  id: id(),
  projectId: uuid("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  poNumber: text("po_number").notNull(),
  billTo: jsonb("bill_to"),
  shipTo: jsonb("ship_to"),
  receivedAt: timestamp("received_at", { withTimezone: true }).notNull().defaultNow(),
  fileRef: text("file_ref"),
  createdAt: createdAt(),
});

export const engRequests = pgTable("eng_requests", {
  id: id(),
  projectId: uuid("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  type: engRequestType("type").notNull(),
  requestedBy: uuid("requested_by").references(() => users.id, { onDelete: "set null" }),
  assignee: uuid("assignee").references(() => users.id, { onDelete: "set null" }),
  due: timestamp("due", { withTimezone: true }),
  status: engRequestStatus("status").notNull().default("open"),
  note: text("note"),
  sfTaskId: text("sf_task_id"),
  createdAt: createdAt(),
  completedAt: timestamp("completed_at", { withTimezone: true }),
});

export const followups = pgTable(
  "followups",
  {
    id: id(),
    key: text("key").notNull(),
    projectId: uuid("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
    target: followupTarget("target").notNull(),
    assignee: uuid("assignee").references(() => users.id, { onDelete: "set null" }),
    dueAt: timestamp("due_at", { withTimezone: true }).notNull(),
    reason: text("reason").notNull(),
    summary: text("summary").notNull(),
    context: jsonb("context"),
    toEmail: text("to_email"),
    draftSubject: text("draft_subject"),
    draftBody: text("draft_body"),
    draftModel: text("draft_model"),
    status: followupStatus("status").notNull().default("open"),
    channel: channel("channel").notNull().default("email"),
    snoozedUntil: timestamp("snoozed_until", { withTimezone: true }),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    sentBy: uuid("sent_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("followups_key_idx").on(t.key), index("followups_status_idx").on(t.status)],
);

export const production = pgTable("production", {
  id: id(),
  projectId: uuid("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  estComplete: date("est_complete", { mode: "string" }),
  status: productionStatus("status").notNull().default("queued"),
  pct: integer("pct"),
  note: text("note"),
  updatedBy: uuid("updated_by").references(() => users.id, { onDelete: "set null" }),
  updatedAt: updatedAt(),
});

export const notifications = pgTable(
  "notifications",
  {
    id: id(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    title: text("title").notNull(),
    body: text("body"),
    href: text("href"),
    payload: jsonb("payload"),
    readAt: timestamp("read_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("notifications_user_idx").on(t.userId, t.readAt)],
);

export const activities = pgTable(
  "activities",
  {
    id: id(),
    projectId: uuid("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
    actorId: uuid("actor_id").references(() => users.id, { onDelete: "set null" }),
    kind: text("kind").notNull(),
    fromStage: stageEnum("from_stage"),
    toStage: stageEnum("to_stage"),
    note: text("note"),
    createdAt: createdAt(),
  },
  (t) => [index("activities_project_idx").on(t.projectId, t.createdAt)],
);

export const auditLog = pgTable(
  "audit_log",
  {
    id: id(),
    actor: text("actor").notNull(),
    action: text("action").notNull(),
    entity: text("entity").notNull(),
    entityId: text("entity_id"),
    diff: jsonb("diff"),
    ip: text("ip"),
    createdAt: createdAt(),
  },
  (t) => [index("audit_entity_idx").on(t.entity, t.entityId)],
);

export const integrationRuns = pgTable("integration_runs", {
  id: id(),
  adapter: text("adapter").notNull(),
  mode: text("mode").notNull(),
  direction: direction("direction").notNull(),
  startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
  finishedAt: timestamp("finished_at", { withTimezone: true }),
  status: runStatus("status").notNull().default("running"),
  counts: jsonb("counts"),
  error: text("error"),
});

/** Every LLM call, with model + prompt version (security review requirement). */
export const llmCalls = pgTable("llm_calls", {
  id: id(),
  purpose: text("purpose").notNull(),
  model: text("model").notNull(),
  promptVersion: text("prompt_version").notNull(),
  mode: text("mode").notNull(),
  inputChars: integer("input_chars"),
  inputTokens: integer("input_tokens"),
  outputTokens: integer("output_tokens"),
  stopReason: text("stop_reason"),
  ok: boolean("ok").notNull(),
  error: text("error"),
  entity: text("entity"),
  entityId: text("entity_id"),
  createdAt: createdAt(),
});

/** Outbound Salesforce changes a user must approve in Phase 1 ("sync queue"). */
export const syncQueue = pgTable("sync_queue", {
  id: id(),
  adapter: text("adapter").notNull(),
  operation: text("operation").notNull(),
  entity: text("entity").notNull(),
  entityId: text("entity_id").notNull(),
  payload: jsonb("payload").notNull(),
  status: syncStatus("status").notNull().default("pending"),
  approvedBy: uuid("approved_by").references(() => users.id, { onDelete: "set null" }),
  result: jsonb("result"),
  error: text("error"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/** Key/value settings: stage SLAs, probabilities, territories, templates, digest config. */
export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  updatedBy: uuid("updated_by").references(() => users.id, { onDelete: "set null" }),
  updatedAt: updatedAt(),
});

export type User = typeof users.$inferSelect;
export type Project = typeof projects.$inferSelect;
export type NewProject = typeof projects.$inferInsert;
export type Document = typeof documents.$inferSelect;
export type DocHit = typeof docHits.$inferSelect;
export type Extraction = typeof extractions.$inferSelect;
export type Quote = typeof quotes.$inferSelect;
export type Po = typeof pos.$inferSelect;
export type EngRequest = typeof engRequests.$inferSelect;
export type Followup = typeof followups.$inferSelect;
export type Activity = typeof activities.$inferSelect;
export type Contact = typeof contacts.$inferSelect;
export type Organization = typeof organizations.$inferSelect;
export type KeywordRuleRow = typeof keywordRules.$inferSelect;
export type Notification = typeof notifications.$inferSelect;
export type ProductionRow = typeof production.$inferSelect;
export type IntegrationRun = typeof integrationRuns.$inferSelect;
export type SyncQueueRow = typeof syncQueue.$inferSelect;

const bytea = customType<{ data: Buffer; driverData: Buffer }>({ dataType: () => "bytea" });

/** File bytes for ADAPTER_FILESTORE=db (serverless hosts with no persistent disk, e.g. Vercel). */
export const fileBlobs = pgTable("file_blobs", {
  ref: text("ref").primaryKey(),
  bytes: bytea("bytes").notNull(),
  mime: text("mime"),
  size: integer("size").notNull(),
  createdAt: createdAt(),
});
