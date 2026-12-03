"use client";

import * as React from "react";
import {
  Radar, FileText, Truck, CheckCheck, CircleSlash, BadgeCheck, Swords, Scale, CircleHelp,
  Flame, AlertTriangle, Check, Clock, MapPin, CalendarDays, Ruler, CircleDot, Plug, PlugZap, Mail, MessageSquare,
} from "lucide-react";
import type { Stage, SpecStatus, StageGroup } from "@gw/core";
import { HAPPY_PATH, STAGE_GROUP, STAGE_LABEL, SPEC_STATUS_LABEL } from "@gw/core";
import { cn } from "../cn";
import { GROUP_CLASS, SPEC_CLASS } from "../status";
import { Badge, Tooltip, Avatar } from "../primitives";
import { fmtUsd, fmtSqFt, fmtDate } from "../format";

const GROUP_ICONS: Record<StageGroup, React.ComponentType<{ className?: string }>> = {
  chasing: Radar,
  quoting: FileText,
  delivery: Truck,
  done: CheckCheck,
  negative: CircleSlash,
};

const SPEC_ICONS: Record<SpecStatus, React.ComponentType<{ className?: string }>> = {
  direct_ours: BadgeCheck,
  direct_competitor: Swords,
  value_engineer: Scale,
  unknown: CircleHelp,
};

/** Stage chip — color + icon + label (never color alone). */
export function StageBadge({ stage, className }: { stage: Stage; className?: string }) {
  const g = STAGE_GROUP[stage];
  const Icon = GROUP_ICONS[g];
  return (
    <Badge className={cn(GROUP_CLASS[g], className)} icon={<Icon aria-hidden />} data-stage={stage}>
      {STAGE_LABEL[stage]}
    </Badge>
  );
}

export function SpecChip({ status, className }: { status: SpecStatus | null | undefined; className?: string }) {
  const s = status ?? "unknown";
  const Icon = SPEC_ICONS[s];
  return (
    <Badge className={cn(SPEC_CLASS[s], className)} icon={<Icon aria-hidden />}>
      {SPEC_STATUS_LABEL[s]}
    </Badge>
  );
}

