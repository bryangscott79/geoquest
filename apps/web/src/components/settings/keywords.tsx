"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2 } from "lucide-react";
import { Button, Input, Select, Switch, Badge, toast } from "@gw/ui";
import { saveKeyword, deleteKeyword } from "@/app/actions";

type K = { id: string; term: string; kind: "include" | "exclude" | "competitor" | "product"; weight: number; active: boolean };
const KIND_CLASS: Record<string, string> = { include: "bg-chasing text-chasing-fg", product: "bg-delivery text-delivery-fg", competitor: "bg-quoting text-quoting-fg", exclude: "bg-done text-done-fg" };

export function KeywordsEditor({ rows, readOnly }: { rows: K[]; readOnly: boolean }) {
  const router = useRouter();
  const [pending, start] = React.useTransition();
  const [draft, setDraft] = React.useState<Omit<K, "id">>({ term: "", kind: "include", weight: 3, active: true });
  const save = (k: Omit<K, "id"> & { id?: string }) => start(async () => { const r = await saveKeyword(k); if (r.ok) { toast.success(r.message ?? "Saved"); router.refresh(); } else toast.error(r.error); });
  return (
    <div>
      {!readOnly && (
        <form className="flex flex-wrap items-center gap-2 border-b border-border p-4" onSubmit={(e) => { e.preventDefault(); if (draft.term.trim().length < 2) return; save(draft); setDraft({ ...draft, term: "" }); }}>
          <Input aria-label="New keyword" placeholder="Add a keyword…" className="h-8 w-56 text-sm" value={draft.term} onChange={(e) => setDraft({ ...draft, term: e.target.value })} />
          <Select aria-label="Kind" className="h-8 w-36 text-sm" value={draft.kind} onChange={(e) => setDraft({ ...draft, kind: e.target.value as K["kind"] })}>
            <option value="include">Include</option><option value="product">Product</option><option value="competitor">Competitor</option><option value="exclude">Exclude</option>
          </Select>
          <Input aria-label="Weight" type="number" min={-10} max={10} className="num h-8 w-20 text-sm" value={draft.weight} onChange={(e) => setDraft({ ...draft, weight: Number(e.target.value) })} />
          <Button type="submit" size="sm" variant="primary" loading={pending}><Plus /> Add</Button>
        </form>
      )}
      <div className="max-h-[520px] overflow-y-auto">
        <table className="w-full text-sm">
          <thead className="sticky top-0 bg-surface-sunk text-left text-xs text-muted"><tr><th className="px-4 py-2">Term</th><th className="px-4 py-2">Kind</th><th className="px-4 py-2 text-right">Weight</th><th className="px-4 py-2">Active</th><th /></tr></thead>
          <tbody>
            {rows.map((k) => (
              <tr key={k.id} className="border-t border-border">
                <td className="px-4 py-1.5 font-medium">{k.term}</td>
                <td className="px-4 py-1.5"><Badge className={KIND_CLASS[k.kind]}>{k.kind}</Badge></td>
                <td className="px-4 py-1.5 text-right">
                  {readOnly ? <span className="num">{k.weight}</span> : (
                    <Input aria-label={`Weight for ${k.term}`} type="number" min={-10} max={10} defaultValue={k.weight} className="num ml-auto h-7 w-16 text-right text-sm" onBlur={(e) => Number(e.target.value) !== k.weight && save({ ...k, weight: Number(e.target.value) })} />
                  )}
                </td>
                <td className="px-4 py-1.5"><Switch checked={k.active} disabled={readOnly} aria-label={`${k.term} active`} onCheckedChange={(v) => save({ ...k, active: v })} /></td>
                <td className="px-2 py-1.5 text-right">{!readOnly && <button type="button" className="text-muted hover:text-danger" aria-label={`Delete ${k.term}`} onClick={() => start(async () => { const r = await deleteKeyword(k.id); if (r.ok) router.refresh(); else toast.error(r.error); })}><Trash2 className="size-4" /></button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
