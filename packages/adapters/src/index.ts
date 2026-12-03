import path from "node:path";
import { existsSync } from "node:fs";
import type { LLMProvider } from "./llm/interface";
import { createDeterministicLlm } from "./llm/mock";
import { createLiveLlm } from "./llm/live";
import type { DocIntel } from "./docintel/interface";
import { createLocalDocIntel } from "./docintel/local";
import { createServiceDocIntel } from "./docintel/service";
import type { FileStore } from "./filestore/interface";
import { createDbFileStore } from "./filestore/db";
import { createLocalFileStore } from "./filestore/local";
import { createSharePointFileStore } from "./filestore/sharepoint";
import type { MailAdapter } from "./mail/interface";
import { createMockMail } from "./mail/mock";
import { createGraphMail } from "./mail/live";
import type { TeamsAdapter } from "./teams/interface";
import { createMockTeams } from "./teams/mock";
import { createWebhookTeams } from "./teams/live";
import type { SalesforceAdapter } from "./salesforce/interface";
import { createMockSalesforce } from "./salesforce/mock";
import { createReportSalesforce } from "./salesforce/report";
import { createLiveSalesforce } from "./salesforce/live";
import type { ConstructConnectAdapter } from "./constructconnect/interface";
import { createMockConstructConnect } from "./constructconnect/mock";
import { createEmailConstructConnect } from "./constructconnect/email";
import { createLiveConstructConnect } from "./constructconnect/live";

export * from "./llm/interface";
export * from "./llm/templates";
export * from "./docintel/interface";
export * from "./filestore/interface";
export * from "./mail/interface";
export * from "./teams/interface";
export * from "./salesforce/interface";
export * from "./constructconnect/interface";
export * from "./website";
export { parseCsv, rowsToOpportunities } from "./salesforce/report";
export { parseAlertEmail } from "./constructconnect/email";
export { PLAN_FIXTURES, FEED_FIXTURES, renderPlanPdf, type PlanFixture } from "./fixtures/plans";

export interface Adapters {
  llm: LLMProvider;
  docIntel: DocIntel;
  files: FileStore;
  mail: MailAdapter;
  teams: TeamsAdapter;
  salesforce: SalesforceAdapter;
  constructConnect: ConstructConnectAdapter;
}

export interface AdapterStatus {
  key: string;
  label: string;
  mode: string;
  options: string[];
  configured: boolean;
  missing: string[];
  envFlag: string;
}

const env = (k: string) => process.env[k]?.trim() || undefined;

/** Repo root resolved from this file so web/worker agree on the storage dir regardless of cwd. */
export function storageRoot(): string {
  const configured = env("STORAGE_DIR");
  if (configured) return path.resolve(repoRoot(), configured);
  return path.join(repoRoot(), "storage");
}

/** Walk up from cwd to the monorepo root (pnpm-workspace.yaml). */
export function repoRoot(): string {
  let dir = process.cwd();
  for (let i = 0; i < 6; i++) {
    if (existsSync(path.join(dir, "pnpm-workspace.yaml"))) return dir;
    const up = path.dirname(dir);
    if (up === dir) break;
    dir = up;
  }
  return process.cwd();
}

function graphCfg() {
  return { tenantId: env("GRAPH_TENANT_ID") ?? "", clientId: env("GRAPH_CLIENT_ID") ?? "", clientSecret: env("GRAPH_CLIENT_SECRET") ?? "" };
}

function requireEnv(keys: string[]): string[] {
  return keys.filter((k) => !env(k));
}