/** Score 0–100. Ring weight grows with score; number always visible. */
export function ScoreBadge({ score, size = "md", breakdown }: { score: number | null | undefined; size?: "sm" | "md" | "lg"; breakdown?: Record<string, number> }) {
  const v = Math.max(0, Math.min(100, Math.round(score ?? 0)));
  const dim = size === "sm" ? 28 : size === "lg" ? 56 : 36;
  const stroke = size === "lg" ? 5 : 3;
  const r = (dim - stroke) / 2;
  const c = 2 * Math.PI * r;
  const tier = v >= 75 ? "high" : v >= 50 ? "mid" : "low";
  const color = tier === "high" ? "var(--primary)" : tier === "mid" ? "var(--series-1)" : "var(--text-muted)";
  const el = (
    <span className="relative inline-grid shrink-0 place-items-center" style={{ width: dim, height: dim }} role="img" aria-label={`Score ${v} of 100`} data-score={v}>
      <svg width={dim} height={dim} className="-rotate-90">
        <circle cx={dim / 2} cy={dim / 2} r={r} fill="none" stroke="var(--border)" strokeWidth={stroke} />
        <circle cx={dim / 2} cy={dim / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeDasharray={`${(v / 100) * c} ${c}`} strokeLinecap="round" />
      </svg>
      <span className={cn("num absolute font-semibold", size === "lg" ? "text-lg" : size === "sm" ? "text-[10px]" : "text-xs")}>{v}</span>
    </span>
  );
  if (!breakdown) return el;
  return (
    <Tooltip
      content={
        <div className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-0.5">
          {Object.entries(breakdown).map(([k, n]) => (
            <React.Fragment key={k}>
              <span className="capitalize">{k}</span>
              <span className="num text-right">{Math.round(n)}</span>
            </React.Fragment>
          ))}
        </div>
      }
    >
      <button type="button" className="rounded-full">{el}</button>
    </Tooltip>
  );
}

/** Bid-date urgency from the rules engine: urgent (≤7d) · soon (≤21d) · overdue. Red dot is the only full-strength red use. */
export function UrgencyFlag({ urgency }: { urgency: "urgent" | "soon" | "normal" | "overdue" | "unknown" | string | null | undefined }) {
  if (urgency === "urgent")
    return (
      <span className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-semibold text-fg">
        <Flame className="size-3.5 text-urgent" aria-hidden /> Bid ≤ 7d
      </span>
    );
  if (urgency === "soon")
    return (
      <span className="inline-flex items-center gap-1 whitespace-nowrap text-xs text-muted">
        <Clock className="size-3.5" aria-hidden /> Bid ≤ 21d
      </span>
    );
  if (urgency === "overdue")
    return (
      <span className="inline-flex items-center gap-1 whitespace-nowrap text-xs text-danger">
        <AlertTriangle className="size-3.5" aria-hidden /> Bid passed
      </span>
    );
  return null;
}

/** Horizontal stepper over the happy path; shows off-path stages (Lost/On hold) as a terminal chip. */
export function StageStepper({ stage, onSelect, allowed }: { stage: Stage; onSelect?: (s: Stage) => void; allowed?: Stage[] }) {
  const idx = HAPPY_PATH.indexOf(stage);
  return (
    <ol className="flex items-center gap-0 overflow-x-auto pb-1" aria-label="Project stage">
      {HAPPY_PATH.map((s, i) => {
        const done = idx >= 0 && i < idx;
        const current = s === stage;
        const can = allowed?.includes(s);
        return (
          <li key={s} className="flex items-center">
            {i > 0 && <span className={cn("h-px w-4 sm:w-6", done || current ? "bg-primary" : "bg-border-strong")} aria-hidden />}
            <button
              type="button"
              disabled={!onSelect || !can}
              onClick={() => onSelect?.(s)}
              aria-current={current ? "step" : undefined}
              title={can ? `Move to ${STAGE_LABEL[s]}` : STAGE_LABEL[s]}
              className={cn(
                "flex items-center gap-1.5 whitespace-nowrap rounded-pill border px-2 py-1 text-xs transition-colors",
                current && "border-primary bg-primary text-primary-fg",
                done && "border-transparent bg-primary-soft text-primary-soft-fg",
                !current && !done && "border-border-strong text-muted",
                can && !current && "cursor-pointer border-dashed border-primary text-fg hover:bg-primary-soft",
              )}
            >
              {done ? <Check className="size-3" aria-hidden /> : <CircleDot className="size-3" aria-hidden />}
              {STAGE_LABEL[s]}
            </button>
          </li>
        );
      })}
      {idx < 0 && (
        <li className="ml-3">
          <StageBadge stage={stage} />
        </li>
      )}
    </ol>
  );
}

export interface ProjectCardData {
  id: string;
  number?: string | null;
  name: string;
  city?: string | null;
  state?: string | null;
  stage: Stage;
  score?: number | null;
  specStatus?: SpecStatus | null;
  estValueUsd?: number | null;
  sqFt?: number | null;
  bidDate?: string | null;
  owner?: string | null;
  urgency?: string | null;
}

export function ProjectCard({ p, href, compact, draggable, onDragStart }: { p: ProjectCardData; href?: string; compact?: boolean; draggable?: boolean; onDragStart?: React.DragEventHandler }) {
  const Comp = href ? "a" : "div";
  return (
    <Comp
      href={href}
      draggable={draggable}
      onDragStart={onDragStart}
      data-project-id={p.id}
      className={cn(
        "group block rounded-lg border border-border bg-surface p-3 shadow-1 transition-shadow hover:shadow-2",
        href && "focus-visible:outline-2 focus-visible:outline-focus",
        draggable && "cursor-grab active:cursor-grabbing",
      )}
    >
      <div className="flex items-start gap-3">
        <ScoreBadge score={p.score} size="sm" />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <p className="truncate font-semibold group-hover:text-link">{p.name}</p>
          </div>
          <p className="mt-0.5 flex items-center gap-1 text-xs text-muted">
            {p.number && <span className="num">{p.number}</span>}
            {(p.city || p.state) && (
              <>
                <MapPin className="size-3" aria-hidden />
                {[p.city, p.state].filter(Boolean).join(", ")}
              </>
            )}
          </p>
        </div>
        <UrgencyFlag urgency={p.urgency} />
      </div>
      {!compact && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <SpecChip status={p.specStatus} />
        </div>
      )}
      <div className="mt-3 flex items-center justify-between gap-2 text-xs text-muted">
        <span className="num font-medium text-fg">{fmtUsd(p.estValueUsd, { compact: true })}</span>
        <span className="flex items-center gap-1">
          <Ruler className="size-3" aria-hidden />
          <span className="num">{p.sqFt ? fmtSqFt(p.sqFt).replace(" sq ft", "") : "—"}</span>
        </span>
        <span className="flex items-center gap-1">
          <CalendarDays className="size-3" aria-hidden />
          {fmtDate(p.bidDate, { month: "short", day: "numeric" })}
        </span>
        {p.owner !== undefined && <Avatar name={p.owner} size={20} />}
      </div>
    </Comp>
  );
}

