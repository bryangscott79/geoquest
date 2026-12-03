"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { Play, Check, X } from "lucide-react";
import { Button, Select, Switch, DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, toast } from "@gw/ui";
import { runJobNow, syncApprove, syncReject, setUserRole } from "@/app/actions";

export function RunNow() {
  const [pending, start] = React.useTransition();
  const router = useRouter();
  const run = (j: "ingest" | "sweep" | "digest" | "sfpull" | "rescoreAll") => start(async () => {
    const r = await runJobNow(j);
    if (r.ok) { toast.success(`Done${r.data ? `: ${typeof r.data === "string" ? r.data : JSON.stringify(r.data)}` : ""}`); router.refresh(); } else toast.error(r.error);
  });
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild><Button size="sm" variant="secondary" loading={pending}><Play /> Run now</Button></DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={() => run("ingest")}>Poll ConstructConnect</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => run("sweep")}>Follow-up sweep</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => run("digest")}>Send daily digest</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => run("sfpull")}>Pull from Salesforce</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => run("rescoreAll")}>Rescore all projects</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function SyncActions({ id }: { id: string }) {
  const [pending, start] = React.useTransition();
  const router = useRouter();
  const go = (fn: (id: string) => Promise<{ ok: boolean; error?: string; message?: string }>) => start(async () => { const r = await fn(id); if (r.ok) { toast.success(r.message ?? "Done"); router.refresh(); } else toast.error(r.error); });
  return (
    <span className="flex gap-1">
      <Button size="sm" variant="primary" loading={pending} onClick={() => go(syncApprove)} data-testid="sync-approve"><Check /> Approve & send</Button>
      <Button size="sm" variant="ghost" disabled={pending} onClick={() => go(syncReject)}><X /> Reject</Button>
    </span>
  );
}

const ROLES = ["admin", "sales", "engineering", "leadership", "plant_viewer"] as const;
export function UserRow({ u, readOnly }: { u: { id: string; name: string; email: string; territory: string | null; role: (typeof ROLES)[number]; active: boolean }; readOnly: boolean }) {
  const router = useRouter();
  const save = async (role: (typeof ROLES)[number], active: boolean) => { const r = await setUserRole(u.id, role, active); if (r.ok) { toast.success("Updated"); router.refresh(); } else toast.error(r.error); };
  return (
    <tr className="border-t border-border">
      <td className="px-4 py-2 font-medium">{u.name}</td>
      <td className="px-4 py-2 text-muted">{u.email}</td>
      <td className="px-4 py-2">{u.territory ?? "—"}</td>
      <td className="px-4 py-2">{readOnly ? u.role.replace("_", " ") : <Select aria-label={`Role for ${u.name}`} className="h-8 w-40 text-sm" defaultValue={u.role} onChange={(e) => save(e.target.value as (typeof ROLES)[number], u.active)}>{ROLES.map((r) => <option key={r} value={r}>{r.replace("_", " ")}</option>)}</Select>}</td>
      <td className="px-4 py-2"><Switch checked={u.active} disabled={readOnly} aria-label={`${u.name} active`} onCheckedChange={(v) => save(u.role, v)} /></td>
    </tr>
  );
}
