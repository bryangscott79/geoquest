export interface TeamsCard {
  title: string;
  text: string;
  url?: string;
  facts?: Array<{ name: string; value: string }>;
}

export interface TeamsAdapter {
  readonly mode: "mock" | "live";
  notify(target: { webhookUrl?: string; userEmail?: string }, card: TeamsCard): Promise<void>;
}
