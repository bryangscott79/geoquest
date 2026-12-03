# Groundwork — security & hosting one-pager

*For GeoQuest / Vinci IT review. Prepared by Go Fight Win, 2026-12-03.*

## 1. AI controls (lead item)
- **Narrow use.** AI does two jobs only: extract facts from public bid documents and draft emails. Scoring, routing, follow-up timing and the lifecycle are deterministic, unit-tested code.
- **Human checkpoint.** Every AI output is a draft. Extractions are accepted/edited/rejected field by field; emails send only on a user's click. Nothing AI-generated reaches a customer or Salesforce automatically.
- **Minimum data.** Only the most relevant pages of a plan set (keyword-ranked, ~8 pages + title sheets) are sent. Quotes, pricing, POs and customer records are not sent for extraction.
- **API only.** Calls go to the Anthropic API from the server (no consumer tools, no browser-side keys). The model and prompt version are pinned and logged for every call in `llm_calls`.
- **Off switch.** `LLM_MODE=off` keeps a fully working app (regex extraction + templates). Any AI failure or refusal falls back to keyword scoring.
- **Open item:** confirm Anthropic data-retention terms against Vinci policy (zero-retention option if required).

## 2. Deployment
- Same code in either mode: (a) inside the GeoQuest tenant (Azure Container Apps / VM / on-prem Docker) or (b) GFW-hosted single tenant. Five containers: web, worker, doc-intel, Postgres, one-shot migrate. No Redis or vendor-locked services.
- Doc-intel reads only files under its storage root (traversal/symlink escapes rejected); runs as a non-root user.

## 3. Identity & access
- Microsoft Entra ID SSO (Auth.js). Dev login is disabled in production (`AUTH_DEV_LOGIN=false`).
- Roles: admin, sales, engineering, leadership, plant_viewer.
- Least-privilege Graph permissions: `Sites.Selected` on one SharePoint site; `Mail.Send`/`Mail.Read` restricted to one shared mailbox via ApplicationAccessPolicy. Salesforce via a Connected App + JWT bearer certificate and a dedicated integration user with object-level permissions only.

## 4. Data
- Plan sets are mostly public bid documents. Quotes, pricing and POs are commercially sensitive.
- Encrypt at rest (Postgres volume / managed disk encryption, SharePoint) and in transit (TLS everywhere).
- Secrets live in a vault (Azure Key Vault / Docker secrets), never in the repo; `.env` is gitignored.
- Website webhook requires an HMAC-SHA256 signature.

## 5. Audit & observability
- Every write and every outbound send (email, Teams, Salesforce push) is recorded in `audit_log` (actor, action, entity, diff, IP).
- Every integration run is in `integration_runs` (status, counts, error); every LLM call in `llm_calls`.
- Structured JSON logs (worker: pino); OpenTelemetry hooks planned.

## 6. Salesforce writes
Phase 1: no Salesforce write without a user approving the item in the sync queue. Salesforce remains the record of truth.

## Open questions for IT
Hosting mode and tenant details (#3) · Salesforce access path and approver (#1) · data-retention / AI policy (#9) · backup and retention requirements for the Postgres volume.
