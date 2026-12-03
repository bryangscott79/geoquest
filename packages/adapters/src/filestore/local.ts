import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import type { FileStore } from "./interface";

/** Local-disk FileStore (dev, and on-prem deployments with a mounted volume). */
export function createLocalFileStore(root: string): FileStore {
  const abs = path.resolve(root);
  const safe = (p: string) => {
    const full = path.resolve(abs, p);
    if (!full.startsWith(abs + path.sep) && full !== abs) throw new Error("Path escapes storage root");
    return full;
  };
  const toRef = (rel: string) => `local:${rel.split(path.sep).join("/")}`;
  const fromRef = (ref: string) => {
    if (!ref.startsWith("local:")) throw new Error(`Not a local ref: ${ref}`);
    return ref.slice("local:".length);
  };
  const link = (ref: string) => `/api/files/${encodeURIComponent(fromRef(ref))}`;
  return {
    mode: "local",
    async ensureProjectFolder(folder, subfolders) {
      for (const s of subfolders) await mkdir(safe(path.join("projects", folder, s)), { recursive: true });
      const ref = toRef(path.join("projects", folder));
      return { ref, url: `/files/${encodeURIComponent(folder)}` };
    },
    async put(folder, subfolder, filename, bytes) {
      const rel = path.join("projects", folder, subfolder, filename.replace(/[\\/]/g, "_"));
      await mkdir(path.dirname(safe(rel)), { recursive: true });
      await writeFile(safe(rel), bytes);
      const ref = toRef(rel);
      return { ref, url: link(ref), size: bytes.byteLength };
    },
    async get(ref) {
      return new Uint8Array(await readFile(safe(fromRef(ref))));
    },
    localPath(ref) {
      return ref.startsWith("local:") ? safe(fromRef(ref)) : null;
    },
    link,
  };
}
