import { randomUUID } from "node:crypto";
import type { SalesforceAdapter, SfOpportunity } from "./interface";

/** In-memory Salesforce for dev/test. IDs look like SF IDs so the UI renders realistically. */
export function createMockSalesforce(): SalesforceAdapter {
  const sfId = (prefix: string) => `${prefix}${randomUUID().replace(/-/g, "").slice(0, 15)}`;
  const opps = new Map<string, SfOpportunity & { updatedAt: Date }>();
  return {
    mode: "mock",
    async upsertAccount() { return { id: sfId("001") }; },
    async upsertContact() { return { id: sfId("003") }; },
    async upsertOpportunity(o) {
      const id = o.id ?? sfId("006");
      opps.set(id, { ...o, id, updatedAt: new Date() });
      return { id };
    },
    async createTask() { return { id: sfId("00T") }; },
    async logQuote() { return { id: sfId("0Q0") }; },
    async pullOpportunities(since) {
      return [...opps.values()].filter((o) => o.updatedAt >= since);
    },
  };
}