export function adapterStatus(): AdapterStatus[] {
  const llm = env("LLM_MODE") ?? "mock";
  const cc = env("ADAPTER_CONSTRUCTCONNECT") ?? "mock";
  const sf = env("ADAPTER_SALESFORCE") ?? "mock";
  const graph = env("ADAPTER_GRAPH") ?? "mock";
  const fs = env("ADAPTER_FILESTORE") ?? "local";
  const di = env("DOC_INTEL_URL") ? "service" : "local";
  const graphKeys = ["GRAPH_TENANT_ID", "GRAPH_CLIENT_ID", "GRAPH_CLIENT_SECRET", "GRAPH_MAILBOX"];
  const rows: Array<Omit<AdapterStatus, "configured">> = [
    { key: "llm", label: "LLM (Anthropic)", mode: llm, options: ["mock", "live", "off"], envFlag: "LLM_MODE", missing: llm === "live" ? requireEnv(["ANTHROPIC_API_KEY"]) : [] },
    { key: "docintel", label: "Doc Intel (PDF/OCR)", mode: di, options: ["local", "service"], envFlag: "DOC_INTEL_URL", missing: [] },
    { key: "constructconnect", label: "ConstructConnect", mode: cc, options: ["mock", "email", "live"], envFlag: "ADAPTER_CONSTRUCTCONNECT", missing: cc === "live" ? requireEnv(["CONSTRUCTCONNECT_API_URL", "CONSTRUCTCONNECT_API_KEY"]) : cc === "email" && graph === "live" ? requireEnv(graphKeys) : [] },
    { key: "salesforce", label: "Salesforce", mode: sf, options: ["mock", "report", "live"], envFlag: "ADAPTER_SALESFORCE", missing: sf === "live" ? requireEnv(["SF_LOGIN_URL", "SF_CLIENT_ID", "SF_USERNAME", "SF_PRIVATE_KEY_PATH"]) : [] },
    { key: "mail", label: "Microsoft 365 Mail", mode: graph, options: ["mock", "live"], envFlag: "ADAPTER_GRAPH", missing: graph === "live" ? requireEnv(graphKeys) : [] },
    { key: "teams", label: "Microsoft Teams", mode: env("TEAMS_WEBHOOK_URL") ? "live" : "mock", options: ["mock", "live"], envFlag: "TEAMS_WEBHOOK_URL", missing: [] },
    { key: "filestore", label: "SharePoint files", mode: fs, options: ["local", "db", "sharepoint"], envFlag: "ADAPTER_FILESTORE", missing: fs === "sharepoint" ? requireEnv([...graphKeys.slice(0, 3), "SHAREPOINT_SITE_ID", "SHAREPOINT_DRIVE_ID"]) : [] },
    { key: "website", label: "Website inquiry webhook", mode: env("WEBSITE_WEBHOOK_SECRET") ? "live" : "disabled", options: ["disabled", "live"], envFlag: "WEBSITE_WEBHOOK_SECRET", missing: [] },
  ];
  return rows.map((r) => ({ ...r, configured: r.missing.length === 0 }));
}

let cached: Adapters | null = null;

/** Build adapters from env flags. Real adapters switch on with a flag + credentials only. */
export function getAdapters(log: (m: string) => void = () => {}): Adapters {
  if (cached) return cached;
  const root = storageRoot();

  const llmMode = env("LLM_MODE") ?? "mock";
  const llm =
    llmMode === "live" ? createLiveLlm({ apiKey: env("ANTHROPIC_API_KEY") }) : createDeterministicLlm(llmMode === "off" ? "off" : "mock");

  const docIntel = env("DOC_INTEL_URL") ? createServiceDocIntel(env("DOC_INTEL_URL")!) : createLocalDocIntel();

  const fsMode = env("ADAPTER_FILESTORE") ?? "local";
  const files =
    fsMode === "db"
      ? createDbFileStore(env("DATABASE_URL") ?? "postgres://groundwork:groundwork@localhost:5432/groundwork")
      : fsMode === "sharepoint"
      ? createSharePointFileStore({ ...graphCfg(), siteId: env("SHAREPOINT_SITE_ID") ?? "", driveId: env("SHAREPOINT_DRIVE_ID") ?? "" })
      : createLocalFileStore(root);

  const mail = env("ADAPTER_GRAPH") === "live" ? createGraphMail({ ...graphCfg(), mailbox: env("GRAPH_MAILBOX") ?? "" }) : createMockMail(root);
  const teams = env("TEAMS_WEBHOOK_URL") ? createWebhookTeams(env("TEAMS_WEBHOOK_URL")!) : createMockTeams(log);

  const sfMode = env("ADAPTER_SALESFORCE") ?? "mock";
  const salesforce =
    sfMode === "live"
      ? createLiveSalesforce({
          loginUrl: env("SF_LOGIN_URL") ?? "https://login.salesforce.com",
          clientId: env("SF_CLIENT_ID") ?? "",
          username: env("SF_USERNAME") ?? "",
          privateKeyPath: env("SF_PRIVATE_KEY_PATH") ?? "",
          engineeringQueueId: env("SF_ENGINEERING_QUEUE_ID"),
        })
      : sfMode === "report"
        ? createReportSalesforce(env("SF_REPORT_DIR") ?? path.join(root, "salesforce-reports"))
        : createMockSalesforce();

  const ccMode = env("ADAPTER_CONSTRUCTCONNECT") ?? "mock";
  const constructConnect =
    ccMode === "live"
      ? createLiveConstructConnect({ baseUrl: env("CONSTRUCTCONNECT_API_URL"), apiKey: env("CONSTRUCTCONNECT_API_KEY") })
      : ccMode === "email"
        ? createEmailConstructConnect(mail)
        : createMockConstructConnect();

  cached = { llm, docIntel, files, mail, teams, salesforce, constructConnect };
  return cached;
}

/** Tests only. */
export function resetAdapters() {
  cached = null;
}
