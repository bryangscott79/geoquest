"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { Button, Field, Input, Checkbox, toast } from "@gw/ui";
import { DEFAULT_CRITERIA, SPEC_STATUS_LABEL, SPEC_STATUSES, type Criteria, type SpecStatus } from "@gw/core";
import { saveCriteria } from "@/app/actions";

export function CriteriaEditor({ initial, readOnly }: { initial: Criteria | null; readOnly: boolean }) {
  const [c, setC] = React.useState<Criteria>(initial ?? DEFAULT_CRITERIA);
  const [pending, start] = React.useTransition();
  const router = useRouter();
  const num = (v: string) => Number(v.replace(/[^\d.]/g, "")) || 0;
  const dirty = JSON.stringify(c) !== JSON.stringify(initial ?? DEFAULT_CRITERIA);
  return (
    <form className="flex flex-col gap-5 p-4" onSubmit={(e) => { e.preventDefault(); start(async () => { const r = await saveCriteria(c); if (r.ok) { toast.success(r.message ?? "Saved"); router.refresh(); } else toast.error(r.error); }); }}>
      <fieldset disabled={readOnly} className="contents">
        <div>
          <p className="mb-2 text-sm font-semibold">Always qualify (any size)</p>
          <div className="flex flex-wrap gap-4">
            {SPEC_STATUSES.filter((s) => s !== "unknown").map((s) => (
              <label key={s} className="flex items-center gap-2 text-sm">
                <Checkbox disabled={readOnly} checked={c.always_qualify.spec_status_in.includes(s)} onCheckedChange={(v) => setC({ ...c, always_qualify: { spec_status_in: v ? [...c.always_qualify.spec_status_in, s] : c.always_qualify.spec_status_in.filter((x: SpecStatus) => x !== s) } })} />
                {SPEC_STATUS_LABEL[s]}
              </label>
            ))}
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="VE min sq ft" htmlFor="c-vesq"><Input id="c-vesq" className="num" value={c.value_engineer.min_sq_ft} onChange={(e) => setC({ ...c, value_engineer: { ...c.value_engineer, min_sq_ft: num(e.target.value) } })} /></Field>
          <Field label="VE min value ($)" htmlFor="c-veval"><Input id="c-veval" className="num" value={c.value_engineer.min_value_usd} onChange={(e) => setC({ ...c, value_engineer: { ...c.value_engineer, min_value_usd: num(e.target.value) } })} /></Field>
          <Field label="$ / sq ft estimate" htmlFor="c-psf" hint="Used when only area is known"><Input id="c-psf" className="num" value={c.usd_per_sq_ft} onChange={(e) => setC({ ...c, usd_per_sq_ft: num(e.target.value) })} /></Field>
          <Field label="Good tier from ($)" htmlFor="c-good"><Input id="c-good" className="num" value={c.tiers.good.min_value_usd} onChange={(e) => setC({ ...c, tiers: { ...c.tiers, good: { min_value_usd: num(e.target.value) } } })} /></Field>
          <Field label="Sweet spot ($ from–to)" htmlFor="c-sw1">
            <div className="flex gap-2">
              <Input id="c-sw1" className="num" value={c.tiers.sweet.min_value_usd} onChange={(e) => setC({ ...c, tiers: { ...c.tiers, sweet: { ...c.tiers.sweet, min_value_usd: num(e.target.value) } } })} />
              <Input aria-label="Sweet spot max" className="num" value={c.tiers.sweet.max_value_usd} onChange={(e) => setC({ ...c, tiers: { ...c.tiers, sweet: { ...c.tiers.sweet, max_value_usd: num(e.target.value) } } })} />
            </div>
          </Field>
          <Field label="Mega from ($)" htmlFor="c-mega"><Input id="c-mega" className="num" value={c.tiers.mega.min_value_usd} onChange={(e) => setC({ ...c, tiers: { ...c.tiers, mega: { min_value_usd: num(e.target.value) } } })} /></Field>
          <Field label="Urgency days (soon, urgent)" htmlFor="c-urg"><Input id="c-urg" className="num" value={c.timing.urgency_days.join(", ")} onChange={(e) => setC({ ...c, timing: { ...c.timing, urgency_days: e.target.value.split(",").map((x) => num(x)).filter(Boolean) } })} /></Field>
          <Field label="Regions (blank = all)" htmlFor="c-reg" className="sm:col-span-2" hint="Comma-separated state codes"><Input id="c-reg" value={c.regions.join(", ")} onChange={(e) => setC({ ...c, regions: e.target.value.split(",").map((x) => x.trim().toUpperCase()).filter(Boolean) })} /></Field>
        </div>
        <label className="flex items-center gap-2 text-sm"><Checkbox disabled={readOnly} checked={c.timing.must_be_before_bid_date} onCheckedChange={(v) => setC({ ...c, timing: { ...c.timing, must_be_before_bid_date: v === true } })} /> Drop projects whose bid date has passed</label>
        {!readOnly && <div><Button type="submit" variant="primary" disabled={!dirty} loading={pending}>Save as new version</Button></div>}
      </fieldset>
    </form>
  );
}
