# Groundwork — GeoQuest Geosynthetics

Opportunity radar, lifecycle tracker, follow-up engine and Project Data Sheet generator for GeoQuest (Phase 1 of `docs/architecture.md`).

- **AI drafts; people decide.** The LLM only extracts plan data and drafts emails. Scoring, qualification, routing and the stage machine are deterministic (`packages/core`, 33 unit tests).
- **Human checkpoint.** Extractions are drafts until reviewed field by field. Customer emails send only on a click. Salesforce writes wait in an approval queue.
- **Connect-ready.** Every external system sits behind an adapter with mock and live implementations, switched by env flags. The app runs end to end on mocks.

## Layout

| Path | What |
|---|---|
| `apps/web` | Next.js 15 app: Radar, Pipeline (board/table), Project detail, Follow-ups, Engineering, Forecast, Settings, `/design` |
| `apps/worker` | pg-boss worker and schedules (ingest, sweep, digest, Salesforce pull) |
| `packages/core` | Pure domain rules: stages and guards, keywords, qualify, score, dedupe, follow-ups, forecast, PDS |
| `packages/db` | Drizzle schema and migrations (Postgres 16 + pg_trgm) |
| `packages/adapters` | LLM (Anthropic), Doc Intel, FileStore (local / db / SharePoint), Mail and Teams (Graph), Salesforce, ConstructConnect, website webhook |
| `packages/services` | Use cases shared by web and worker, plus the seed |
| `packages/ui` | Groundwork Design System: tokens, light/dark themes, contrast test, components |
| `services/doc-intel` | FastAPI PDF text and OCR service (PyMuPDF + Tesseract) |

## Run locally

```bash
pnpm install
docker compose up -d postgres        # or any Postgres 16 at DATABASE_URL
cp .env.example .env                 # defaults are all mocks
pnpm db:migrate && pnpm db:seed
pnpm dev                             # http://localhost:3000 — pick a seeded user
```

Use `pnpm test` for unit tests and `pnpm --filter @gw/web e2e` for the Playwright smoke test (Radar → review → qualify → quote → follow-up). `docker compose up` runs the full stack: web, worker, doc-intel, Postgres.

## Deploy to Vercel (live demo)

1. In Vercel, choose **Add New → Project** and import `bryangscott79/geoquest`.
2. Set **Root Directory** to `apps/web`. Framework (Next.js), install and build commands come from `apps/web/vercel.json`.
3. Under **Storage → Marketplace**, add a **Neon** Postgres database. This sets `DATABASE_URL`.
4. Add these environment variables:

   | Variable | Value |
   |---|---|
   | `AUTH_SECRET` | output of `openssl rand -base64 32` |
   | `AUTH_DEV_LOGIN` | `demo` |
   | `DEMO_ACCESS_CODE` | a shared code you give reviewers |
   | `ADAPTER_FILESTORE` | `db` |
   | `JOBS_INLINE` | `sync` |
   | `STORAGE_DIR` | `/tmp/groundwork` |
   | `LLM_MODE` | `mock` (or `live` + `ANTHROPIC_API_KEY`) |
   | `CRON_SECRET` | any random string |
   | `APP_URL` | your Vercel URL |

5. Deploy. The build runs migrations, seeds demo data on the first deploy only, then runs `next build`. Vercel Cron calls `/api/cron/{ingest,digest,sweep}` daily.

Production on the client tenant uses Entra ID (`AUTH_MICROSOFT_ENTRA_ID_*`), SharePoint and Graph instead of the demo settings. See `docs/runbook.md` and `docs/security.md`.

## Design system

Tokens live in `packages/ui/src/tokens.ts` (run `pnpm --filter @gw/ui tokens` to regenerate `tokens.css`). They are themed to geoquest-group.com:

- **Blue** #004489 for primary actions
- **Navy** #031247
- **Red** #E20025, for urgency only and never as a full fill
- **Sky** #0098DB for focus and info
- **Warm "concrete" greys** for neutrals

Inter stands in for the licensed Vinci Sans. `/design` renders every token, the contrast table and every component state. The contrast check also runs as a unit test.
