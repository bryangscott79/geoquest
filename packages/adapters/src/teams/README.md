# Teams adapter

Internal nudges ("Sales is waiting on you") as Adaptive Cards. In-app notifications always fire regardless of mode.

| Selected by | Behaviour |
|---|---|
| `TEAMS_WEBHOOK_URL` unset | `mock`: logs only. |
| `TEAMS_WEBHOOK_URL` set | `live`: posts an Adaptive Card to the webhook. |

## Live setup
In the target Teams channel: **Workflows → "Post to a channel when a webhook request is received"** (the Office 365 connector replacement). Copy the URL into `TEAMS_WEBHOOK_URL` (treat it as a secret). No Graph permissions needed. Per-user chat delivery via Graph (`Chat.Create`, `ChatMessage.Send`) is a Phase 2 option.
