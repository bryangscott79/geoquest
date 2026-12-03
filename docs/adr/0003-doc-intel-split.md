# ADR 0003 — Doc Intel split: Python for text/OCR, TypeScript for scanning and extraction

**Status:** Accepted · 2026-12-03

## Context
The architecture doc places the keyword pass and LLM extraction inside the Python doc-intel worker. Python has the best PDF/OCR tooling (PyMuPDF, Tesseract). But scoring rules, keyword weights and LLM logging already live in TypeScript.

## Decision
`services/doc-intel` does one thing: **PDF → per-page text**, page by page (so 400+ page sets stream), with Tesseract OCR for pages with almost no text layer. It only reads files under `STORAGE_DIR`.

The TypeScript services do the rest: keyword hits (`@gw/core scanPages`), top-N page selection, LLM extraction via `LLMProvider`, rules and scoring.

When the Python service isn't running, an in-process pdf.js fallback (`DOC_INTEL_URL` unset) extracts text without OCR.

## Consequences
- One keyword/scoring implementation, tested once; one LLM call log (`llm_calls`) with prompt versions.
- The Python service is small, stateless and easy for IT to review; no API keys live there.
- Page text is stored in `document_pages`, so rescans after keyword changes don't need re-OCR (future optimisation).
