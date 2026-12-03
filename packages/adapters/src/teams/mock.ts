import type { TeamsAdapter } from "./interface";

/** Mock Teams: no external call; in-app notifications still fire from the service layer. */
export function createMockTeams(log: (msg: string) => void = () => {}): TeamsAdapter {
  return {
    mode: "mock",
    async notify(target, card) {
      log(`[teams:mock] → ${target.userEmail ?? target.webhookUrl ?? "channel"}: ${card.title}`);
    },
  };
}
