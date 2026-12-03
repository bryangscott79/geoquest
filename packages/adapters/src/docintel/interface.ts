export interface PageText {
  page: number;
  text: string;
  ocr: boolean;
}

export interface TextResult {
  pages: PageText[];
  pageCount: number;
  engine: string;
}

/** PDF → per-page text. OCR fallback lives in the Python service. */
export interface DocIntel {
  readonly mode: "service" | "local";
  extractText(file: { path: string; filename: string }): Promise<TextResult>;
  health(): Promise<{ ok: boolean; detail: string }>;
}