/** Evidence row: page + snippet with highlighted term — every extracted field links to this. */
export function EvidenceSnippet({ page, snippet, term, href, className }: { page: number; snippet: string; term?: string; href?: string; className?: string }) {
  const parts = React.useMemo(() => {
    if (!term) return [snippet];
    const re = new RegExp(`(${term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})`, "ig");
    return snippet.split(re);
  }, [snippet, term]);
  const body = (
    <>
      <span className="num mr-2 inline-block rounded-sm bg-surface-sunk px-1 text-xs text-muted">p.{page}</span>
      <span className="text-sm">
        {parts.map((t, i) =>
          term && t.toLowerCase() === term.toLowerCase() ? (
            <mark key={i} className="rounded-sm bg-[color-mix(in_srgb,var(--series-4)_35%,transparent)] px-0.5 text-fg">
              {t}
            </mark>
          ) : (
            <React.Fragment key={i}>{t}</React.Fragment>
          ),
        )}
      </span>
    </>
  );
  return href ? (
    <a href={href} target="_blank" rel="noreferrer" className={cn("block rounded-md px-2 py-1.5 hover:bg-surface-sunk", className)}>
      {body}
    </a>
  ) : (
    <div className={cn("px-2 py-1.5", className)}>{body}</div>
  );
}

export type AdapterState = { name: string; mode: string; live: boolean; detail?: string; ok?: boolean };

export function AdapterStatus({ adapters }: { adapters: AdapterState[] }) {
  return (
    <ul className="divide-y divide-border rounded-lg border border-border bg-surface">
      {adapters.map((a) => (
        <li key={a.name} className="flex items-center gap-3 px-4 py-2.5">
          {a.live ? <PlugZap className="size-4 text-success" aria-hidden /> : <Plug className="size-4 text-muted" aria-hidden />}
          <span className="min-w-0 flex-1">
            <span className="font-medium">{a.name}</span>
            {a.detail && <span className="block truncate text-xs text-muted">{a.detail}</span>}
          </span>
          <Badge className={a.live ? "bg-delivery text-delivery-fg" : "bg-done text-done-fg"}>{a.mode}</Badge>
          {a.ok === false && (
            <span className="inline-flex items-center gap-1 text-xs text-danger">
              <AlertTriangle className="size-3.5" aria-hidden /> Unreachable
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}

export function ChannelIcon({ channel }: { channel: "email" | "teams" | string }) {
  return channel === "teams" ? <MessageSquare className="size-4 text-muted" aria-label="Teams" /> : <Mail className="size-4 text-muted" aria-label="Email" />;
}

/** Simple vertical activity timeline. */
export function Timeline({ items }: { items: Array<{ id: string; at: Date | string; actor?: string | null; title: React.ReactNode; body?: React.ReactNode; icon?: React.ReactNode }> }) {
  return (
    <ol className="relative ml-3 border-l border-border">
      {items.map((it) => (
        <li key={it.id} className="mb-4 ml-5">
          <span className="absolute -left-[9px] grid size-[18px] place-items-center rounded-full border border-border bg-surface text-muted [&_svg]:size-3">{it.icon ?? <CircleDot />}</span>
          <div className="flex flex-wrap items-baseline gap-x-2 text-sm">
            <span className="font-medium">{it.title}</span>
            <time className="text-xs text-muted">{typeof it.at === "string" ? new Date(it.at).toLocaleString("en-US") : it.at.toLocaleString("en-US")}</time>
            {it.actor && <span className="text-xs text-muted">· {it.actor}</span>}
          </div>
          {it.body && <div className="mt-1 text-sm text-muted">{it.body}</div>}
        </li>
      ))}
    </ol>
  );
}
