# Doc Intel adapter (PDF → per-page text)

| Mode | Selected by | Behaviour |
|---|---|---|
| `local` | `DOC_INTEL_URL` unset | In-process pdf.js (`unpdf`). No OCR — scanned pages come back empty. |
| `service` | `DOC_INTEL_URL=http://doc-intel:8001` | Calls `services/doc-intel` (FastAPI + PyMuPDF, Tesseract OCR fallback for pages with < 20 chars of text). |

The service only reads files under its `STORAGE_DIR` (path traversal and symlink escapes are rejected), so web, worker and doc-intel must share the same storage volume. With SharePoint storage the worker first copies the file to `<STORAGE_DIR>/tmp`.

No credentials. Keyword scanning and LLM extraction happen in TypeScript (see `docs/adr/0003-doc-intel-split.md`).
