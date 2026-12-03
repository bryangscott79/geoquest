"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { Factory } from "lucide-react";
import { Card, CardHeader, Button, Field, Input, Select, Textarea, toast, fmtDate, fmtRelative, EmptyState } from "@gw/ui";
import type { Stage } from "@gw/core";
import { setProduction } from "@/app/actions";

type Cur = { status: string; pct: number | null; estComplete: string | null; note: string | null; updatedAt: string } | null;
const LABEL: Record<string, string> = { queued: "Queued", in_progress: "In progress", pct: "% complete", ready: "Ready to ship", shipped: "Shipped", delayed: "Delayed" };
const ACTIVE: Stage[] = ["SENT_TO_PLANT", "IN_PRODUCTION", "READY_TO_SHIP", "SHIPPED"];

export function ProductionPanel({ projectId, current, canEdit, stage }: { projectId: string; current: Cur; canEdit: boolean; stage: Stage }) {
  const router = useRouter();
  const [pending, start] = React.useTransition();
  if (!ACTIVE.includes(stage) && !current) return <EmptyState icon={<Factory />} title="Not at the plant yet">Production tracking starts once the project is sent to the Franklin plant.</EmptyState>;
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Card>
        <CardHeader title="Plant status" description={current ? `Updated ${fmtRelative(current.updatedAt)}` : "No update yet"} />
        <div className="p-4">
          {current ? (
            <dl className="grid grid-cols-2 gap-3 text-sm">
              <div><dt className="text-xs text-muted">Status</dt><dd className={current.status === "delayed" ? "font-medium text-danger" : "font-medium"}>{LABEL[current.status]}</dd></div>
              <div><dt className="text-xs text-muted">Est. complete</dt><dd>{fmtDate(current.estComplete)}</dd></div>
              <div className="col-span-2">
                <dt className="text-xs text-muted">Progress</dt>
                <dd className="mt-1 flex items-center gap-2">
                  <span className="h-2 flex-1 overflow-hidden rounded-full bg-surface-sunk"><span className="block h-full rounded-full bg-primary" style={{ width: `${current.pct ?? 0}%` }} /></span>
                  <span className="num text-xs">{current.pct ?? 0}%</span>
                </dd>
              </div>
              {current.note && <div className="col-span-2"><dt className="text-xs text-muted">Note</dt><dd>{current.note}</dd></div>}
            </dl>
          ) : (
            <p className="text-sm text-muted">Waiting on the plant's first update.</p>
          )}
        </div>
      </Card>
      {canEdit && (
        <Card>
          <CardHeader title="Update" description="Manual in Phase 1 — a plant feed replaces this later." />
          <form
            className="grid gap-4 p-4 sm:grid-cols-2"
            action={(fd) =>
              start(async () => {
                const r = await setProduction(projectId, { status: String(fd.get("status")) as never, pct: fd.get("pct") ? Number(fd.get("pct")) : undefined, estComplete: String(fd.get("est") || "") || undefined, note: String(fd.get("note") || "") || undefined });
                if (r.ok) { toast.success("Updated"); router.refresh(); } else toast.error(r.error);
              })
            }
          >
            <Field label="Status" htmlFor="pr-s"><Select id="pr-s" name="status" defaultValue={current?.status ?? "queued"}>{Object.entries(LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select></Field>
            <Field label="% complete" htmlFor="pr-p"><Input id="pr-p" name="pct" type="number" min={0} max={100} defaultValue={current?.pct ?? ""} className="num" /></Field>
            <Field label="Est. complete" htmlFor="pr-e"><Input id="pr-e" name="est" type="date" defaultValue={current?.estComplete ?? ""} /></Field>
            <Field label="Note" htmlFor="pr-n" className="sm:col-span-2"><Textarea id="pr-n" name="note" rows={2} /></Field>
            <div className="sm:col-span-2"><Button type="submit" variant="primary" loading={pending}>Save update</Button></div>
          </form>
        </Card>
      )}
    </div>
  );
}
