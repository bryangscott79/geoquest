import { createSign } from "node:crypto";
import { readFileSync } from "node:fs";
import type { SalesforceAdapter } from "./interface";

/**
 * Salesforce REST via a Connected App + OAuth 2.0 JWT bearer flow (no user passwords stored).
 * Custom fields assumed (create in SF or remap here): Opportunity.Groundwork_Id__c (External ID),
 * Opportunity.Product_Type__c, Opportunity.Square_Feet__c.
 */
export interface SfLiveConfig {
  loginUrl: string; // https://login.salesforce.com or https://test.salesforce.com
  clientId: string;
  username: string;
  privateKeyPath: string;
  apiVersion?: string;
  engineeringQueueId?: string;
}

export function createLiveSalesforce(cfg: SfLiveConfig): SalesforceAdapter {
  const v = cfg.apiVersion ?? "v62.0";
  let session: { token: string; instance: string; exp: number } | null = null;

  async function auth() {
    if (session && session.exp > Date.now()) return session;
    const b64 = (o: object | string) => Buffer.from(typeof o === "string" ? o : JSON.stringify(o)).toString("base64url");
    const header = b64({ alg: "RS256" });
    const claims = b64({ iss: cfg.clientId, sub: cfg.username, aud: cfg.loginUrl, exp: Math.floor(Date.now() / 1000) + 180 });
    const signer = createSign("RSA-SHA256");
    signer.update(`${header}.${claims}`);
    const sig = signer.sign(readFileSync(cfg.privateKeyPath)).toString("base64url");
    const res = await fetch(`${cfg.loginUrl}/services/oauth2/token`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${header}.${claims}.${sig}` }),
    });
    if (!res.ok) throw new Error(`Salesforce auth ${res.status}: ${await res.text()}`);
    const j = (await res.json()) as { access_token: string; instance_url: string };
    session = { token: j.access_token, instance: j.instance_url, exp: Date.now() + 50 * 60_000 };
    return session;
  }

  async function sf(path: string, init: RequestInit = {}) {
    const s = await auth();
    const res = await fetch(`${s.instance}/services/data/${v}${path}`, {
      ...init,
      headers: { authorization: `Bearer ${s.token}`, "content-type": "application/json", ...(init.headers ?? {}) },
    });
    if (!res.ok) throw new Error(`Salesforce ${init.method ?? "GET"} ${path} → ${res.status}: ${await res.text()}`);
    return res.status === 204 ? {} : res.json();
  }

  return {
    mode: "live",
    async upsertAccount(a) {
      const r = (await sf(`/sobjects/Account`, { method: "POST", body: JSON.stringify({ Name: a.name, Type: a.type, Website: a.website }) })) as { id: string };
      return { id: r.id };
    },
    async upsertContact(c) {
      const r = (await sf(`/sobjects/Contact`, {
        method: "POST",
        body: JSON.stringify({ AccountId: c.accountId, FirstName: c.firstName, LastName: c.lastName, Email: c.email, Phone: c.phone, Title: c.title }),
      })) as { id: string };
      return { id: r.id };
    },
    async upsertOpportunity(o) {
      const body = {
        Name: o.name,
        StageName: o.stageName,
        CloseDate: o.closeDate,
        Amount: o.amount,
        AccountId: o.accountId,
        Product_Type__c: o.productType,
        Square_Feet__c: o.sqFt,
      };
      if (o.groundworkId) {
        const r = (await sf(`/sobjects/Opportunity/Groundwork_Id__c/${encodeURIComponent(o.groundworkId)}`, { method: "PATCH", body: JSON.stringify(body) })) as { id?: string };
        return { id: r.id ?? o.id ?? "" };
      }
      const r = (await sf(`/sobjects/Opportunity`, { method: "POST", body: JSON.stringify(body) })) as { id: string };
      return { id: r.id };
    },
    async createTask(t) {
      const r = (await sf(`/sobjects/Task`, {
        method: "POST",
        body: JSON.stringify({ WhatId: t.whatId, Subject: t.subject, ActivityDate: t.dueDate, OwnerId: t.queue === "engineering" ? cfg.engineeringQueueId : undefined }),
      })) as { id: string };
      return { id: r.id };
    },
    async logQuote(q) {
      const r = (await sf(`/sobjects/Task`, {
        method: "POST",
        body: JSON.stringify({ WhatId: q.opportunityId, Subject: `Quote ${q.number} sent${q.amount ? ` — $${q.amount.toLocaleString("en-US")}` : ""}`, Status: "Completed", ActivityDate: q.sentAt.slice(0, 10) }),
      })) as { id: string };
      return { id: r.id };
    },
    async pullOpportunities(since) {
      const soql = `SELECT Id, Name, StageName, CloseDate, Amount, AccountId, Groundwork_Id__c, Product_Type__c, Square_Feet__c FROM Opportunity WHERE LastModifiedDate >= ${since.toISOString()}`;
      const r = (await sf(`/query?q=${encodeURIComponent(soql)}`)) as { records: Array<Record<string, unknown>> };
      return r.records.map((x) => ({
        id: x.Id as string,
        name: x.Name as string,
        stageName: x.StageName as string,
        closeDate: x.CloseDate as string,
        amount: (x.Amount as number | null) ?? null,
        accountId: (x.AccountId as string | null) ?? null,
        groundworkId: (x.Groundwork_Id__c as string | undefined) ?? undefined,
        productType: (x.Product_Type__c as string | null) ?? null,
        sqFt: (x.Square_Feet__c as number | null) ?? null,
      }));
    },
  };
}
