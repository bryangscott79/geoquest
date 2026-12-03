# ConstructConnect adapter

| `ADAPTER_CONSTRUCTCONNECT` | Behaviour |
|---|---|
| `mock` (default) | Feed of the seeded plan sets plus two new projects; PDFs generated on the fly. |
| `email` | Parses saved-search alert emails in the Graph mailbox (from contains `constructconnect`). Plan sets are uploaded manually. In mock mail mode, drop JSON messages in `<STORAGE_DIR>/inbox/`. |
| `live` | Partner/API access — **open question #2**. `live.ts` is a stub with placeholder endpoints that fails loudly if `CONSTRUCTCONNECT_API_URL` / `CONSTRUCTCONNECT_API_KEY` are missing. |

Every poll runs normalize → dedupe (`dedupe_key` + pg_trgm similarity) → project + documents → scan, and is recorded in `integration_runs`.

## To go live
Confirm with the client's ConstructConnect rep: plan tier, whether API/partner access or bulk export is available, rate limits, document download rights. Then fill in the endpoint shapes in `live.ts` (interface stays the same) and set the two env vars. Until then use `email` with their existing saved searches.

Alert email format parsed (`parseAlertEmail`): blocks of `Project:`, `Location: City, ST`, `Bid Date:`, `Owner:`, `Project ID:`, `Stage:`, `Link:`.
