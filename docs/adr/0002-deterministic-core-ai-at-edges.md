# ADR 0002 — Deterministic core, AI only at the edges

**Status:** Accepted · 2026-12-03

## Context
The parent company is cautious about AI [C]. Scoring and follow-up timing must be explainable and testable. Plan sets are long and inconsistent, which is where language models help.

## Decision
- **Deterministic (pure TS in `packages/core`, unit-tested):** lifecycle state machine and guards, qualification rules, 0–100 scoring with a stored per-factor breakdown, dedupe, routing, follow-up timing, forecast, PDS assembly.
- **AI (behind `LLMProvider`):** structured extraction from the top keyword-dense pages, and drafting follow-up emails. Nothing else.
- **Human checkpoint** before AI output reaches a customer or the system of record: extractions are `draft` until reviewed field by field; drafted emails are sent only by a user click.
- `LLM_MODE=off` keeps a fully working app: a regex extractor (`heuristicExtract`) and email templates replace the model.

## Consequences
- Every score can be explained ("why it scored") and reproduced in tests by advancing a clock.
- The model can be swapped or turned off without touching business logic.
- Extraction quality in `off` mode is lower; reviewers fill gaps in the ExtractionReview UI.
