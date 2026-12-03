import { readFile } from "node:fs/promises";
import { extractText, getDocumentProxy } from "unpdf";
import type { DocIntel } from "./interface";

/**
 * In-process text extraction (pdf.js via unpdf). No OCR — scanned pages come back
 * empty and are flagged so a reviewer knows. Used when the Python service isn't running.
 */
export function createLocalDocIntel(): DocIntel {
  return {
    mode: "local",
    async extractText(file) {
      const buf = new Uint8Array(await readFile(file.path));
      const pdf = await getDocumentProxy(buf);
      const { text, totalPages } = await extractText(pdf, { mergePages: false });
      const pages = (text as string[]).map((t, i) => ({ page: i + 1, text: t ?? "", ocr: false }));
      return { pages, pageCount: totalPages, engine: "unpdf" };
    },
    async health() {
      return { ok: true, detail: "in-process pdf.js (no OCR)" };
    },
  };
}
