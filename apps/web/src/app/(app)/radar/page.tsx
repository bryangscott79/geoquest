import { Radar as RadarIcon, Sparkles, ClipboardCheck, Gem } from "lucide-react";
import { StatTile } from "@gw/ui";
import { requireActor, can } from "@/lib/session";
import { radarData, userMap } from "@/lib/queries";
import { PageHeader } from "@/components/page-header";
import { RadarList, type RadarItem } from "@/components/radar/radar-list";
import { NewOpportunity } from "@/components/radar/new-opportunity";

export const metadata = { title: "Radar" };

export default async function RadarPage() {
  const a = await requireActor();
  const [rows, um] = await Promise.all([radarData(), userMap()]);
  const dayAgo = Date.now() - 86_400_000;
  const items: RadarItem[] = rows.map((p) => {
    const q = (p.qualification ?? {}) as { qualified?: boolean; tier?: string; urgency?: string; reasons?: string[]; valueUsd?: number | null; daysToBid?: number | null };
    return {
      id: p.id,
      number: p.number,
      name: p.name,
      city: p.city,
      state: p.state,
      stage: p.stage,
      score: p.score,
      breakdown: Array.isArray(p.scoreBreakdown) ? Object.fromEntries((p.scoreBreakdown as Array<{ label: string; points: number }>).map((f) => [f.label, f.points])) : undefined,
      specStatus: p.specStatus,
      estValueUsd: p.estValueUsd ?? q.valueUsd ?? null,
      sqFt: p.estSqFt,
      bidDate: p.bidDate,
      owner: p.assignedTo ? (um.byId.get(p.assignedTo)?.name ?? null) : null,
      ownerId: p.assignedTo,
      urgency: q.urgency ?? null,
      qualified: !!q.qualified,
      tier: q.tier ?? null,
      reasons: q.reasons ?? [],
      source: p.source,
      isNew: p.createdAt.getTime() > dayAgo,
      draftExtractionId: p.draftExtractionId,
      scanning: p.scanning,
    };
  });
  const qualified = items.filter((i) => i.qualified);
  const awaiting = items.filter((i) => i.draftExtractionId);
  const megas = items.filter((i) => i.tier === "mega");
  const newToday = items.filter((i) => i.isNew);

  return (
    <>
      <PageHeader
        title="Opportunity Radar"
        description="Plans scanned, scored and routed. Direct-spec projects always qualify; value-engineering needs ≥ 20,000 sq ft. Nothing becomes a fact until someone reviews the extraction."
        actions={can.edit(a) ? <NewOpportunity /> : null}
      />
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="New in last 24h" value={newToday.length} icon={<Sparkles />} hint="from ConstructConnect, web & uploads" />
        <StatTile label="Qualified" value={qualified.length} icon={<RadarIcon />} hint={`of ${items.length} open leads`} />
        <StatTile label="Awaiting your review" value={awaiting.length} icon={<ClipboardCheck />} hint="AI drafts — human checkpoint" />
        <StatTile label="Mega (≥ $250K)" value={megas.length} icon={<Gem />} hint="leadership notified" />
      </div>
      <RadarList items={items} me={a.id!} />
    </>
  );
}
