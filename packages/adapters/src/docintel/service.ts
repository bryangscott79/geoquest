import type { DocIntel, TextResult } from "./interface";

/** HTTP client for services/doc-intel (FastAPI, PyMuPDF + Tesseract OCR fallback). */
export function createServiceDocIntel(baseUrl: string): DocIntel {
  const url = baseUrl.replace(/\/$/, "");
  return {
    mode: "service",
    async extractText(file) {
      const res = await fetch(`${url}/extract`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ path: file.path, filename: file.filename }),
        signal: AbortSignal.timeout(15 * 60_000),
      });
      if (!res.ok) throw new Error(`doc-intel ${res.status}: ${await res.text()}`);
      const data = (await res.json()) as { pages: Array<{ page: number; text: string; ocr: boolean }>; page_count: number; engine: string };
      return { pages: data.pages, pageCount: data.page_count, engine: data.engine } satisfies TextResult;
    },
    async health() {
      try {
        const r = await fetch(`${url}/health`, { signal: AbortSignal.timeout(3000) });
        const j = (await r.json()) as { ok: boolean; ocr: boolean };
        return { ok: r.ok && j.ok, detail: `service ${url}${j.ocr ? " · OCR ready" : " · OCR unavailable"}` };
      } catch (e) {
        return { ok: false, detail: `service ${url} unreachable: ${(e as Error).message}` };
      }
    },
  };
}
