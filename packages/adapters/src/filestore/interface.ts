export interface StoredFile {
  /** Opaque reference persisted in the DB (e.g. "local:GQ-26-0001/01 Plans & Specs/x.pdf"). */
  ref: string;
  /** Browser-openable link (app route for local, SharePoint web URL in prod). */
  url: string;
  size: number;
}

export interface FileStore {
  readonly mode: "local" | "sharepoint";
  ensureProjectFolder(folderName: string, subfolders: readonly string[]): Promise<{ ref: string; url: string }>;
  put(folderName: string, subfolder: string, filename: string, bytes: Uint8Array, mime?: string): Promise<StoredFile>;
  get(ref: string): Promise<Uint8Array>;
  /** Local absolute path when available (doc-intel reads files directly). */
  localPath(ref: string): string | null;
  link(ref: string): string;
}
