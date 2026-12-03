# GeoQuest Geosynthetics — "Groundwork" System Architecture & Build Spec

> **Status:** Draft v0.1 — GFW owner review required
> **Prepared by:** Go Fight Win (GFW) · 2026-12-02
> **Source:** Customer consultation, 2026-12-02 [S1]
> **Audience:** Claude Code (build agent) + GFW engineering
> **Working name:** "Groundwork" (rename freely)

Everything below is tagged where it matters:
- **[C]** Confirmed: the client said it in the meeting.
- **[A]** Assumed: our inference, which must be validated.
- **[O]** Open: unknown, so the build must not hard-code it.

---

## 0. How Claude Code should use this doc

1. Build **Phase 1** only (Section 9 milestones M0–M6). Phase 2 items are listed so the architecture leaves room for them. Do not implement them.
2. **Every external system sits behind an adapter interface with a mock implementation** (Section 6). The app must run end to end on seed data with **zero** client credentials. Real adapters switch on through env flags once access is granted.
3. Use AI only where it earns its place: extraction and classification of plan text, and drafting emails. Scoring, routing, follow-up timing and the lifecycle state machine are **deterministic code**.
4. Every AI output passes through a **human checkpoint** before it reaches a customer or the system of record. [C]
5. Keep it portable. The client may require hosting inside their environment (GeoQuest/Vinci IT) [O]. No vendor-locked services in the core path.

---

## 1. Context

**Client:** GeoQuest Geosynthetics, a division of GeoQuest within Vinci (a ~$90B parent with ~2,600 business units) [C]. Roughly 500 projects/year [C]. Sweet spot $50–100K jobs. Anything over $250K counts as a "mega" [C].

**Product:** cast-in-place, fabric-formed concrete erosion and scour protection (they ship fabric and the concrete is placed on site), plus geosynthetic reinforcement [C]. It competes with ACBs (articulated concrete block / cable concrete) and riprap [C]. Exact product and brand names: [O].

**Team today:** a small sales group. One salesperson (Emily) also carries most of the admin [C]. There is one engineer (Nelson), who does takeoffs, CAD and shop drawings [C]. Manufacturing is moving to a new Franklin, KY facility under a separate division [C].

**What failed before:** a prior contractor's keyword scan of plan documents worked partially, but he tried to fit them into his own product rather than build around their workflow [C]. **Lesson: build around their process, prove value fast, and charge no license-style fee for an empty shell.**

---

## 2. Problems → value buckets

| Bucket | Pain [source] | Phase 1 answer |
|---|---|---|
| **Make more money** | They learn about projects too late, after bid day [C]. They want ~400 → 700 opportunities a year [C]. Specifying engineers don't know them [C]. Quotes go quiet [C]. | Opportunity Radar, Engineer contact capture, Follow-up Engine |
| **Save time** | They hand-search 400-page plan sets [C]. Quotes get logged in Salesforce after the fact [C]. Project data sheets get re-keyed from Salesforce [C]. Folders get created by hand [C]. They want to avoid hiring 4–5 people [C]. | Doc Intel scan, Project Data Sheet generator, auto-foldering |
| **Improve quality** | Customers call about jobs they "haven't heard of" [C]. Tasks get "lost in the mix" [C]. Forecasting is manual [C]. Production status updates depend on people remembering [C]. | Lifecycle Tracker, Forecast view, internal "waiting on you" nudges |

**North Star metric [A]:** qualified opportunities surfaced before bid day, per month.
**KPIs [A]:** opportunities/yr (baseline ~400 [C]); hours/week on plan review and admin (baseline [O]); quote follow-up rate within 14 days; quote-to-PO conversion; missed-project incidents.

---

## 3. System overview

