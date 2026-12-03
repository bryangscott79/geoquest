# Groundwork runbook

## Local development

Prereqs: Node 22, pnpm 10, PostgreSQL 16 (with `pg_trgm`, part of contrib), optionally Python 3.12+ for doc-intel.

```bash
cp .env.example .env            # defaults: every adapter mocked, LLM_MODE=mock
pnpm install
pnpm db:migrate                 # creates pg_trgm + schema
pnpm db:seed                    # 6 users, 23 projects, 3 plan sets scanned, follow-ups
pnpm dev                        # web on :3000 + worker
```

Sign in with the dev login (`AUTH_DEV_LOGIN=true`) as any seeded user, e.g. `emily@geoquest.example` (sales), `nelson@geoquest.example` (engineering), `dana@geoquest.example` (leadership), `admin@gofightwin.example` (admin).

Single-process dev without the worker: set `JOBS_INLINE=1` so scans/folder jobs run inside the web process.

### Doc-intel (optional locally)
```bash
cd services/doc-intel
python3 -m venv .venv && .venv/bin/pip install -r requirements-dev.txt
STORAGE_DIR=$PWD/../../storage .venv/bin/uvicorn app.main:app --port 8001
.venv/bin/python -m pytest -q
```
Then set `DOC_INTEL_URL=http://localhost:8001`. OCR needs the `tesseract` binary on PATH (`apt-get install tesseract-ocr`); `/health` reports whether it's available.

### Running one job by hand
```bash
pnpm --filter @gw/worker run-job followups.sweep
pnpm --filter @gw/worker run-job ingest.constructconnect
pnpm --filter @gw/worker run-job digest.send
pnpm --filter @gw/worker run-job docintel.scan documentId=<uuid>
```
Follow-on jobs (e.g. scans after an ingest) are queued for the running worker.

### Reseeding
```bash
pnpm db:reset     # drops schema (refuses when NODE_ENV=production), migrates, seeds
```
`pnpm db:seed` alone is a no-op on a seeded database.

## Docker

```bash
docker compose up --build       # postgres, migrate (one-shot), doc-intel :8001, web :3000, worker
```
All app containers share the `storage` volume at `/data/storage`. Configure via `.env` next to `docker-compose.yml`. For production set `AUTH_DEV_LOGIN=false`, a real `AUTH_SECRET`, Entra ID SSO, and move secrets to Key Vault / Docker secrets.

## Where mock output lands

| What | Where |
|---|---|
| Outbound mail (follow-ups, digest, nudges) | `storage/outbox/*.eml` — open in any mail client |
| Simulated inbox (ConstructConnect alerts for `ADAPTER_CONSTRUCTCONNECT=email`) | drop `storage/inbox/<anything>.json`: `{"id":"1","from":"alerts@constructconnect.com","subject":"New projects","receivedAt":"2026-12-03T12:00:00Z","bodyText":"Project: ...\nLocation: Houma, LA\nBid Date: 01/30/2027\nProject ID: 123\n"}` |
| Salesforce report CSVs (`ADAPTER_SALESFORCE=report`) | `storage/salesforce-reports/*.csv` |
| Project folders, plan sets, PDS PDFs (`ADAPTER_FILESTORE=local`) | `storage/projects/<number> - <name> (<ST>)/...` |
| Teams nudges (mock) | worker/web logs (`[teams:mock]`) + in-app notifications |

## Flipping an adapter to live

Each adapter has a README with the exact auth steps: `packages/adapters/src/<name>/README.md`.

1. Do the setup in the README (app registration, Connected App, API key…).
2. Put credentials in the secret store / `.env`.
3. Flip the flag (`LLM_MODE=live`, `ADAPTER_SALESFORCE=live`, `ADAPTER_GRAPH=live`, `ADAPTER_FILESTORE=sharepoint`, `ADAPTER_CONSTRUCTCONNECT=email|live`, set `TEAMS_WEBHOOK_URL`, `WEBSITE_WEBHOOK_SECRET`).
4. Restart web + worker. Settings → Integrations shows mode, missing variables, last run, counts and errors (`integration_runs`).

Rollback is the same flag back to `mock`.

## Schedules (worker, timezone `TZ`)

| Job | When |
|---|---|
| `followups.sweep` (also wakes snoozed) | hourly at :05 |
| `digest.send` | `DIGEST_CRON` (default 07:00 Mon–Fri) |
| `ingest.constructconnect` | every 30 min |
| `sync.salesforce.pull` | 02:15 nightly |

Schedules are stored in pg-boss; changing a cron takes effect on the next worker start.

## Troubleshooting
- **Scan stuck at "pending":** worker not running (or `JOBS_INLINE` not set in single-process dev). Run `pnpm --filter @gw/worker run-job docintel.scan documentId=<id>`.
- **doc-intel 403:** the file isn't under the service's `STORAGE_DIR` — mount the same volume.
- **Extraction missing, keyword hits present:** LLM failed or declined; see the `llm_calls` table (`ok=false`, `error`). Scoring continues on keywords.
