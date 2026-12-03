"use client";
import * as React from "react";
import Link from "next/link";
import { ClipboardCheck, Loader2, MapPin, CalendarDays, Ruler, User, Filter } from "lucide-react";
import { ScoreBadge, SpecChip, StageBadge, UrgencyFlag, Button, Checkbox, EmptyState, fmtUsd, fmtDate, fmtNum, cn } from "@gw/ui";
import { SPEC_STATUS_LABEL, type SpecStatus, type Stage } from "@gw/core";

export interface RadarItem {
  id: string; number: string; name: string; city: string | null; state: string | null; stage: Stage; score: number | null;
  breakdown?: Record<string, number>; specStatus: SpecStatus; estValueUsd: number | null; sqFt: number | null; bidDate: string | null;
  owner: string | null; ownerId: string | null; urgency: string | null; qualified: boolean; tier: string | null; reasons: string[];
  source: string; isNew: boolean; draftExtractionId: string | null; scanning: boolean;
}

const SPECS: SpecStatus[] = ["direct_ours", "direct_competitor", "value_engineer", "unknown"];
const TIERS = [
  { k: "mega", l: "Mega ≥ $250K" },
  { k: "sweet", l: "Sweet spot $50–100K" },
  { k: "good", l: "Good $100–250K" },
  { k: "small", l: "Small" },
];

export function RadarList({ items, me }: { items: RadarItem[]; me: string }) {
  const [spec, setSpec] = React.useState<Set<SpecStatus>>(new Set());
  const [tier, setTier] = React.useState<Set<string>>(new Set());
  const [onlyQualified, setOnlyQualified] = React.useState(true);
  const [onlyMine, setOnlyMine] = React.useState(false);
  const [needsReview, setNeedsReview] = React.useState(false);

  const shown = items.filter(
    (i) =>
      (!onlyQualified || i.qualified || i.draftExtractionId || i.scanning) &&
      (!onlyMine || i.ownerId === me) &&
      (!needsReview || i.draftExtractionId) &&
      (spec.size === 0 || spec.has(i.specStatus)) &&
      (tier.size === 0 || (i.tier && tier.has(i.tier))),
  );
  const toggle = <T,>(s: Set<T>, v: T, set: (n: Set<T>) => void) => {
    const n = new Set(s);
    if (n.has(v)) n.delete(v);
    else n.add(v);
    set(n);
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[220px_1fr]">
      <aside aria-label="Filters" className="flex flex-col gap-5 text-sm lg:sticky lg:top-20 lg:self-start">
        <p className="flex items-center gap-2 font-semibold"><Filter className="size-4 text-muted" /> Filters</p>
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-xs font-medium uppercase tracking-wide text-muted">Show</legend>
          <Toggle label="Qualified + in review" checked={onlyQualified} onChange={setOnlyQualified} />
          <Toggle label="Needs my review" checked={needsReview} onChange={setNeedsReview} />
          <Toggle label="Assigned to me" checked={onlyMine} onChange={setOnlyMine} />
        </fieldset>
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-xs font-medium uppercase tracking-wide text-muted">Spec status</legend>
          {SPECS.map((s) => (
            <Toggle key={s} label={SPEC_STATUS_LABEL[s]} checked={spec.has(s)} onChange={() => toggle(spec, s, setSpec)} />
          ))}
        </fieldset>
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-xs font-medium uppercase tracking-wide text-muted">Size tier</legend>
          {TIERS.map((t) => (
            <Toggle key={t.k} label={t.l} checked={tier.has(t.k)} onChange={() => toggle(tier, t.k, setTier)} />
          ))}
        </fieldset>
      </aside>

      <section aria-label="Opportunities" className="min-w-0">
        <p className="mb-3 text-sm text-muted"><span className="num text-fg">{shown.length}</span> opportunities · sorted by score</p>
        {shown.length === 0 ? (
          <EmptyState title="Nothing matches these filters">Loosen a filter, or add an opportunity by uploading a plan set.</EmptyState>
        ) : (
          <ul className="flex flex-col gap-2">
            {shown.map((i) => (
              <li key={i.id}>
                <article className={cn("rounded-lg border border-border bg-surface p-4 shadow-1 transition-shadow hover:shadow-2", !i.qualified && "opacity-90")} data-testid="radar-item">
                  <div className="flex flex-wrap items-start gap-4">
                    <ScoreBadge score={i.score} breakdown={i.breakdown} />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link href={`/projects/${i.id}`} className="truncate text-md font-semibold hover:text-link hover:underline">{i.name}</Link>
                        {i.isNew && <span className="rounded-pill bg-info px-2 text-xs font-medium text-info-fg">New</span>}
                        <UrgencyFlag urgency={i.urgency} />
                      </div>
                      <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
                        <span className="num">{i.number}</span>
                        {(i.city || i.state) && <span className="flex items-center gap-1"><MapPin className="size-3" />{[i.city, i.state].filter(Boolean).join(", ")}</span>}
                        <span className="flex items-center gap-1"><CalendarDays className="size-3" />Bid {fmtDate(i.bidDate)}</span>
                        <span className="flex items-center gap-1"><Ruler className="size-3" /><span className="num">{i.sqFt ? `${fmtNum(i.sqFt)} sq ft` : "sq ft —"}</span></span>
                        <span className="flex items-center gap-1"><User className="size-3" />{i.owner ?? "Unassigned"}</span>
                        <span className="capitalize">via {i.source}</span>
                      </p>
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        <SpecChip status={i.specStatus} />
                        <StageBadge stage={i.stage} />
                        {i.qualified ? (
                          <span className="text-xs text-success">✓ Qualified{i.tier ? ` · ${i.tier}` : ""}</span>
                        ) : (
                          <span className="text-xs text-muted">Not qualified{i.reasons[0] ? ` — ${i.reasons[0]}` : ""}</span>
                        )}
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-2">
                      <span className="num text-lg font-semibold">{fmtUsd(i.estValueUsd, { compact: true })}</span>
                      {i.scanning ? (
                        <span className="flex items-center gap-1 text-xs text-muted"><Loader2 className="size-3 animate-spin" /> Scanning plans…</span>
                      ) : i.draftExtractionId ? (
                        <Button asChild size="sm" variant="primary">
                          <Link href={`/projects/${i.id}?tab=evidence#review`}><ClipboardCheck /> Review extraction</Link>
                        </Button>
                      ) : (
                        <Button asChild size="sm" variant="secondary"><Link href={`/projects/${i.id}`}>Open</Link></Button>
                      )}
                    </div>
                  </div>
                </article>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  const id = React.useId();
  return (
    <label htmlFor={id} className="flex cursor-pointer items-center gap-2">
      <Checkbox id={id} checked={checked} onCheckedChange={(v) => onChange(v === true)} />
      {label}
    </label>
  );
}