```
             ┌──────────────── SOURCES ────────────────┐
 ConstructConnect   Website inquiry   Gov/agency portals   Manual upload
        │                 │                 │  (P2)            │
        └────────┬────────┴────────┬────────┴──────────────────┘
                 ▼                 ▼
        ┌──────────────── INGEST LAYER (adapters) ───────────────┐
        │ normalize → dedupe → Project + Documents + Contacts     │
        └──────────────────────────┬─────────────────────────────┘
                                   ▼
        ┌──────────────── DOC INTEL WORKER ──────────────────────┐
        │ PDF text/OCR → page index → keyword hits (deterministic)│
        │ → LLM extraction (product, sq ft, spec status, EOR)     │
        │ → evidence snippets with page refs                      │
        └──────────────────────────┬─────────────────────────────┘
                                   ▼
        ┌──────────────── RULES ENGINE (deterministic) ──────────┐
        │ qualify (direct spec / competitor spec / VE thresholds) │
        │ score · route to owner · bid-date urgency               │
        └──────────────────────────┬─────────────────────────────┘
                                   ▼
   ┌───────────── CORE APP (Next.js + Postgres) ────────────────────┐
   │ Radar inbox · Lifecycle board · Project detail · Follow-ups    │
   │ Forecast · Data Sheet generator · Settings (criteria/keywords) │
   └──────┬───────────────┬────────────────┬──────────────┬─────────┘
          ▼               ▼                ▼              ▼
     Salesforce      Microsoft 365     SharePoint      Daily digest
     (adapter)       (mail/Teams)      (files)         email
```

**Phase 1 runs in "sidecar mode."** Groundwork is the working layer. Salesforce stays the system of record, synced through whichever access path IT approves (API, or scheduled report export as a fallback) [A]. That is how we "skirt it for a while" without needing deep Salesforce changes on day one [C].

---

## 4. Tech stack

