# FileStore adapter (project folders and documents)

| `ADAPTER_FILESTORE` | Behaviour |
|---|---|
| `local` (default) | Files under `<STORAGE_DIR>/projects/<number> - <name> (<ST>)/<subfolder>/`. Served by the app at `/api/files/...`. |
| `sharepoint` | Microsoft Graph, files under `<drive>/Groundwork/<project folder>/...` |

`ensureProjectFolder` creates the standard tree (`01 Plans & Specs` … `09 Correspondence`) when a project reaches QUALIFIED.

## SharePoint setup (least privilege: `Sites.Selected`)
1. Entra ID → App registrations → New registration (single tenant), e.g. "Groundwork". Note tenant ID and client ID; create a client secret (or certificate).
2. API permissions → Microsoft Graph → **Application** → `Sites.Selected` → Grant admin consent. Do **not** grant `Sites.ReadWrite.All`.
3. Grant the app write access to the one site (SharePoint admin / Graph):
   `POST https://graph.microsoft.com/v1.0/sites/{site-id}/permissions` with
   `{"roles":["write"],"grantedToIdentities":[{"application":{"id":"<client-id>","displayName":"Groundwork"}}]}`
4. Find IDs: `GET /v1.0/sites/{hostname}:/sites/{site-path}` → `SHAREPOINT_SITE_ID`; `GET /v1.0/sites/{site-id}/drives` → `SHAREPOINT_DRIVE_ID`.
5. Set `GRAPH_TENANT_ID`, `GRAPH_CLIENT_ID`, `GRAPH_CLIENT_SECRET`, `SHAREPOINT_SITE_ID`, `SHAREPOINT_DRIVE_ID`, `ADAPTER_FILESTORE=sharepoint`.

Uploads ≤ 4 MB use a simple PUT; larger files use an upload session.
