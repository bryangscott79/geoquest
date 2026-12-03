import Link from "next/link";
import { KanbanSquare, Table2 } from "lucide-react";
import { Button, cn } from "@gw/ui";
import { requireActor, can } from "@/lib/session";
import { pipelineProjects, userMap } from "@/lib/queries";
import { PageHeader } from "@/components/page-header";
import { PipelineBoard } from "@/components/pipeline/board";
import { PipelineTable } from "@/components/pipeline/table";
import type { PipelineItem } from "@/components/pipeline/types";

export const metadata = { title: "Pipeline" };

export default async function PipelinePage({ searchParams }: { searchParams: Promise<{ view?: string; q?: string; owner?: string; closed?: string }> }) {
  const a = await requireActor();
  const sp = await searchParams;
  const view = sp.view === "table" ? "table" : "board";
  const [rows, um] = await Promise.all([pipelineProjects({ q: sp.q, owner: sp.owner, includeClosed: sp.closed === "1" || view === "table" }), userMap()]);
  const items: PipelineItem[] = rows.map((p) => {
    const q = (p.qualification ?? {}) as { urgency?: string; tier?: string; qualified?: boolean };
    return {
      id: p.id, number: p.number, name: p.name, city: p.city, state: p.state, stage: p.stage, score: p.score, specStatus: p.specStatus,
      estValueUsd: p.estValueUsd, sqFt: p.estSqFt, bidDate: p.bidDate, owner: p.assignedTo ? (um.byId.get(p.assignedTo)?.name ?? null) : null,
      ownerId: p.assignedTo, urgency: q.urgency ?? null, tier: q.tier ?? null, productTypes: p.productTypes, source: p.source,
      updatedAt: p.updatedAt.toISOString(), stageEnteredAt: p.stageEnteredAt.toISOString(),
    };
  });
  const tab = (v: string) => {
    const u = new URLSearchParams();
    if (v !== "board") u.set("view", v);
    if (sp.q) u.set("q", sp.q);
    if (sp.owner) u.set("owner", sp.owner);
    return `/pipeline${u.size ? `?${u}` : ""}`;
  };
  return (
    <>
      <PageHeader
        title="Pipeline"
        description="Work we're chasing → work we have → follow it through. Stage moves are checked against the lifecycle rules (no Quoted without a quote; no Sent to plant without a PDS and approved drawings)."
        actions={
          <div className="flex rounded-md border border-border-strong p-0.5" role="tablist" aria-label="View">
            {[
              { v: "board", l: "Board", i: KanbanSquare },
              { v: "table", l: "Table", i: Table2 },
            ].map((t) => (
              <Button key={t.v} asChild size="sm" variant={view === t.v ? "primary" : "ghost"} className={cn(view === t.v && "shadow-none")}>
                <Link href={tab(t.v)} role="tab" aria-selected={view === t.v}><t.i /> {t.l}</Link>
              </Button>
            ))}
          </div>
        }
      />
      <form className="mb-4 flex flex-wrap items-center gap-2" role="search">
        {view === "table" && <input type="hidden" name="view" value="table" />}
        <input name="q" defaultValue={sp.q} placeholder="Filter by name, number or city" className="h-9 w-72 rounded-md border border-border-strong bg-surface px-3 text-sm" aria-label="Filter projects" />
        <select name="owner" defaultValue={sp.owner ?? ""} className="h-9 rounded-md border border-border-strong bg-surface px-2 text-sm" aria-label="Owner">
          <option value="">All owners</option>
          {um.list.filter((u) => ["sales", "leadership", "admin"].includes(u.role)).map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
        </select>
        <Button type="submit" size="sm">Apply</Button>
        {(sp.q || sp.owner) && <Button asChild size="sm" variant="ghost"><Link href={tab(view)}>Clear</Link></Button>}
      </form>
      {view === "board" ? <PipelineBoard items={items} readOnly={!can.edit(a)} /> : <PipelineTable items={items} />}
    </>
  );
}