| Layer | Choice | Why |
|---|---|---|
| App | **Next.js 15 (App Router), TypeScript, React Server Components** | GFW standard. One deployable unit. |
| UI | **Tailwind CSS v4 + shadcn/ui (Radix)**, themed by the Groundwork tokens (Section 8) | Fast, accessible, easy to restyle to the client brand |
| DB | **PostgreSQL 16** + **Drizzle ORM** + `pg_trgm` (fuzzy dedupe) + `pgvector` (optional, P2) | Portable to Azure, Supabase or on-prem |
| Jobs/queue | **pg-boss** (Postgres-backed) | No Redis dependency, so it's easier to host inside their walls |
| Doc worker | **Python 3.12** service: PyMuPDF for text, Tesseract OCR as fallback, FastAPI for internal endpoints | Best-in-class PDF handling. Isolated from the app. |
| AI | **Anthropic API** (Claude) behind an `LLMProvider` interface. Structured JSON output validated with Zod/Pydantic. | Swappable. Every call is logged with its prompt version. |
| Auth | **Auth.js** with **Microsoft Entra ID** provider [A: they're likely on M365]; email magic-link for dev | SSO-ready for IT review |
| Email/notify | Microsoft Graph adapter (send as user/shared mailbox, Teams webhook); SMTP mock for dev | Mail comes from their domain |
| Files | `FileStore` interface: local disk (dev), SharePoint via Graph (prod) [C: Salesforce already links to SharePoint] | |
| Deploy | Docker Compose: `web`, `worker`, `doc-intel`, `postgres` | Runs on Azure Container Apps, a VM or on-prem |
| Observability | Structured logs (pino), OpenTelemetry hooks, `audit_log` table | Security review readiness |

Monorepo layout:

```
groundwork/
├─ apps/
│  ├─ web/                 # Next.js app (UI + API routes + server actions)
│  └─ worker/              # Node job runner (pg-boss): ingest, rules, follow-ups, digests, sync
├─ services/
│  └─ doc-intel/           # Python FastAPI: PDF → text/OCR → hits → LLM extraction
├─ packages/
│  ├─ db/                  # Drizzle schema, migrations, seed
│  ├─ core/                # domain logic: state machine, rules engine, scoring (pure TS, unit-tested)
│  ├─ adapters/            # interfaces + mock + real impls (Section 6)
│  ├─ ui/                  # Groundwork design system (tokens, components)
│  └─ config/              # eslint, tsconfig, tailwind preset
├─ docs/                   # this file, ADRs, runbooks
├─ docker-compose.yml
└─ .env.example
```

---

## 5. Domain model

### 5.1 Lifecycle state machine (deterministic, in `packages/core`)

"Work we're chasing → work we have → follow it through" [C]. The lifecycle ends at the handoff to the plant and shipping [C].

```
DISCOVERED ─► QUALIFIED ─► PURSUING ─► TAKEOFF_REQUESTED ─► QUOTED ─► FOLLOW_UP
     │            │           │                                │          │
     └─► DISMISSED└─► DISMISSED                                ▼          ▼
                                                    WON (PO) ◄──────── LOST
                                                       │
                       SHOP_DRAWINGS ─► DRAWINGS_APPROVED ─► SENT_TO_PLANT
                                                       │
                                     IN_PRODUCTION ─► READY_TO_SHIP ─► SHIPPED ─► CLOSED
```

- Every transition writes an `activity` row (who, when, from, to, note).
- Guards: you can't reach `QUOTED` without a quote record. You can't reach `SENT_TO_PLANT` without a generated Project Data Sheet plus approved drawings.
- Stage SLAs (configurable) drive the Follow-up Engine (Section 7.3).

### 5.2 Tables (Drizzle)

```
users            id, name, email, role[admin|sales|engineering|leadership|plant_viewer], territory, active
organizations    id, name, type[engineer|contractor|owner|agency|distributor|competitor], website, region, sf_account_id
contacts         id, org_id, name, title, email, phone, role[engineer_of_record|estimator|pm|buyer], source, sf_contact_id
projects         id, name, source[constructconnect|website|gov|manual|outreach], source_ref, url,
                 location (city, state, country, lat/lng), owner_agency, bid_date, design_stage,
                 spec_status[direct_ours|direct_competitor|value_engineer|unknown],
                 product_types[], est_sq_ft, est_value_usd, score, score_breakdown jsonb,
                 stage (enum above), assigned_to, sf_opportunity_id, sharepoint_folder_url,
                 dedupe_key, created_at, updated_at
project_contacts project_id, contact_id, relation[eor|gc|sub|owner]
documents        id, project_id, kind[plans|specs|addendum|takeoff|quote|po|shop_drawing|pds|other],
                 filename, file_ref, pages, text_status[pending|done|ocr|failed], checksum
doc_hits         id, document_id, page, keyword_rule_id, snippet, weight
extractions      id, document_id, model, prompt_version, output jsonb, confidence, status[draft|accepted|rejected], reviewed_by
keyword_rules    id, term, kind[include|exclude|competitor|product], weight, category, active
criteria         id, name, rule jsonb (see 7.1), active, version
quotes           id, project_id, number, amount_usd, sq_ft, product_type, sent_at, sent_by, file_ref, sf_quote_id
pos              id, project_id, po_number, bill_to jsonb, ship_to jsonb, received_at, file_ref
eng_requests     id, project_id, type[takeoff|drawings|info|calc], requested_by, assignee, due, status, sf_task_id
followups        id, project_id, target[customer|internal], assignee, due_at, reason, draft_subject, draft_body,
                 status[open|sent|snoozed|dismissed], channel[email|teams]
production       id, project_id, est_complete, status[queued|in_progress|pct|ready|shipped|delayed], note, updated_by
notifications    id, user_id, kind, payload jsonb, read_at
activities       id, project_id, actor_id, kind, from_stage, to_stage, note, created_at
audit_log        id, actor, action, entity, entity_id, diff jsonb, ip, created_at
integration_runs id, adapter, direction[in|out], started_at, finished_at, status, counts jsonb, error
```

---

## 6. Integration adapters (connect-ready)

Each adapter lives in `packages/adapters/<name>/` with `interface.ts`, `mock.ts`, `live.ts` and `README.md` (auth steps and the scopes needed). Selection uses an env flag such as `ADAPTER_SALESFORCE=mock|live|report`.

| Adapter | Interface (key methods) | Live path | Fallback path | Status |
|---|---|---|---|---|
| **ConstructConnect** | `listNewProjects(since)`, `getProject(id)`, `listDocuments(id)`, `downloadDocument(ref)` | Partner/API access [O] | Parse ConstructConnect alert emails (Graph mailbox) and accept manual PDF upload | Access: "shouldn't be an issue" [C], method [O] |
| **Salesforce** | `upsertAccount/Contact/Opportunity`, `createTask(engQueue)`, `logQuote`, `pullOpportunities(since)` | REST API, Connected App, OAuth JWT bearer | Scheduled report → email/CSV → ingest; outbound changes as a "sync queue" a user reviews | Needs GeoQuest IT/Salesforce approval [C] |
| **Microsoft Graph – Mail** | `sendMail(from, to, subject, html, attachments)`, `listInbox(filter)` | App registration, `Mail.Send` / `Mail.Read` on a shared mailbox | SMTP relay | [A] M365 |
| **Microsoft Graph – Teams** | `notify(channelOrUser, card)` | Incoming webhook / Graph chat | In-app notifications only | [A] (they use Teams messages [C]) |
| **SharePoint** | `ensureProjectFolder(project)`, `put(file)`, `link(file)` | Graph `Sites.Selected` | Local FileStore | Salesforce links to SharePoint [C] |
| **Website inquiry** | `ingestInquiry(payload)` | Webhook endpoint `/api/ingest/website` (HMAC) | Parse info-box emails | Website form exists [C]; possibly controlled by the parent [A] |
| **LLM** | `extract(schema, text, ctx)`, `draft(kind, ctx)` | Anthropic API | Deterministic-only mode (keyword scoring, template emails) | — |
| *P2* Gov/agency portals | `listNotices(since)` | Saved-search emails / RSS | Manual | Low yield so far [C] |
| *P2* AutoCAD | `readDxf(file)`, `writeDxf(layout)` | ezdxf in doc-intel | — | AutoCAD in use [C] |
| *P2* Enrichment/outreach | `findContacts(org)`, `campaignSend()` | TBD | CSV import | — |

**Sync rules (Salesforce):** Salesforce stays the record of truth for Accounts, Opportunities and Quotes once live. Groundwork owns scan results, scores, evidence and follow-ups. Conflicts follow last-writer-wins with an audit entry. Nothing gets pushed to Salesforce without a user action in Phase 1.

---

## 7. Phase 1 modules

### 7.1 Opportunity Radar (lead gen)

**Flow:** ingest → dedupe (`dedupe_key` = normalized name + city/state + bid_date, plus trigram similarity) → doc-intel scan → rules → score → route → daily digest.

**Doc Intel pipeline (`services/doc-intel`):**
1. Text extraction per page, OCR fallback. Store page text. Handle 400+ page sets [C] with a streamed, chunked approach.
2. **Deterministic keyword pass** over the client's own weighted keyword list. This mirrors how they work today, where the number of keyword hits decides relevance [C]. Save each hit with its page and snippet.
3. Pick the top-N pages by hit density and send only those to the LLM for structured extraction:
   ```json
   {
     "product_types": ["fabric_formed_concrete","acb","riprap","geotextile","other"],
     "spec_status": "direct_ours|direct_competitor|value_engineer|unknown",
     "est_sq_ft": 20000, "sq_ft_basis": "quote/derivation + page refs",
     "applications": ["channel_lining","slope_protection","scour","shoreline","port_harbor"],
     "engineer_of_record": {"firm":"","name":"","email":"","phone":""},
     "bid_date": "YYYY-MM-DD", "evidence": [{"page": 112, "quote": "..."}],
     "confidence": 0.0
   }
   ```
4. Every field links back to evidence pages so the reviewer can check it in one click. Extractions start as `draft`.

**Qualification criteria (seed; editable in Settings), `criteria.rule`:**
```yaml
always_qualify:
  - spec_status in [direct_ours, direct_competitor]     # any size [C]
value_engineer:
  min_sq_ft: 20000                                       # [C] "under 20K sq ft" won't consider
  min_value_usd: 20000                                   # [C] "not less than 20"; 50K+ = really good
tiers:
  good:  { min_value_usd: 50000 }                        # [C]
  sweet: { min_value_usd: 50000, max_value_usd: 100000 } # [C]
  mega:  { min_value_usd: 250000 }                       # [C]
timing:
  must_be_before: bid_date                               # [C]
  urgency_days: [21, 7]                                  # [A]
regions: []                                              # [O]
```

**Score (0–100)** = spec status weight + keyword density + size tier + bid-date runway + competitor-displacement bonus (ACB/riprap specified where theirs fits) [A]. Store `score_breakdown` so the score is never a black box.

**Routing:** by territory/region → `assigned_to` [O: territory map]. Megas also notify leadership.

**Daily digest (7:00 AM local):** an email plus in-app inbox. "N new qualified opportunities: project, location, bid date, spec status, est. sq ft/value, engineer of record, why it scored, link." [C: the GFW pattern they responded to]

**Seed keyword list** (placeholder, to be replaced with the client's list [O]):
`fabric formed concrete, concrete mattress, articulated concrete block, ACB, cable concrete, riprap, rip rap, revetment, scour protection, slope protection, channel lining, erosion control, armoring, geotextile, geosynthetic, toe trench, wave action, shoreline protection, bulkhead, port, harbor, levee, spillway, MSE wall, geogrid`

### 7.2 Lifecycle Tracker & Forecast

- **Board view** (kanban by stage) and **table view** (dense, filterable, saved views per user).
- **Project detail:** header (stage, value, bid date, owner), tabs for Overview · Documents & Evidence · Contacts · Quotes · Engineering · Production · Activity.
- **Forecast:** weighted pipeline by month (stage probability × value), split by product type and quantity [C: "style, quantity" for forecasting]. Stage probabilities are configurable [A].
- **Engineering queue:** `eng_requests` mirrors the Salesforce engineering-queue tasks [C], with a view for Nelson and due dates.

### 7.3 Follow-up Engine

- **Customer follow-ups:** when a quote has no reply after 14 and 28 days [C: "two weeks or four weeks"], create a `followup` with an AI-drafted email in the rep's voice. The rep can send, edit, regenerate or snooze it [C: the Exhibitus pattern they liked].
- **Internal nudges:** when a project stalls past its stage SLA, or someone is waiting on someone else (for example, sales waiting on a takeoff), notify the blocker: "Sales is waiting on you." [C]
- **Pre-bid nudges:** a qualified project with no contact logged by bid date minus 7 days.
- Sends go through the Graph adapter **only after a human click** in Phase 1.

### 7.4 Project Data Sheet generator

- When a PO is recorded, auto-fill the PDS from the quote, PO and project: lead salesperson, project number, PO number, product type, quantity, price, bill-to and ship-to [C].
- Output a PDF in the PDS template's layout [O: template needed], file it to the project's SharePoint folder, and attach it to `SENT_TO_PLANT`.
- **Auto-foldering:** `ensureProjectFolder` with a standard subfolder tree when a project reaches `QUALIFIED` [C: manual folder creation today].

### 7.5 Settings (admin)

Keyword rules (weights, include/exclude/competitor), criteria versions, territories, stage SLAs and probabilities, email templates, adapter status page (last run, counts, errors), users and roles.

---

## 8. Groundwork Design System

**Direction:** civil-engineering instrument panel. Calm, dense, legible on a job-site laptop. Concrete neutrals, a deep "deep water" primary, a high-visibility signal accent used sparingly for urgency. The palette is brand-neutral on purpose. **Swap the token values for GeoQuest/Vinci brand values once provided [O].** Change only the tokens; components must never hard-code colors.

### 8.1 Tokens (`packages/ui/tokens.css`, consumed by the Tailwind v4 `@theme`)

```css
:root {
  /* Neutrals — "concrete" */
  --gw-concrete-0:  #FFFFFF;
  --gw-concrete-50: #F6F6F4;
  --gw-concrete-100:#ECECE8;
  --gw-concrete-200:#D9D9D3;
  --gw-concrete-300:#BDBDB5;
  --gw-concrete-500:#7C7C74;
  --gw-concrete-700:#46463F;
  --gw-concrete-900:#1C1C19;

  /* Primary — "deep water" */
  --gw-water-50:  #EEF4F8;
  --gw-water-100: #D5E4EE;
  --gw-water-300: #7FA6C2;
  --gw-water-500: #2F6A93;
  --gw-water-600: #245677;
  --gw-water-700: #1B425C;
  --gw-water-900: #0E2333;

  /* Accent — "survey orange" (urgency, focus, primary CTA only) */
  --gw-signal-500:#E8701A;
  --gw-signal-600:#C95D10;

  /* Semantic */
  --gw-success-500:#2E7D4F;  --gw-success-50:#EAF5EE;
  --gw-warning-500:#B7791F;  --gw-warning-50:#FBF3E4;
  --gw-danger-500: #B83A2E;  --gw-danger-50: #F9ECEA;
  --gw-info-500:   var(--gw-water-500); --gw-info-50: var(--gw-water-50);

  /* Roles (components use ONLY these) */
  --bg:            var(--gw-concrete-50);
  --surface:       var(--gw-concrete-0);
  --surface-sunk:  var(--gw-concrete-100);
  --border:        var(--gw-concrete-200);
  --border-strong: var(--gw-concrete-300);
  --text:          var(--gw-concrete-900);
  --text-muted:    var(--gw-concrete-500);
  --primary:       var(--gw-water-600);
  --primary-hover: var(--gw-water-700);
  --primary-fg:    #FFFFFF;
  --accent:        var(--gw-signal-500);
  --focus-ring:    var(--gw-signal-500);

  /* Type */
  --font-sans: "Inter", ui-sans-serif, system-ui, sans-serif;
  --font-mono: "JetBrains Mono", ui-monospace, monospace;   /* numbers, IDs, sq ft, $ */
  --text-xs: 12px; --text-sm: 13px; --text-base: 14px; --text-md: 16px;
  --text-lg: 18px; --text-xl: 22px; --text-2xl: 28px; --text-3xl: 36px;
  --leading-tight: 1.2; --leading-normal: 1.5;
  --weight-regular: 400; --weight-medium: 500; --weight-semibold: 600;

  /* Space (4px grid) */
  --space-1: 4px; --space-2: 8px; --space-3: 12px; --space-4: 16px;
  --space-5: 20px; --space-6: 24px; --space-8: 32px; --space-10: 40px; --space-12: 48px;

  /* Shape & depth */
  --radius-sm: 4px; --radius-md: 6px; --radius-lg: 10px; --radius-pill: 999px;
  --shadow-1: 0 1px 2px rgb(28 28 25 / .06), 0 1px 1px rgb(28 28 25 / .04);
  --shadow-2: 0 4px 12px rgb(28 28 25 / .08);
  --shadow-3: 0 12px 32px rgb(28 28 25 / .14);

  /* Density */
  --row-h-compact: 32px; --row-h-default: 40px; --control-h: 36px;

  /* Motion */
  --ease: cubic-bezier(.2,.0,.0,1); --dur-fast: 120ms; --dur: 200ms;
}

[data-theme="dark"] {
  --bg:            #121412;
  --surface:       #1A1C1A;
  --surface-sunk:  #0E100E;
  --border:        #2C2F2C;
  --border-strong: #3A3E3A;
  --text:          #ECECE8;
  --text-muted:    #9A9A92;
  --primary:       var(--gw-water-300);
  --primary-hover: var(--gw-water-100);
  --primary-fg:    var(--gw-water-900);
}
```

### 8.2 Stage & status color map (single source: `packages/ui/status.ts`)

| Group | Stages | Token |
|---|---|---|
| Chasing | DISCOVERED, QUALIFIED, PURSUING | `water-100` bg / `water-700` text |
| Quoting | TAKEOFF_REQUESTED, QUOTED, FOLLOW_UP | `warning-50` / `warning-500` |
| Won/Delivery | WON, SHOP_DRAWINGS, DRAWINGS_APPROVED, SENT_TO_PLANT, IN_PRODUCTION, READY_TO_SHIP | `success-50` / `success-500` |
| Done | SHIPPED, CLOSED | `concrete-100` / `concrete-700` |
| Negative | LOST, DISMISSED, production DELAYED | `danger-50` / `danger-500` |
| Urgent | bid date ≤ 7 days, overdue follow-up | `signal-500` dot/badge (never a full fill) |

Spec-status chips: `direct_ours` (success), `direct_competitor` (warning), `value_engineer` (info), `unknown` (neutral). **Never rely on color alone.** Every chip includes text and an icon.

### 8.3 Components (`packages/ui`, built on shadcn/Radix and restyled to tokens)

**Primitives:** Button (primary/secondary/ghost/danger; sm/md), IconButton, Input, Textarea, Select, Combobox, Checkbox, Switch, DatePicker, Tooltip, Popover, Dialog, Drawer/Sheet, Tabs, Toast, Skeleton, Avatar, Badge/Chip, Kbd.

**Data:** DataTable (sortable, column picker, saved views, compact density, sticky header, row selection, bulk actions), StatTile (label, mono value, delta), MiniBar/Sparkline (follow the dataviz skill), Kanban (column per stage, card = ProjectCard), Timeline (activity feed).

**Domain components:**
- `ProjectCard`: name, location, bid-date countdown, value/sq ft (mono), spec chip, score ring, owner avatar.
- `ScoreBadge`: 0–100 with a breakdown popover listing each scoring factor.
- `EvidenceViewer`: page thumbnails plus highlighted keyword snippets. "Open page 112" goes to the PDF viewer at that page.
- `ExtractionReview`: field-by-field accept/edit/reject with evidence links. This is the **human checkpoint** UI.
- `FollowUpComposer`: draft email with Send · Edit · Regenerate · Snooze · Dismiss.
- `StageStepper`: horizontal lifecycle with the current stage and guard hints.
- `DigestPreview`: what tomorrow's digest email will contain.
- `AdapterStatus`: connected/mock/error, last run, counts.

**Layout:** left nav (Radar · Pipeline · Follow-ups · Engineering · Forecast · Settings), top bar (global search ⌘K, notifications, user). Content max-width 1440px, 24px gutters. Every list page has a filter rail.

**Email templates** (digest, follow-up, internal nudge) use the same tokens, inlined, in table layout for Outlook compatibility.

**Accessibility:** WCAG 2.2 AA contrast on every role pair (add a token-contrast unit test), visible focus ring using `--focus-ring`, full keyboard support on the board and tables, `prefers-reduced-motion` honored.

**Deliverable:** a `/design` route in the web app (a dev-only living style guide) that renders every token and component state. Storybook is optional.

---

## 9. Build plan for Claude Code (Phase 1)

| # | Milestone | Done when |
|---|---|---|
| **M0** | Scaffold: monorepo, Docker Compose, Drizzle schema plus migrations, seed (20 fake projects across all stages, 3 sample plan PDFs, 5 users across roles), Auth.js with a dev login, CI (typecheck, lint, test) | `docker compose up` gives a logged-in app showing seed data |
| **M1** | Design system: tokens, Tailwind preset, primitives, domain components, `/design` route, light/dark, contrast test | Every component renders in every state on `/design` |
| **M2** | Lifecycle core: state machine plus guards (unit-tested), Pipeline board/table, Project detail, activity log, audit log | Moving a card enforces guards and writes activity |
| **M3** | Doc Intel and Radar: upload/ingest → OCR/text → keyword hits → LLM extraction (mock and live) → rules → score → Radar inbox → ExtractionReview | A seed plan PDF yields a scored opportunity with page-linked evidence |
| **M4** | Follow-up Engine: SLA jobs, quote-age follow-ups, internal nudges, composer, mock mail send, daily digest job and template | Advancing the clock in tests produces the correct follow-ups and digest |
| **M5** | PDS generator and auto-foldering (mock FileStore) | Recording a PO generates the PDS PDF and files it |
| **M6** | Adapter hardening: every adapter has `mock` and `live` stubs with README auth steps; ConstructConnect email-parse fallback; Salesforce report-CSV fallback; adapter status page; Forecast view | App runs fully on mocks; flipping a flag to `live` only needs credentials |

**Testing:** Vitest for `packages/core` (state machine, rules, scoring, dedupe) with high coverage; Pytest for doc-intel against fixture PDFs; Playwright smoke tests for Radar → review → qualify → quote → follow-up.

**Env (`.env.example`):**
```
DATABASE_URL=
AUTH_SECRET=
AUTH_ENTRA_ID= / AUTH_ENTRA_SECRET= / AUTH_ENTRA_TENANT=
ANTHROPIC_API_KEY=
LLM_MODE=mock|live|off
ADAPTER_CONSTRUCTCONNECT=mock|email|live
ADAPTER_SALESFORCE=mock|report|live
SF_LOGIN_URL= / SF_CLIENT_ID= / SF_USERNAME= / SF_PRIVATE_KEY_PATH=
ADAPTER_GRAPH=mock|live
GRAPH_TENANT_ID= / GRAPH_CLIENT_ID= / GRAPH_CLIENT_SECRET= / GRAPH_MAILBOX=
ADAPTER_FILESTORE=local|sharepoint
SHAREPOINT_SITE_ID= / SHAREPOINT_DRIVE_ID=
WEBSITE_WEBHOOK_SECRET=
DIGEST_CRON="0 7 * * 1-5"
TZ=America/New_York
```

---

## 10. Security & hosting (input for Josh's review)

- **Deployment modes:** (a) inside the client's tenant (Azure / on-prem Docker), or (b) GFW-hosted single-tenant. The code must not change between the two [O: decision by GeoQuest IT].
- **Identity:** Entra ID SSO, role-based access (admin, sales, engineering, leadership, plant_viewer). Least-privilege Graph scopes (`Sites.Selected`, a shared mailbox only).
- **Data:** plan sets are mostly public bid documents. Quotes, pricing and POs are commercially sensitive. Encrypt at rest (DB and file store) and in transit. Keep secrets in a vault (Azure Key Vault / Docker secrets), never in the repo.
- **AI:** calls go through the API only, with no consumer tools. Send only the text pages needed. Log the model and prompt version for every call. Confirm the provider's data-retention terms with IT [O]. An `LLM_MODE=off` setting must still leave a working app.
- **Audit:** every write and every outbound send is recorded in `audit_log`.
- **Parent-company caution about AI** is real [C], so the security one-pager should lead with these controls.

---

## 11. Phase 2 (design for, don't build)

- **Takeoff Assist:** match plan view to cross section, pull slope and area, add toe/top trench and bench allowances, then produce a draft quantity for Nelson to approve. DXF read/write through ezdxf. Shop-drawing prep (strip measurements for the plant) [C].
- **Bi-directional Salesforce sync** and writing directly into the inquiry/engineering queue [C].
- **Outreach engine:** target lists (marine, ports, utilities, power, landfills, DOT), portfolio and case-study sequences, lunch-and-learn booking, ACB/riprap displacement campaigns [C].
- **Production status feed** from the Franklin plant, with automatic customer ship-readiness emails [C]. This depends on plant systems [O].
- **Hydraulic simulator** for the portfolio (Three.js): pick a scenario and product, then visualize the flow. This is a marketing asset [C, idea].
- **Rollout pattern for other Vinci/GeoQuest units** [C]: multi-tenant flag, configurable keyword packs.

---

## 12. Open questions blocking go-live

| # | Question | Owner | Blocks |
|---|---|---|---|
| 1 | Salesforce access: API Connected App or report export? Who approves? | GeoQuest IT / SF team | Live Salesforce sync |
| 2 | ConstructConnect plan and API/export options; current saved searches and keywords | Client sales | Live ingest |
| 3 | Hosting requirement: inside the client tenant or GFW-hosted? M365/Entra tenant details | GeoQuest IT | Deploy, SSO |
| 4 | Final keyword list, competitor names, product names, territories/regions | Client sales | Scoring quality |
| 5 | 5–10 labeled historical projects (yes/no, with takeoff/quote/PDS) | Client | Tuning and acceptance tests |
| 6 | PDS template, quote template, folder conventions | Emily | M5 |
| 7 | Baselines: hours/week on plan review and admin; time per takeoff | Client | ROI proof |
| 8 | Brand assets (logo, colors, type) | Client / GeoQuest marketing | Theming the design system |
| 9 | Data-retention and AI policy requirements from Vinci | GeoQuest IT | Security sign-off |

---

## 13. Phase 1 acceptance criteria

1. A new ConstructConnect-sourced project (or uploaded plan set) is scanned, scored and in the digest **within 24 hours of ingest**, with page-linked evidence.
2. Direct-spec projects always qualify. Value-engineered projects under 20,000 sq ft are filtered out by default.
3. No quote passes 14 days without a follow-up being drafted and surfaced to its owner.
4. Recording a PO produces a complete Project Data Sheet with no re-keying.
5. Leadership can see a monthly weighted forecast by product type.
6. The app runs fully on mocks, and switching any adapter to live needs only credentials and a flag.
7. No customer-facing email or Salesforce write happens without a human click.
