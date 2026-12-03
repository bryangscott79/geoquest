# LLM adapter (Anthropic)

Used for two things only: **structured extraction** of plan text (`extractPlan`) and **drafting emails** (`draft`). Scoring, routing, follow-up timing and the lifecycle are deterministic code and never call the model.

| `LLM_MODE` | Behaviour |
|---|---|
| `mock` (default) | Deterministic regex extractor (`@gw/core` `heuristicExtract`) + email templates, labelled `mock-llm`. |
| `off` | Same deterministic path, labelled `deterministic`. The app is fully usable with no AI. |
| `live` | Anthropic Messages API via `@anthropic-ai/sdk` (`live.ts`). |

## Live setup
1. Create an API key in the Anthropic Console under an organization/workspace GeoQuest IT approves. Set `ANTHROPIC_API_KEY` (vault, not repo) and `LLM_MODE=live`. Optional `LLM_MODEL` (default `claude-opus-5-5`).
2. Confirm data-retention terms with IT (open question #9). API traffic is not used for training by default; ask Anthropic about zero-data-retention if Vinci policy requires it.

## Controls
- Only the top-N keyword-dense pages (+ title pages) are sent — never the full plan set. Quotes, pricing and POs are never sent for extraction.
- Output is constrained with structured outputs and re-validated with Zod (`PlanExtractionSchema`, `DraftSchema`).
- Server-side fallback (`fallbacks: "default"`) retries a policy decline on a fallback model; a remaining `refusal` raises `LlmRefusalError` and the scan falls back to keyword scoring.
- Every call (success or failure) is written to `llm_calls` with model, prompt version (`PROMPT_VERSIONS`), token counts and stop reason.
- Extractions start as `draft` and drafts are never sent without a human click.
