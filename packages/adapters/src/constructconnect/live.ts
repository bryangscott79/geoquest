import type { ConstructConnectAdapter } from "./interface";

/**
 * Live ConstructConnect access — method still open [O] (partner API vs. export).
 * This stub keeps the interface and fails loudly with the next step, so flipping the
 * flag without credentials can't silently drop leads. See README.md.
 */
export function createLiveConstructConnect(cfg: { baseUrl?: string; apiKey?: string }): ConstructConnectAdapter {
  const ready = Boolean(cfg.baseUrl && cfg.apiKey);
  const notReady = async (): Promise<never> => {
    throw new Error("ConstructConnect live access is not configured (CONSTRUCTCONNECT_API_URL / CONSTRUCTCONNECT_API_KEY). Use ADAPTER_CONSTRUCTCONNECT=email until partner access is granted.");
  };
  if (!ready) return { mode: "live", listNewProjects: notReady, getProject: notReady, listDocuments: notReady, downloadDocument: notReady };
  const get = async (path: string) => {
    const r = await fetch(`${cfg.baseUrl}${path}`, { headers: { authorization: `Bearer ${cfg.apiKey}` } });
    if (!r.ok) throw new Error(`ConstructConnect ${path} → ${r.status}`);
    return r;
  };
  // Endpoint shapes are placeholders until the partner contract defines them.
  return {
    mode: "live",
    async listNewProjects(since) {
      return (await (await get(`/projects?updatedSince=${since.toISOString()}`)).json()) as never;
    },
    async getProject(id) {
      return (await (await get(`/projects/${id}`)).json()) as never;
    },
    async listDocuments(id) {
      return (await (await get(`/projects/${id}/documents`)).json()) as never;
    },
    async downloadDocument(ref) {
      return new Uint8Array(await (await get(`/documents/${ref}/content`)).arrayBuffer());
    },
  };
}
