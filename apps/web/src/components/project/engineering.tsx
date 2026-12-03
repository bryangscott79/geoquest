"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { Card, CardHeader, Button, Field, Input, Select, Textarea, Dialog, DialogTrigger, DialogContent, Badge, toast, fmtDate, fmtRelative, EmptyState } from "@gw/ui";
import { newEngRequest, setEngStatus } from "@/app/actions";

type R = { id: string; type: string; status: string; due: string | null; note: string | null; assignee: string | null; requestedBy: string | null; createdAt: string };
const TYPE: Record<string, string> = { takeoff: "Takeoff", drawings: "Shop drawings", info: "Info request", calc: "Calcs" };
const STATUS_CLASS: Record<string, string> = { open: "bg-chasing text-chasing-fg", in_progress: "bg-quoting text-quoting-fg", done: "bg-delivery text-delivery-fg", cancelled: "bg-done text-done-fg" };

export function EngineeringPanel({ projectId, requests, users }: { projectId: string; requests: R[]; users: Array<{ id: string; name: string }> }) {
  const router = useRouter();
  const [pending, start] = React.useTransition();
  const [open, setOpen] = React.useState(false);
  const upd = (id: string, s: "in_progress" | "done" | "cancelled") =>
    start(async () => { const r = await setEngStatus(id, s, projectId); if (r.ok) router.refresh(); else toast.error(r.error); });
  return (
    <Card>
      <CardHeader
        title="Engineering requests"
        description="Mirrors the Salesforce engineering queue. Overdue requests nudge the assignee: “Sales is waiting on you.”"
        actions={
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild><Button size="sm" variant="primary"><Plus /> Request</Button></DialogTrigger>
            <DialogContent title="New engineering request">
              <form
                className="grid gap-4 sm:grid-cols-2"
                action={(fd) =>
                  start(async () => {
                    const r = await newEngRequest(projectId, { type: String(fd.get("type")) as never, assignee: String(fd.get("assignee") || "") || null, due: String(fd.get("due") || "") || null, note: String(fd.get("note") || "") });
                    if (r.ok) { toast.success("Requested"); setOpen(false); router.refresh(); } else toast.error(r.error);
                  })
                }
              >
                <Field label="Type" htmlFor="er-type"><Select id="er-type" name="type">{Object.entries(TYPE).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select></Field>
                <Field label="Assignee" htmlFor="er-as"><Select id="er-as" name="assignee">{users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</Select></Field>
                <Field label="Due" htmlFor="er-due"><Input id="er-due" name="due" type="date" /></Field>
                <Field label="Note" htmlFor="er-note" className="sm:col-span-2"><Textarea id="er-note" name="note" rows={3} /></Field>
                <div className="flex justify-end sm:col-span-2"><Button type="submit" variant="primary" loading={pending}>Create request</Button></div>
              </form>
            </DialogContent>
          </Dialog>
        }
      />
      {requests.length === 0 ? (
        <div className="p-4"><EmptyState title="No engineering requests">Ask for a takeoff or shop drawings here.</EmptyState></div>
      ) : (
        <ul className="divide-y divide-border">
          {requests.map((r) => {
            const overdue = r.due && new Date(r.due) < new Date() && (r.status === "open" || r.status === "in_progress");
            return (
              <li key={r.id} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
                <Badge className={STATUS_CLASS[r.status]}>{r.status.replace("_", " ")}</Badge>
                <span className="font-medium">{TYPE[r.type] ?? r.type}</span>
                <span className="text-muted">→ {r.assignee ?? "Unassigned"}</span>
                <span className={overdue ? "font-medium text-danger" : "text-muted"}>{r.due ? `due ${fmtDate(r.due)}${overdue ? " · overdue" : ""}` : "no due date"}</span>
                <span className="text-xs text-muted">asked by {r.requestedBy ?? "—"} {fmtRelative(r.createdAt)}</span>
                {r.note && <span className="basis-full text-xs text-muted">{r.note}</span>}
                {(r.status === "open" || r.status === "in_progress") && (
                  <span className="ml-auto flex gap-1">
                    {r.status === "open" && <Button size="sm" variant="ghost" onClick={() => upd(r.id, "in_progress")}>Start</Button>}
                    <Button size="sm" variant="secondary" onClick={() => upd(r.id, "done")}>Mark done</Button>
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
