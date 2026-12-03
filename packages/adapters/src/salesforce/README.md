# Salesforce adapter

Salesforce stays the system of record. In Phase 1 Groundwork never writes to Salesforce on its own: quotes, won opportunities and engineering tasks go to the **sync queue** (Settings → Integrations) and are pushed only when a user approves them.

| `ADAPTER_SALESFORCE` | Behaviour |
|---|---|
| `mock` (default) | In-memory, realistic IDs. |
| `report` | Fallback if API access isn't approved: ingest a scheduled report CSV from `SF_REPORT_DIR` (default `<STORAGE_DIR>/salesforce-reports`). Outbound items stay in the sync queue for manual entry. |
| `live` | REST API via Connected App + OAuth 2.0 JWT bearer. |

## Report fallback
Create an Opportunities report with columns: `Opportunity ID, Opportunity Name, Stage, Close Date, Amount, Account Name, Groundwork ID, Product Type, Square Feet, Last Modified Date`. Schedule it (or export) as CSV into `SF_REPORT_DIR`.

## Live setup (JWT bearer — no passwords stored)
1. Generate a key pair: `openssl req -x509 -newkey rsa:2048 -nodes -keyout groundwork.key -out groundwork.crt -days 730 -subj "/CN=groundwork"`.
2. Setup → App Manager → New Connected App: enable OAuth, upload `groundwork.crt` ("Use digital signatures"), scopes `api` and `refresh_token, offline_access`. Policies → Permitted Users: "Admin approved users are pre-authorized"; assign a permission set to a dedicated integration user.
3. Give the integration user only: read/create/edit on Account, Contact, Opportunity, Task.
4. Custom fields assumed by `live.ts` (create or remap): `Opportunity.Groundwork_Id__c` (Text, **External ID**, unique), `Opportunity.Product_Type__c` (Text/Picklist), `Opportunity.Square_Feet__c` (Number).
5. Optional: engineering queue Id → `SF_ENGINEERING_QUEUE_ID` (Tasks assigned to that queue).
6. Set `SF_LOGIN_URL` (`https://login.salesforce.com` or `https://test.salesforce.com`), `SF_CLIENT_ID` (consumer key), `SF_USERNAME`, `SF_PRIVATE_KEY_PATH` (mounted secret), `ADAPTER_SALESFORCE=live`.

Conflicts: last-writer-wins with an `audit_log` entry.
