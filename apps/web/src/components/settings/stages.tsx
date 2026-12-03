"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2 } from "lucide-react";
import { Button, Input, Select, toast, StageBadge } from "@gw/ui";
import type { Stage } from "@gw/core";
import { saveSettingAction } from "@/app/actions";

export function StageTable({ stages, sla, prob, readOnly }: { stages: Array<{ stage: Stage; label: string }>; sla: Record<string, number>; prob: Record<string, number>; readOnly: boolean }) {
  const [s, setS] = React.useState(sla);
  const [p, setP] = React.useState(prob);
  const [pending, start] = React.useTransition();
  const router = useRouter();
  const save = () => start(async () => {
    const a = await saveSettingAction("stage_sla_days", Object.fromEntries(Object.entries(s).filter(([, v]) => v > 0)));
    const b = await saveSettingAction("stage_probabilities", p);
    if (a.ok && b.ok) { toast.success("Saved"); router.refresh(); } else toast.error((!a.ok && a.error) || (!b.ok && b.error) || "Failed");
  });
  return (
    <div>
      <table className="w-full text-sm">
        <thead className="bg-surface-sunk text-left text-xs text-muted"><tr><th className="px-4 py-2">Stage</th><th className="px-4 py-2 text-right">SLA (days)</th><th className="px-4 py-2 text-right">Win probability</th></tr></thead>
        <tbody>
          {stages.map(({ stage }) => (
            <tr key={stage} className="border-t border-border">
              <td className="px-4 py-1.5"><StageBadge stage={stage} /></td>
              <td className="px-4 py-1.5 text-right"><Input aria-label={`${stage} SLA`} disabled={readOnly} className="num ml-auto h-7 w-20 text-right text-sm" value={s[stage] ?? ""} placeholder="—" onChange={(e) => setS({ ...s, [stage]: Number(e.target.value) || 0 })} /></td>
              <td className="px-4 py-1.5 text-right"><span className="inline-flex items-center gap-1"><Input aria-label={`${stage} probability`} disabled={readOnly} className="num h-7 w-20 text-right text-sm" value={Math.round((p[stage] ?? 0) * 100)} onChange={(e) => setP({ ...p, [stage]: Math.min(100, Math.max(0, Number(e.target.value) || 0)) / 100 })} />%</span></td>
            </tr>
          ))}
        </tbody>
      </table>
      {!readOnly && <div className="border-t border-border p-4"><Button variant="primary" loading={pending} onClick={save}>Save</Button></div>}
    </div>
  );
}

type T = { name: string; states: string[]; ownerId: string };
export function TerritoriesEditor({ initial, users, readOnly }: { initial: T[]; users: Array<{ id: string; name: string }>; readOnly: boolean }) {
  const [t, setT] = React.useState(initial);
  const [pending, start] = React.useTransition();
  const router = useRouter();
  const upd = (i: number, patch: Partial<T>) => setT(t.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  return (
    <div className="flex flex-col gap-3 p-4">
      {t.map((x, i) => (
        <div key={i} className="grid grid-cols-[1fr_1.4fr_1fr_auto] items-center gap-2">
          <Input aria-label="Territory name" disabled={readOnly} value={x.name} onChange={(e) => upd(i, { name: e.target.value })} />
          <Input aria-label="States" disabled={readOnly} className="num" value={x.states.join(", ")} onChange={(e) => upd(i, { states: e.target.value.split(",").map((s) => s.trim().toUpperCase()).filter(Boolean) })} />
          <Select aria-label="Owner" disabled={readOnly} value={x.ownerId} onChange={(e) => upd(i, { ownerId: e.target.value })}>{users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</Select>
          {!readOnly && <button type="button" aria-label="Remove territory" className="text-muted hover:text-danger" onClick={() => setT(t.filter((_, j) => j !== i))}><Trash2 className="size-4" /></button>}
        </div>
      ))}
      {!readOnly && (
        <div className="flex gap-2">
          <Button size="sm" variant="ghost" onClick={() => setT([...t, { name: "New territory", states: [], ownerId: users[0]?.id ?? "" }])}><Plus /> Add territory</Button>
          <Button size="sm" variant="primary" loading={pending} onClick={() => start(async () => { const r = await saveSettingAction("territories", t); if (r.ok) { toast.success("Saved"); router.refresh(); } else toast.error(r.error); })}>Save</Button>
        </div>
      )}
    </div>
  );
}
