"use client";
import Link from "next/link";
import { DataTable, ScoreBadge, SpecChip, StageBadge, UrgencyFlag, fmtUsd, fmtDate, fmtNum, fmtRelative, type Column } from "@gw/ui";
import { PRODUCT_LABEL, STAGES, type ProductType } from "@gw/core";
import type { PipelineItem } from "./types";

const cols: Column<PipelineItem>[] = [
  { key: "score", header: "Score", width: "64px", cell: (r) => <ScoreBadge score={r.score} size="sm" />, sortValue: (r) => r.score ?? -1 },
  { key: "name", header: "Project", cell: (r) => <Link href={`/projects/${r.id}`} className="font-medium hover:text-link hover:underline">{r.name}</Link>, sortValue: (r) => r.name.toLowerCase() },
  { key: "number", header: "No.", cell: (r) => <span className="num text-xs text-muted">{r.number}</span>, sortValue: (r) => r.number },
  { key: "loc", header: "Location", cell: (r) => [r.city, r.state].filter(Boolean).join(", ") || "—", sortValue: (r) => r.state ?? "" },
  { key: "stage", header: "Stage", cell: (r) => <StageBadge stage={r.stage} />, sortValue: (r) => STAGES.indexOf(r.stage) },
  { key: "spec", header: "Spec", cell: (r) => <SpecChip status={r.specStatus} />, sortValue: (r) => r.specStatus },
  { key: "value", header: "Value", align: "right", cell: (r) => fmtUsd(r.estValueUsd), sortValue: (r) => r.estValueUsd ?? -1 },
  { key: "sqft", header: "Sq ft", align: "right", cell: (r) => fmtNum(r.sqFt), sortValue: (r) => r.sqFt ?? -1 },
  { key: "bid", header: "Bid date", cell: (r) => <span className="flex items-center gap-2">{fmtDate(r.bidDate)} <UrgencyFlag urgency={r.urgency} /></span>, sortValue: (r) => r.bidDate ?? "9999" },
  { key: "owner", header: "Owner", cell: (r) => r.owner ?? <span className="text-muted">Unassigned</span>, sortValue: (r) => r.owner ?? "~" },
  { key: "product", header: "Product", defaultHidden: true, cell: (r) => r.productTypes.map((p) => PRODUCT_LABEL[p as ProductType] ?? p).join(", ") || "—" },
  { key: "source", header: "Source", defaultHidden: true, cell: (r) => <span className="capitalize">{r.source}</span>, sortValue: (r) => r.source },
  { key: "updated", header: "Updated", cell: (r) => <span className="text-xs text-muted">{fmtRelative(r.updatedAt)}</span>, sortValue: (r) => r.updatedAt },
];

export function PipelineTable({ items }: { items: PipelineItem[] }) {
  return (
    <DataTable
      id="pipeline"
      rows={items}
      columns={cols}
      rowHref={(r) => `/projects/${r.id}`}
      initialSort={{ key: "score", dir: "desc" }}
      bulkActions={(sel, clear) => (
        <>
          <a
            className="text-sm underline"
            href={`data:text/csv;charset=utf-8,${encodeURIComponent(["Number,Name,Stage,Value,SqFt,BidDate,Owner", ...sel.map((r) => [r.number, `"${r.name.replace(/"/g, '""')}"`, r.stage, r.estValueUsd ?? "", r.sqFt ?? "", r.bidDate ?? "", r.owner ?? ""].join(","))].join("\n"))}`}
            download="groundwork-projects.csv"
          >
            Export CSV
          </a>
          <button type="button" className="text-sm underline" onClick={clear}>Clear</button>
        </>
      )}
    />
  );
}
