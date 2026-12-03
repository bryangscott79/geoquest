import type { FileStore } from "./interface";
import { graphFetch, type GraphConfig } from "../graph";

/**
 * SharePoint FileStore via Microsoft Graph (`Sites.Selected` on one site only).
 * Files land in <drive>/Groundwork/<project folder>/<subfolder>/<file>.
 */
export function createSharePointFileStore(cfg: GraphConfig & { siteId: string; driveId: string; root?: string }): FileStore {
  const base = `/sites/${cfg.siteId}/drives/${cfg.driveId}`;
  const rootDir = cfg.root ?? "Groundwork";
  const enc = (p: string) => p.split("/").map(encodeURIComponent).join("/");
  const cache = new Map<string, string>(); // ref -> webUrl

  async function ensureFolder(pathStr: string): Promise<{ id: string; webUrl: string }> {
    const parts = pathStr.split("/");
    let parent = "root";
    let item: { id: string; webUrl: string } = { id: "root", webUrl: "" };
    for (const name of parts) {
      const existing = await graphFetch(cfg, `${base}/items/${parent}/children?$filter=name eq '${name.replace(/'/g, "''")}'`);
      const found = (existing as { value: Array<{ id: string; webUrl: string; folder?: unknown }> }).value.find((v) => v.folder);
      item = found ?? ((await graphFetch(cfg, `${base}/items/${parent}/children`, {
        method: "POST",
        body: JSON.stringify({ name, folder: {}, "@microsoft.graph.conflictBehavior": "fail" }),
      })) as { id: string; webUrl: string });
      parent = item.id;
    }
    return item;
  }

  return {
    mode: "sharepoint",
    async ensureProjectFolder(folder, subfolders) {
      const top = await ensureFolder(`${rootDir}/${folder}`);
      for (const s of subfolders) await ensureFolder(`${rootDir}/${folder}/${s}`);
      return { ref: `sp:${top.id}`, url: top.webUrl };
    },
    async put(folder, subfolder, filename, bytes, mime = "application/octet-stream") {
      const p = `${rootDir}/${folder}/${subfolder}/${filename}`;
      // Simple upload ≤ 4 MB; larger files use an upload session.
      let item: { id: string; webUrl: string; size: number };
      if (bytes.byteLength <= 4 * 1024 * 1024) {
        item = (await graphFetch(cfg, `${base}/root:/${enc(p)}:/content`, { method: "PUT", body: Buffer.from(bytes), headers: { "content-type": mime } })) as typeof item;
      } else {
        const session = (await graphFetch(cfg, `${base}/root:/${enc(p)}:/createUploadSession`, { method: "POST", body: "{}" })) as { uploadUrl: string };
        const chunk = 5 * 320 * 1024;
        let last: Response | null = null;
        for (let i = 0; i < bytes.byteLength; i += chunk) {
          const part = bytes.subarray(i, Math.min(i + chunk, bytes.byteLength));
          last = await fetch(session.uploadUrl, {
            method: "PUT",
            headers: { "content-range": `bytes ${i}-${i + part.byteLength - 1}/${bytes.byteLength}` },
            body: Buffer.from(part),
          });
        }
        item = (await last!.json()) as typeof item;
      }
      const ref = `sp:${item.id}`;
      cache.set(ref, item.webUrl);
      return { ref, url: item.webUrl, size: item.size };
    },
    async get(ref) {
      const res = (await graphFetch(cfg, `${base}/items/${ref.slice(3)}/content`, {}, true)) as Response;
      return new Uint8Array(await res.arrayBuffer());
    },
    localPath() {
      return null;
    },
    link(ref) {
      return cache.get(ref) ?? `/api/files/sp/${encodeURIComponent(ref.slice(3))}`;
    },
  };
}
