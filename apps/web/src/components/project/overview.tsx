"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { Button, Field, Input, Select, Textarea, Checkbox, toast } from "@gw/ui";
import { SPEC_STATUS_LABEL, SPEC_STATUSES, type SpecStatus } from "@gw/core";
import { saveProject, logNote } from "@/app/actions";

type Init = { name: string; city: string | null; state: string | null; bidDate: string | null; ownerAgency: string | null; estSqFt: number | null; estValueUsd: number | null; assignedTo: string | null; specStatus: SpecStatus; description: string | null };

export function OverviewForm({ projectId, initial, users, readOnly }: { projectId: string; initial: Init; users: Array<{ id: string; name: string }>; readOnly: boolean }) {
  const [v, setV] = React.useState(initial);
  const [pending, start] = React.useTransition();
  const router = useRouter();
  const dirty = JSON.stringify(v) !== JSON.stringify(initial);
  const set = <K extends keyof Init>(k: K, val: Init[K]) => setV((x) => ({ ...x, [k]: val }));
  return (
    <form
      className="grid gap-4 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await saveProject(projectId, { ...v, state: v.state ? v.state.toUpperCase() : null, bidDate: v.bidDate || null });
          if (r.ok) {
            toast.success("Saved and rescored");
            router.refresh();
          } else toast.error(r.error);
        });
      }}
    >
      <fieldset disabled={readOnly} className="contents">
        <Field label="Name" htmlFor="pf-name" className="sm:col-span-2"><Input id="pf-name" value={v.name} onChange={(e) => set("name", e.target.value)} required /></Field>
        <div className="grid grid-cols-[1fr_72px] gap-3">
          <Field label="City" htmlFor="pf-city"><Input id="pf-city" value={v.city ?? ""} onChange={(e) => set("city", e.target.value || null)} /></Field>
          <Field label="State" htmlFor="pf-state"><Input id="pf-state" value={v.state ?? ""} maxLength={2} onChange={(e) => set("state", e.target.value || null)} /></Field>
        </div>
        <Field label="Bid date" htmlFor="pf-bid"><Input id="pf-bid" type="date" value={v.bidDate ?? ""} onChange={(e) => set("bidDate", e.target.value || null)} /></Field>
        <Field label="Spec status" htmlFor="pf-spec">
          <Select id="pf-spec" value={v.specStatus} onChange={(e) => set("specStatus", e.target.value as SpecStatus)}>
            {SPEC_STATUSES.map((s) => <option key={s} value={s}>{SPEC_STATUS_LABEL[s]}</option>)}
          </Select>
        </Field>
        <Field label="Owner" htmlFor="pf-owner">
          <Select id="pf-owner" value={v.assignedTo ?? ""} onChange={(e) => set("assignedTo", e.target.value || null)}>
            <option value="">Unassigned</option>
            {users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </Select>
        </Field>
        <Field label="Est. area (sq ft)" htmlFor="pf-sqft"><Input id="pf-sqft" className="num" inputMode="numeric" value={v.estSqFt ?? ""} onChange={(e) => set("estSqFt", e.target.value ? Number(e.target.value.replace(/[^\d]/g, "")) : null)} /></Field>
        <Field label="Est. value (USD)" htmlFor="pf-val" hint="Leave blank to estimate from area × $/sq ft in criteria."><Input id="pf-val" className="num" inputMode="numeric" value={v.estValueUsd ?? ""} onChange={(e) => set("estValueUsd", e.target.value ? Number(e.target.value.replace(/[^\d.]/g, "")) : null)} /></Field>
        <Field label="Owner / agency" htmlFor="pf-agency" className="sm:col-span-2"><Input id="pf-agency" value={v.ownerAgency ?? ""} onChange={(e) => set("ownerAgency", e.target.value || null)} /></Field>
        <Field label="Description" htmlFor="pf-desc" className="sm:col-span-2"><Textarea id="pf-desc" rows={3} value={v.description ?? ""} onChange={(e) => set("description", e.target.value || null)} /></Field>
        {!readOnly && (
          <div className="flex gap-2 sm:col-span-2">
            <Button type="submit" variant="primary" disabled={!dirty} loading={pending}>Save</Button>
            {dirty && <Button type="button" variant="ghost" onClick={() => setV(initial)}>Discard</Button>}
          </div>
        )}
      </fieldset>
    </form>
  );
}

export function NoteComposer({ projectId }: { projectId: string }) {
  const [note, setNote] = React.useState("");
  const [cust, setCust] = React.useState(false);
  const [pending, start] = React.useTransition();
  const router = useRouter();
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (!note.trim()) return;
        start(async () => {
          const r = await logNote(projectId, note, cust);
          if (r.ok) {
            setNote("");
            setCust(false);
            toast.success("Note added");
            router.refresh();
          } else toast.error(r.error);
        });
      }}
    >
      <Textarea aria-label="Note" value={note} onChange={(e) => setNote(e.target.value)} rows={3} placeholder="Called the GC estimator — bid moved a week…" />
      <div className="flex items-center justify-between">
        <label className="flex items-center gap-2 text-sm"><Checkbox checked={cust} onCheckedChange={(v) => setCust(v === true)} /> Customer contact</label>
        <Button type="submit" size="sm" loading={pending} disabled={!note.trim()}>Add note</Button>
      </div>
    </form>
  );
}
