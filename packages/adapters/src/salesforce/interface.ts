export interface SfAccount { name: string; type?: string; website?: string; externalId?: string }
export interface SfContact { accountId?: string; firstName?: string; lastName: string; email?: string; phone?: string; title?: string }
export interface SfOpportunity {
  id?: string;
  name: string;
  stageName: string;
  closeDate: string;
  amount?: number | null;
  accountId?: string | null;
  groundworkId?: string;
  productType?: string | null;
  sqFt?: number | null;
}
export interface SfQuoteLog { opportunityId: string; number: string; amount: number | null; sentAt: string; productType?: string | null }
export interface SfTask { whatId?: string; subject: string; ownerEmail?: string; dueDate?: string; queue: "engineering" | "inquiry" }

/** Salesforce stays the system of record. Phase 1 writes only happen after a user approves a sync-queue item. */
export interface SalesforceAdapter {
  readonly mode: "mock" | "report" | "live";
  upsertAccount(a: SfAccount): Promise<{ id: string }>;
  upsertContact(c: SfContact): Promise<{ id: string }>;
  upsertOpportunity(o: SfOpportunity): Promise<{ id: string }>;
  createTask(t: SfTask): Promise<{ id: string }>;
  logQuote(q: SfQuoteLog): Promise<{ id: string }>;
  pullOpportunities(since: Date): Promise<SfOpportunity[]>;
}

export class NotSupportedInMode extends Error {
  constructor(op: string, mode: string) {
    super(`${op} is not available in Salesforce "${mode}" mode — the change stays in the sync queue for manual entry.`);
  }
}
