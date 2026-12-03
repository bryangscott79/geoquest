import postgres from "postgres";
import type { FileStore } from "./interface";

/**
 * Postgres-backed FileStore for hosts with no persistent disk (Vercel, other serverless).
 * Same ref/link shape as local ("db:projects/<folder>/<sub>/<file>" → /api/files/...).
 * Fine for demo and pilot volumes; production keeps files in SharePoint (ADAPTER_FILESTORE=sharepoint).
 */
export function createDbFileStore(databaseUrl: string): FileStore {
  const g = globalThis as unknown as { __gwFilesSql?: postgres.Sql };
  const sql = () => (g.__gwFilesSql ??= postgres(databaseUrl, { max: 2, onnotice: () => {}, prepare: !/pooler|pgbouncer/.test(databaseUrl) }));
  const clean = (s: string) => s.replace(/[\\/]/g, "_").replace(/\.\./g, "_");
  const fromRef = (ref: string) => {
    if (!ref.startsWith("db:")) throw new Error(`Not a db ref: ${ref}`);
    return ref.slice(3);
  };
  const link = (ref: string) => `/api/files/${encodeURIComponent(fromRef(ref))}`;
  return {
    mode: "local",
    async ensureProjectFolder(folder) {
      return { ref: `db:projects/${clean(folder)}`, url: "" };
    },
    async put(folder, subfolder, filename, bytes, mime) {
      const ref = `db:projects/${clean(folder)}/${clean(subfolder)}/${clean(filename)}`;
      const buf = Buffer.from(bytes);
      await sql()`
        INSERT INTO file_blobs (ref, bytes, mime, size) VALUES (${ref}, ${buf}, ${mime ?? null}, ${buf.byteLength})
        ON CONFLICT (ref) DO UPDATE SET bytes = EXCLUDED.bytes, mime = EXCLUDED.mime, size = EXCLUDED.size, created_at = now()`;
      return { ref, url: link(ref), size: buf.byteLength };
    },
    async get(ref) {
      const rows = await sql()<{ bytes: Buffer }[]>`SELECT bytes FROM file_blobs WHERE ref = ${ref}`;
      if (!rows[0]) throw new Error(`File not found: ${ref}`);
      return new Uint8Array(rows[0].bytes);
    },
    localPath() {
      return null;
    },
    link,
  };
}
