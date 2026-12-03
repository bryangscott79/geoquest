# Mail adapter (Microsoft Graph)

| `ADAPTER_GRAPH` | Behaviour |
|---|---|
| `mock` (default) | `sendMail` writes `<STORAGE_DIR>/outbox/*.eml` (open in any mail client). `listInbox` reads `<STORAGE_DIR>/inbox/*.json` (`{id, from, subject, receivedAt, bodyText}`). |
| `live` | Sends from / reads the shared mailbox `GRAPH_MAILBOX` via Graph. |

Customer-facing mail is only sent after a user clicks **Send** in the Follow-up composer.

## Live setup (scoped to one shared mailbox)
1. Use the Groundwork app registration (see `filestore/README.md`). Add Graph **Application** permissions `Mail.Send` and `Mail.Read`; grant admin consent.
2. Restrict the app to the shared mailbox with an Exchange **ApplicationAccessPolicy** (Exchange Online PowerShell):
   ```powershell
   New-DistributionGroup -Name "Groundwork Mailboxes" -Type Security -Members sales@geoquest.example
   New-ApplicationAccessPolicy -AppId <client-id> -PolicyScopeGroupId "Groundwork Mailboxes" -AccessRight RestrictAccess -Description "Groundwork: shared mailbox only"
   Test-ApplicationAccessPolicy -Identity sales@geoquest.example -AppId <client-id>
   ```
   (Exchange RBAC for Applications is the newer equivalent; either satisfies least privilege.)
3. Set `GRAPH_TENANT_ID`, `GRAPH_CLIENT_ID`, `GRAPH_CLIENT_SECRET`, `GRAPH_MAILBOX`, `ADAPTER_GRAPH=live`.
