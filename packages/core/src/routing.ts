import type { SizeTier } from "./rules";

/**
 * Routing: territory → owner. The territory map is [O] (open) — supplied in Settings.
 * Megas also notify leadership.
 */

export interface Territory {
  name: string;
  states: string[];
  ownerId: string;
}

export interface RouteResult {
  assignedTo: string | null;
  territory: string | null;
  notify: string[];
  reason: string;
}

export function route(
  p: { state?: string | null; tier: SizeTier },
  territories: Territory[],
  opts: { fallbackOwnerId?: string | null; leadershipIds?: string[] } = {},
): RouteResult {
  const st = p.state?.toUpperCase();
  const t = st ? territories.find((x) => x.states.map((s) => s.toUpperCase()).includes(st)) : undefined;
  const notify = p.tier === "mega" ? [...(opts.leadershipIds ?? [])] : [];
  if (t) return { assignedTo: t.ownerId, territory: t.name, notify, reason: `${st} is in ${t.name}` };
  return {
    assignedTo: opts.fallbackOwnerId ?? null,
    territory: null,
    notify,
    reason: st ? `No territory covers ${st}; routed to default owner` : "No location; routed to default owner",
  };
}
