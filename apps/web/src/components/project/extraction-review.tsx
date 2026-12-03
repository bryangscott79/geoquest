"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { Check, Pencil, X, Sparkles, ExternalLink, ShieldCheck } from "lucide-react";
import { Card, CardHeader, Button, Input, Select, SpecChip, Badge, toast, fmtNum, fmtDate, cn } from "@gw/ui";
import { SPEC_STATUS_LABEL, SPEC_STATUSES, PRODUCT_LABEL, PRODUCT_TYPES, APPLICATIONS, type PlanExtraction, type SpecStatus } from "@gw/core";
import { submitReview } from "@/app/actions";

type Decision = "accept" | "edit" | "reject";
type Field = "spec_status" | "product_types" | "est_sq_ft" | "bid_date" | "applications" | "engineer_of_record";

const APP_LABEL: Record<string, string> = { channel_lining: "Channel lining", slope_protection: "Slope protection", scour: "Scour", shoreline: "Shoreline", port_harbor: "Port / harbor" };
const FIELD_LABEL: Record<Field, string> = { spec_status: "Spec status", product_types: "Product types", est_sq_ft: "Est. area (sq ft)", bid_date: "Bid date", applications: "Applications", engineer_of_record: "Engineer of record" };

/** THE human checkpoint: nothing the AI extracted becomes a project fact until someone accepts it here. */
export function ExtractionReview({ projectId, extractionId, model, promptVersion, filename, docUrl, output, readOnly }: { projectId: string; extractionId: string; model: string; promptVersion: string; filename: string; docUrl: string | null; output: PlanExtraction; readOnly: boolean }) {
  const router = useRouter();
  const [pending, start] = React.useTransition();
  const fields: Field[] = ["spec_status", "product_types", "est_sq_ft", "bid_date", "applications", "engineer_of_record"];
  const hasValue = (f: Field) => {
    const v = output[f];
    if (f === "engineer_of_record") return !!(output.engineer_of_record?.firm || output.engineer_of_record?.name);
    if (Array.isArray(v)) return v.length > 0;
    return v != null && v !== "" && v !== "unknown";
  };
  const [dec, setDec] = React.useState<Record<Field, Decision>>(() => Object.fromEntries(fields.map((f) => [f, hasValue(f) ? "accept" : "reject"])) as Record<Field, Decision>);
  const [edits, setEdits] = React.useState<Partial<PlanExtraction>>({});
  const evidenceFor = (f: Field) => {
    const terms: Record<Field, RegExp> = {
      spec_status: /spec|approved equal|or equal|shall be|manufacturer/i,
      product_types: /fabric|formed|concrete mat|articulated|acb|riprap|rip rap|geotextile|geosynthetic/i,
      est_sq_ft: /s\.?f\.?|sq\.? ?ft|square (feet|yards)|\bsy\b/i,
      bid_date: /bid|letting|opening/i,
      applications: /channel|slope|scour|shore|harbor|port|levee|spillway/i,
      engineer_of_record: /engineer|p\.e\.|eor|prepared by|seal/i,
    };
    return (output.evidence ?? []).filter((e) => terms[f].test(e.quote)).slice(0, 3);
  };

  const submit = () =>
    start(async () => {
      const decisions = Object.fromEntries(fields.map((f) => [f, dec[f] === "edit" ? { decision: "edit" as const, value: edits[f] ?? output[f] } : { decision: dec[f] }]));
      const r = await submitReview(projectId, extractionId, decisions);
      if (r.ok) {
        toast.success("Review saved — accepted fields are now project facts");
        router.refresh();
      } else toast.error(r.error);
    });

  return (
    <Card className="border-primary">
      <CardHeader
        title={<span className="flex items-center gap-2"><ShieldCheck className="size-4 text-primary" /> Review AI extraction</span>}
        description={
          <>
            From <span className="font-medium text-fg">{filename}</span> · model <span className="num">{model}</span> · prompt {promptVersion} · confidence{" "}
            <span className="num">{Math.round((output.confidence ?? 0) * 100)}%</span>. Accept, edit or reject each field. Only accepted fields change the project.
          </>
        }
        actions={docUrl ? <Button asChild size="sm" variant="ghost"><a href={docUrl} target="_blank" rel="noreferrer"><ExternalLink /> Open PDF</a></Button> : null}
      />
      <ul className="divide-y divide-border">
        {fields.map((f) => {
          const d = dec[f];
          const ev = evidenceFor(f);
          return (
            <li key={f} className={cn("grid gap-3 px-4 py-3 md:grid-cols-[180px_1fr_auto]", d === "reject" && "bg-surface-sunk/60")} data-field={f}>
              <div>
                <p className="text-sm font-medium">{FIELD_LABEL[f]}</p>
                {f === "est_sq_ft" && output.sq_ft_basis && <p className="mt-0.5 text-xs text-muted">{output.sq_ft_basis}</p>}
              </div>
              <div className="min-w-0">
                {d === "edit" ? (
                  <Editor f={f} value={(edits[f] ?? output[f]) as never} onChange={(v) => setEdits((x) => ({ ...x, [f]: v }))} />
                ) : (
                  <div className={cn("text-sm", d === "reject" && "text-muted line-through decoration-1")}>
                    <Display f={f} o={output} />
                  </div>
                )}
                {ev.length > 0 && (
                  <ul className="mt-1.5 flex flex-col gap-1">
                    {ev.map((e, i) => (
                      <li key={i} className="text-xs text-muted">
                        <a href={docUrl ? `${docUrl}#page=${e.page}` : undefined} target="_blank" rel="noreferrer" className="num mr-1 rounded-sm bg-surface-sunk px-1 text-link hover:underline">p.{e.page}</a>
                        “{e.quote.length > 160 ? `${e.quote.slice(0, 160)}…` : e.quote}”
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              {!readOnly && (
                <div className="flex items-start gap-1" role="radiogroup" aria-label={`${FIELD_LABEL[f]} decision`}>
                  {(
                    [
                      { k: "accept", l: "Accept", i: Check },
                      { k: "edit", l: "Edit", i: Pencil },
                      { k: "reject", l: "Reject", i: X },
                    ] as const
                  ).map((b) => (
                    <button
                      key={b.k}
                      type="button"
                      role="radio"
                      aria-checked={d === b.k}
                      onClick={() => setDec((x) => ({ ...x, [f]: b.k }))}
                      className={cn(
                        "inline-flex h-8 items-center gap-1 rounded-md border px-2 text-xs font-medium",
                        d === b.k
                          ? b.k === "accept"
                            ? "border-transparent bg-delivery text-delivery-fg"
                            : b.k === "edit"
                              ? "border-transparent bg-primary-soft text-primary-soft-fg"
                              : "border-transparent bg-negative text-negative-fg"
                          : "border-border-strong text-muted hover:text-fg",
                      )}
                      data-testid={`${f}-${b.k}`}
                    >
                      <b.i className="size-3.5" /> {b.l}
                    </button>
                  ))}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {!readOnly && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-3">
          <p className="flex items-center gap-1.5 text-xs text-muted"><Sparkles className="size-3.5" /> AI drafts; you decide. Scoring and routing re-run deterministically on what you accept.</p>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={() => setDec(Object.fromEntries(fields.map((f) => [f, "reject"])) as Record<Field, Decision>)}>Reject all</Button>
            <Button variant="primary" loading={pending} onClick={submit} data-testid="submit-review">Save review</Button>
          </div>
        </div>
      )}
    </Card>
  );
}

function Display({ f, o }: { f: Field; o: PlanExtraction }) {
  switch (f) {
    case "spec_status":
      return <SpecChip status={o.spec_status} />;
    case "product_types":
      return o.product_types.length ? <span className="flex flex-wrap gap-1">{o.product_types.map((p) => <Badge key={p}>{PRODUCT_LABEL[p] ?? p}</Badge>)}</span> : <span className="text-muted">None found</span>;
    case "applications":
      return o.applications.length ? <span className="flex flex-wrap gap-1">{o.applications.map((p) => <Badge key={p}>{APP_LABEL[p] ?? p}</Badge>)}</span> : <span className="text-muted">None found</span>;
    case "est_sq_ft":
      return <span className="num">{o.est_sq_ft ? `${fmtNum(o.est_sq_ft)} sq ft` : "Not found"}</span>;
    case "bid_date":
      return <span>{o.bid_date ? fmtDate(o.bid_date) : "Not found"}</span>;
    case "engineer_of_record": {
      const e = o.engineer_of_record;
      if (!e?.firm && !e?.name) return <span className="text-muted">Not found</span>;
      return (
        <span>
          <span className="font-medium">{e.name || "—"}</span> · {e.firm || "—"}
          {(e.email || e.phone) && <span className="block text-xs text-muted">{[e.email, e.phone].filter(Boolean).join(" · ")}</span>}
        </span>
      );
    }
  }
}

function Editor({ f, value, onChange }: { f: Field; value: unknown; onChange: (v: unknown) => void }) {
  if (f === "spec_status")
    return (
      <Select aria-label="Spec status" value={value as SpecStatus} onChange={(e) => onChange(e.target.value)} className="max-w-xs">
        {SPEC_STATUSES.map((s) => <option key={s} value={s}>{SPEC_STATUS_LABEL[s]}</option>)}
      </Select>
    );
  if (f === "est_sq_ft") return <Input aria-label="Square feet" className="num max-w-xs" inputMode="numeric" value={(value as number | null) ?? ""} onChange={(e) => onChange(e.target.value ? Number(e.target.value.replace(/[^\d]/g, "")) : null)} />;
  if (f === "bid_date") return <Input aria-label="Bid date" type="date" className="max-w-xs" value={(value as string | null) ?? ""} onChange={(e) => onChange(e.target.value || null)} />;
  if (f === "product_types" || f === "applications") {
    const opts = f === "product_types" ? PRODUCT_TYPES.map((p) => [p, PRODUCT_LABEL[p]] as const) : APPLICATIONS.map((a) => [a, APP_LABEL[a] ?? a] as const);
    const cur = new Set((value as string[]) ?? []);
    return (
      <div className="flex flex-wrap gap-1.5">
        {opts.map(([k, l]) => (
          <button key={k} type="button" aria-pressed={cur.has(k)} onClick={() => { const n = new Set(cur); if (n.has(k)) n.delete(k); else n.add(k); onChange([...n]); }} className={cn("rounded-pill border px-2.5 py-1 text-xs", cur.has(k) ? "border-primary bg-primary-soft text-primary-soft-fg" : "border-border-strong text-muted")}>
            {l}
          </button>
        ))}
      </div>
    );
  }
  const e = (value as PlanExtraction["engineer_of_record"]) ?? { firm: "", name: "", email: "", phone: "" };
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {(["firm", "name", "email", "phone"] as const).map((k) => (
        <Input key={k} aria-label={k} placeholder={k[0]!.toUpperCase() + k.slice(1)} value={e[k] ?? ""} onChange={(ev) => onChange({ ...e, [k]: ev.target.value })} />
      ))}
    </div>
  );
}
