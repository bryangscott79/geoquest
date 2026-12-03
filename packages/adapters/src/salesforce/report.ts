import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { NotSupportedInMode, type SalesforceAdapter, type SfOpportunity } from "./interface";

/**
 * Fallback when API access isn't approved: a scheduled Salesforce report is exported as CSV
 * (emailed or dropped into SF_REPORT_DIR) and ingested. Outbound changes stay in the
 * sync queue for a user to key in (or approve once API access lands).
 *
 * Expected columns (header names, case-insensitive): Opportunity ID, Opportunity Name,
 * Stage, Close Date, Amount, Account Name, Groundwork ID, Product Type, Square Feet, Last Modified Date
 */
export function parseCsv(text: string): Array<Record<string, string>> {
  const rows: string[][] = [];
  let row: string[] = [];
  let cur = "";
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cur += '"'; i++; }
      else if (c === '"') q = false;
      else cur += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(cur); cur = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cur); cur = "";
      if (row.some((x) => x.trim() !== "")) rows.push(row);
      row = [];
    } else cur += c;
  }
  if (cur || row.length) { row.push(cur); if (row.some((x) => x.trim() !== "")) rows.push(row); }
  const [head, ...body] = rows;
  if (!head) return [];
  const keys = head.map((h) => h.trim().toLowerCase());
  return body.map((r) => Object.fromEntries(keys.map((k, i) => [k, (r[i] ?? "").trim()])));
}

export function rowsToOpportunities(rows: Array<Record<string, string>>): Array<SfOpportunity & { lastModified?: string }> {
  return rows
    .filter((r) => r["opportunity name"])
    .map((r) => ({
      id: r["opportunity id"] || undefined,
      name: r["opportunity name"]!,
      stageName: r["stage"] ?? "",
      closeDate: r["close date"] ?? "",
      amount: r["amount"] ? Number(r["amount"].replace(/[$,]/g, "")) : null,
      groundworkId: r["groundwork id"] || undefined,
      productType: r["product type"] || null,
      sqFt: r["square feet"] ? Number(r["square feet"].replace(/,/g, "")) : null,
      lastModified: r["last modified date"] || undefined,
    }));
}

export function createReportSalesforce(reportDir: string): SalesforceAdapter {
  const no = (op: string) => async () => { throw new NotSupportedInMode(op, "report"); };
  return {
    mode: "report",
    upsertAccount: no("upsertAccount"),
    upsertContact: no("upsertContact"),
    upsertOpportunity: no("upsertOpportunity"),
    createTask: no("createTask"),
    logQuote: no("logQuote"),
    async pullOpportunities(since) {
      let files: string[] = [];
      try { files = (await readdir(reportDir)).filter((f) => f.toLowerCase().endsWith(".csv")); } catch { return []; }
      const out: SfOpportunity[] = [];
      for (const f of files) {
        const opps = rowsToOpportunities(parseCsv(await readFile(path.join(reportDir, f), "utf8")));
        out.push(...opps.filter((o) => !o.lastModified || new Date(o.lastModified) >= since));
      }
      return out;
    },
  };
}
