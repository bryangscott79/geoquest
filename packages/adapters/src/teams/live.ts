import type { TeamsAdapter } from "./interface";

/** Teams via incoming webhook / Workflows URL (Adaptive Card). */
export function createWebhookTeams(defaultWebhook: string): TeamsAdapter {
  return {
    mode: "live",
    async notify(target, card) {
      const url = target.webhookUrl ?? defaultWebhook;
      const res = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          type: "message",
          attachments: [
            {
              contentType: "application/vnd.microsoft.card.adaptive",
              content: {
                type: "AdaptiveCard",
                version: "1.4",
                body: [
                  { type: "TextBlock", size: "Medium", weight: "Bolder", text: card.title, wrap: true },
                  { type: "TextBlock", text: card.text, wrap: true },
                  ...(card.facts?.length ? [{ type: "FactSet", facts: card.facts.map((f) => ({ title: f.name, value: f.value })) }] : []),
                ],
                actions: card.url ? [{ type: "Action.OpenUrl", title: "Open in Groundwork", url: card.url }] : [],
              },
            },
          ],
        }),
      });
      if (!res.ok) throw new Error(`Teams webhook ${res.status}`);
    },
  };
}
