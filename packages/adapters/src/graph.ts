/** Minimal Microsoft Graph client (client-credentials flow). Least-privilege scopes only. */
export interface GraphConfig {
  tenantId: string;
  clientId: string;
  clientSecret: string;
}

let token: { value: string; exp: number } | null = null;

export async function graphToken(cfg: GraphConfig): Promise<string> {
  if (token && token.exp > Date.now() + 60_000) return token.value;
  const res = await fetch(`https://login.microsoftonline.com/${cfg.tenantId}/oauth2/v2.0/token`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: cfg.clientId,
      client_secret: cfg.clientSecret,
      scope: "https://graph.microsoft.com/.default",
      grant_type: "client_credentials",
    }),
  });
  if (!res.ok) throw new Error(`Graph token ${res.status}: ${await res.text()}`);
  const j = (await res.json()) as { access_token: string; expires_in: number };
  token = { value: j.access_token, exp: Date.now() + j.expires_in * 1000 };
  return token.value;
}

export async function graphFetch(cfg: GraphConfig, path: string, init: RequestInit = {}, raw = false): Promise<unknown> {
  const t = await graphToken(cfg);
  const res = await fetch(`https://graph.microsoft.com/v1.0${path}`, {
    ...init,
    headers: { authorization: `Bearer ${t}`, "content-type": "application/json", ...(init.headers ?? {}) },
  });
  if (!res.ok) throw new Error(`Graph ${init.method ?? "GET"} ${path} → ${res.status}: ${await res.text()}`);
  if (raw) return res;
  if (res.status === 202 || res.status === 204) return {};
  return res.json();
}
