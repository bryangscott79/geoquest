"use client";

import * as React from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, Columns3, Rows3, Rows4, Bookmark, Trash2, TrendingUp, TrendingDown, Minus } from "lucide-react";
import { cn } from "../cn";
import { Button, Checkbox, Popover, PopoverTrigger, PopoverContent, Input, Tooltip } from "../primitives";

/* ── StatTile ───────────────────────────────────────────────────── */
export function StatTile({ label, value, delta, hint, icon, href }: { label: string; value: React.ReactNode; delta?: { value: string; dir: "up" | "down" | "flat"; good?: boolean }; hint?: string; icon?: React.ReactNode; href?: string }) {
  const Comp = href ? "a" : "div";
  const D = delta?.dir === "up" ? TrendingUp : delta?.dir === "down" ? TrendingDown : Minus;
  return (
    <Comp href={href} className={cn("block rounded-lg border border-border bg-surface p-4 shadow-1", href && "hover:shadow-2")}>
      <div className="flex items-center justify-between text-sm text-muted">
        <span>{label}</span>
        {icon && <span className="[&_svg]:size-4">{icon}</span>}
      </div>
      <div className="num mt-1 text-2xl font-semibold tracking-tight text-fg">{value}</div>
      {(delta || hint) && (
        <div className="mt-1 flex items-center gap-2 text-xs">
          {delta && (
            <span className={cn("inline-flex items-center gap-0.5 font-medium", delta.good === undefined ? "text-muted" : delta.good ? "text-success" : "text-danger")}>
              <D className="size-3.5" aria-hidden />
              {delta.value}
            </span>
          )}
          {hint && <span className="text-muted">{hint}</span>}
        </div>
      )}
    </Comp>
  );
}

/* ── Sparkline ──────────────────────────────────────────────────── */
export function Sparkline({ values, width = 96, height = 24, label }: { values: number[]; width?: number; height?: number; label: string }) {
  if (values.length < 2) return null;
  const max = Math.max(...values, 1);
  const min = Math.min(...values, 0);
  const pts = values.map((v, i) => [(i / (values.length - 1)) * (width - 2) + 1, height - 2 - ((v - min) / (max - min || 1)) * (height - 4)] as const);
  return (
    <svg width={width} height={height} role="img" aria-label={label}>
      <polyline points={pts.map((p) => p.join(",")).join(" ")} fill="none" stroke="var(--series-1)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={pts.at(-1)![0]} cy={pts.at(-1)![1]} r={2.5} fill="var(--series-1)" stroke="var(--surface)" strokeWidth={1.5} />
    </svg>
  );
}

/* ── Stacked bar chart (forecast) ──────────────────────────────────
   Single y-axis; series colors in fixed order; 2px surface gaps between
   segments; legend always shown; hover tooltip per bar; table view provided
   by the caller (light palette contrast WARN ⇒ table + legend are mandatory). */
export interface StackedSeries { key: string; label: string }
export function StackedBarChart({ data, series, height = 260, format = (n: number) => String(n), label }: { data: Array<{ x: string; values: Record<string, number> }>; series: StackedSeries[]; height?: number; format?: (n: number) => string; label: string }) {
  const [hover, setHover] = React.useState<number | null>(null);
  const totals = data.map((d) => series.reduce((s, k) => s + (d.values[k.key] ?? 0), 0));
  const rawMax = Math.max(...totals, 1);
  const step = niceStep(rawMax / 4);
  const max = Math.ceil(rawMax / step) * step;
  const padL = 56, padB = 24, padT = 8, W = 720;
  const innerW = W - padL - 8;
  const innerH = height - padB - padT;
  const bw = Math.min(48, (innerW / Math.max(data.length, 1)) * 0.6);
  const y = (v: number) => padT + innerH - (v / max) * innerH;
  const ticks = Array.from({ length: Math.round(max / step) + 1 }, (_, i) => i * step);

  return (
    <div className="relative">
      <ul className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-fg" aria-label="Legend">
        {series.map((s, i) => (
          <li key={s.key} className="flex items-center gap-1.5">
            <span className="inline-block size-2.5 rounded-sm" style={{ background: `var(--series-${i + 1})` }} aria-hidden />
            {s.label}
          </li>
        ))}
      </ul>
      <svg viewBox={`0 0 ${W} ${height}`} className="w-full" role="img" aria-label={label} onMouseLeave={() => setHover(null)}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={padL} x2={W - 8} y1={y(t)} y2={y(t)} stroke="var(--grid)" strokeWidth={1} />
            <text x={padL - 8} y={y(t)} dy="0.32em" textAnchor="end" fontSize={11} fill="var(--text-muted)" className="num">
              {format(t)}
            </text>
          </g>
        ))}
        {data.map((d, i) => {
          const cx = padL + (innerW / data.length) * (i + 0.5);
          let acc = 0;
          const segs = series.map((s, si) => {
            const v = d.values[s.key] ?? 0;
            const y0 = y(acc);
            acc += v;
            const y1 = y(acc);
            return { si, v, y0, y1 };
          }).filter((s) => s.v > 0);
          return (
            <g key={d.x} onMouseEnter={() => setHover(i)}>
              <rect x={cx - (innerW / data.length) / 2} y={padT} width={innerW / data.length} height={innerH} fill="transparent" />
              {segs.map((s, k) => {
                const top = k === segs.length - 1;
                const h = Math.max(0, s.y0 - s.y1 - (k > 0 ? 2 : 0));
                return top ? (
                  <path key={s.si} d={roundedTop(cx - bw / 2, s.y1, bw, h, Math.min(4, h))} fill={`var(--series-${s.si + 1})`} opacity={hover === null || hover === i ? 1 : 0.55} />
                ) : (
                  <rect key={s.si} x={cx - bw / 2} y={s.y1} width={bw} height={h} fill={`var(--series-${s.si + 1})`} opacity={hover === null || hover === i ? 1 : 0.55} />
                );
              })}
              <text x={cx} y={height - 6} textAnchor="middle" fontSize={11} fill="var(--text-muted)">
                {d.x}
              </text>
            </g>
          );
        })}
        <line x1={padL} x2={W - 8} y1={y(0)} y2={y(0)} stroke="var(--border-strong)" />
      </svg>
      {hover !== null && data[hover] && (
        <div className="pointer-events-none absolute right-2 top-8 min-w-44 rounded-md border border-border bg-surface-raised p-2 text-xs shadow-2" role="status">
          <p className="mb-1 font-semibold">{data[hover]!.x}</p>
          {series.map((s, i) => (
            <p key={s.key} className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-1.5">
                <span className="inline-block size-2 rounded-sm" style={{ background: `var(--series-${i + 1})` }} />
                {s.label}
              </span>
              <span className="num">{format(data[hover]!.values[s.key] ?? 0)}</span>
            </p>
          ))}
          <p className="mt-1 flex justify-between border-t border-border pt-1 font-semibold">
            <span>Total</span>
            <span className="num">{format(totals[hover]!)}</span>
          </p>
        </div>
      )}
    </div>
  );
}

function niceStep(raw: number) {
  const p = 10 ** Math.floor(Math.log10(Math.max(raw, 1)));
  const n = raw / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p;
}
function roundedTop(x: number, y: number, w: number, h: number, r: number) {
  return `M${x},${y + h} V${y + r} Q${x},${y} ${x + r},${y} H${x + w - r} Q${x + w},${y} ${x + w},${y + r} V${y + h} Z`;
}

/* ── DataTable ──────────────────────────────────────────────────── */
export interface Column<T> {
  key: string;
  header: string;
  cell: (row: T) => React.ReactNode;
  sortValue?: (row: T) => string | number | null | undefined;
  align?: "left" | "right";
  width?: string;
  defaultHidden?: boolean;
}

type View = { name: string; hidden: string[]; sort: { key: string; dir: "asc" | "desc" } | null; density: "compact" | "default" };

function useStored<T>(key: string, init: T): [T, (v: T) => void] {
  const [v, setV] = React.useState<T>(init);
  React.useEffect(() => {
    try {
      const raw = localStorage.getItem(key);
      if (raw) setV(JSON.parse(raw));
    } catch {}
  }, [key]);
  const set = React.useCallback(
    (nv: T) => {
      setV(nv);
      try {
        localStorage.setItem(key, JSON.stringify(nv));
      } catch {}
    },
    [key],
  );
  return [v, set];
}

export function DataTable<T extends { id: string }>({
  id,
  rows,
  columns,
  onRowClick,
  rowHref,
  bulkActions,
  empty,
  initialSort,
}: {
  id: string;
  rows: T[];
  columns: Column<T>[];
  onRowClick?: (r: T) => void;
  rowHref?: (r: T) => string;
  bulkActions?: (selected: T[], clear: () => void) => React.ReactNode;
  empty?: React.ReactNode;
  initialSort?: { key: string; dir: "asc" | "desc" };
}) {
  const [view, setView] = useStored<View>(`gw.table.${id}.view`, {
    name: "Default",
    hidden: columns.filter((c) => c.defaultHidden).map((c) => c.key),
    sort: initialSort ?? null,
    density: "default",
  });
  const [saved, setSaved] = useStored<View[]>(`gw.table.${id}.saved`, []);
  const [selected, setSelected] = React.useState<Set<string>>(new Set());
  const [viewName, setViewName] = React.useState("");

  const visible = columns.filter((c) => !view.hidden.includes(c.key));
  const sorted = React.useMemo(() => {
    if (!view.sort) return rows;
    const col = columns.find((c) => c.key === view.sort!.key);
    if (!col?.sortValue) return rows;
    const dir = view.sort.dir === "asc" ? 1 : -1;
    return [...rows].sort((a, b) => {
      const x = col.sortValue!(a), y = col.sortValue!(b);
      if (x == null && y == null) return 0;
      if (x == null) return 1;
      if (y == null) return -1;
      return (x < y ? -1 : x > y ? 1 : 0) * dir;
    });
  }, [rows, columns, view.sort]);

  const toggleSort = (k: string) => {
    const cur = view.sort;
    setView({ ...view, sort: cur?.key !== k ? { key: k, dir: "desc" } : cur.dir === "desc" ? { key: k, dir: "asc" } : null });
  };
  const allSel = rows.length > 0 && selected.size === rows.length;
  const selRows = rows.filter((r) => selected.has(r.id));
  const rowH = view.density === "compact" ? "h-[var(--row-h-compact)]" : "h-[var(--row-h-default)]";

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        {bulkActions && selected.size > 0 ? (
          <div className="flex items-center gap-2 rounded-md bg-primary-soft px-3 py-1 text-sm text-primary-soft-fg">
            <span className="font-medium">{selected.size} selected</span>
            {bulkActions(selRows, () => setSelected(new Set()))}
          </div>
        ) : (
          <span className="text-sm text-muted">
            <span className="num">{rows.length}</span> rows
          </span>
        )}
        <div className="ml-auto flex items-center gap-1">
          {saved.length > 0 && (
            <select
              aria-label="Saved views"
              className="h-8 rounded-md border border-border-strong bg-surface px-2 text-sm"
              value=""
              onChange={(e) => {
                const v = saved.find((s) => s.name === e.target.value);
                if (v) setView(v);
              }}
            >
              <option value="">Saved views…</option>
              {saved.map((s) => (
                <option key={s.name} value={s.name}>
                  {s.name}
                </option>
              ))}
            </select>
          )}
          <Popover>
            <PopoverTrigger asChild>
              <Button size="sm" variant="ghost">
                <Bookmark /> Save view
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-64">
              <form
                className="flex flex-col gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!viewName.trim()) return;
                  setSaved([...saved.filter((s) => s.name !== viewName), { ...view, name: viewName.trim() }]);
                  setViewName("");
                }}
              >
                <Input placeholder="View name" value={viewName} onChange={(e) => setViewName(e.target.value)} aria-label="View name" />
                <Button type="submit" size="sm" variant="primary">
                  Save
                </Button>
                {saved.map((s) => (
                  <div key={s.name} className="flex items-center justify-between text-sm">
                    <span>{s.name}</span>
                    <button type="button" aria-label={`Delete ${s.name}`} onClick={() => setSaved(saved.filter((x) => x.name !== s.name))} className="text-muted hover:text-danger">
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                ))}
              </form>
            </PopoverContent>
          </Popover>
          <Popover>
            <PopoverTrigger asChild>
              <Button size="sm" variant="ghost">
                <Columns3 /> Columns
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-56">
              <div className="flex flex-col gap-2">
                {columns.map((c) => (
                  <label key={c.key} className="flex items-center gap-2 text-sm">
                    <Checkbox
                      checked={!view.hidden.includes(c.key)}
                      onCheckedChange={(on) => setView({ ...view, hidden: on ? view.hidden.filter((h) => h !== c.key) : [...view.hidden, c.key] })}
                    />
                    {c.header}
                  </label>
                ))}
              </div>
            </PopoverContent>
          </Popover>
          <Tooltip content={view.density === "compact" ? "Comfortable rows" : "Compact rows"}>
            <Button size="icon-sm" variant="ghost" aria-label="Toggle density" onClick={() => setView({ ...view, density: view.density === "compact" ? "default" : "compact" })}>
              {view.density === "compact" ? <Rows3 /> : <Rows4 />}
            </Button>
          </Tooltip>
        </div>
      </div>

      <div className="max-h-[70vh] overflow-auto rounded-lg border border-border bg-surface">
        <table className="w-full border-collapse text-sm">
          <thead className="sticky top-0 z-10 bg-surface-sunk">
            <tr className="text-left text-xs text-muted">
              {bulkActions && (
                <th className="w-10 px-3">
                  <Checkbox aria-label="Select all" checked={allSel ? true : selected.size ? "indeterminate" : false} onCheckedChange={() => setSelected(allSel ? new Set() : new Set(rows.map((r) => r.id)))} />
                </th>
              )}
              {visible.map((c) => {
                const s = view.sort?.key === c.key ? view.sort.dir : null;
                return (
                  <th key={c.key} style={{ width: c.width }} className={cn("h-9 whitespace-nowrap px-3 font-medium", c.align === "right" && "text-right")} aria-sort={s === "asc" ? "ascending" : s === "desc" ? "descending" : undefined}>
                    {c.sortValue ? (
                      <button type="button" onClick={() => toggleSort(c.key)} className={cn("inline-flex items-center gap-1 hover:text-fg", s && "text-fg")}>
                        {c.header}
                        {s === "asc" ? <ArrowUp className="size-3" /> : s === "desc" ? <ArrowDown className="size-3" /> : <ArrowUpDown className="size-3 opacity-40" />}
                      </button>
                    ) : (
                      c.header
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {sorted.length === 0 && (
              <tr>
                <td colSpan={visible.length + (bulkActions ? 1 : 0)} className="px-3 py-10 text-center text-muted">
                  {empty ?? "Nothing here yet."}
                </td>
              </tr>
            )}
            {sorted.map((r) => {
              const href = rowHref?.(r);
              return (
                <tr
                  key={r.id}
                  className={cn(rowH, "border-t border-border transition-colors hover:bg-surface-sunk", (onRowClick || href) && "cursor-pointer", selected.has(r.id) && "bg-primary-soft")}
                  onClick={(e) => {
                    if ((e.target as HTMLElement).closest("button,a,input,[role=checkbox]")) return;
                    if (onRowClick) onRowClick(r);
                    else if (href) window.location.href = href;
                  }}
                >
                  {bulkActions && (
                    <td className="px-3">
                      <Checkbox
                        aria-label="Select row"
                        checked={selected.has(r.id)}
                        onCheckedChange={(on) => {
                          const n = new Set(selected);
                          if (on) n.add(r.id);
                          else n.delete(r.id);
                          setSelected(n);
                        }}
                      />
                    </td>
                  )}
                  {visible.map((c) => (
                    <td key={c.key} className={cn("px-3 py-1", c.align === "right" && "num text-right")}>
                      {c.cell(r)}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ── Kanban ─────────────────────────────────────────────────────── */
export function Kanban<T extends { id: string }>({
  columns,
  items,
  columnOf,
  renderCard,
  onMove,
  canDrop,
}: {
  columns: Array<{ key: string; title: string; hint?: React.ReactNode; tone?: string }>;
  items: T[];
  columnOf: (t: T) => string;
  renderCard: (t: T, drag: { draggable: boolean; onDragStart: React.DragEventHandler }) => React.ReactNode;
  onMove?: (item: T, to: string) => void;
  canDrop?: (item: T, to: string) => boolean;
}) {
  const [dragging, setDragging] = React.useState<T | null>(null);
  const [over, setOver] = React.useState<string | null>(null);
  return (
    <div className="flex gap-3 overflow-x-auto pb-3">
      {columns.map((col) => {
        const list = items.filter((i) => columnOf(i) === col.key);
        const ok = dragging ? (canDrop ? canDrop(dragging, col.key) : true) : false;
        return (
          <section
            key={col.key}
            aria-label={col.title}
            className={cn(
              "flex w-72 shrink-0 flex-col rounded-lg border border-transparent bg-surface-sunk",
              dragging && ok && "border-dashed border-primary",
              dragging && !ok && columnOf(dragging) !== col.key && "opacity-50",
              over === col.key && ok && "bg-primary-soft",
            )}
            onDragOver={(e) => {
              if (dragging && ok) {
                e.preventDefault();
                setOver(col.key);
              }
            }}
            onDragLeave={() => setOver(null)}
            onDrop={(e) => {
              e.preventDefault();
              if (dragging && ok && columnOf(dragging) !== col.key) onMove?.(dragging, col.key);
              setDragging(null);
              setOver(null);
            }}
          >
            <header className="flex items-center justify-between gap-2 px-3 py-2">
              <h3 className={cn("text-sm font-semibold", col.tone)}>{col.title}</h3>
              <span className="num text-xs text-muted">{list.length}</span>
            </header>
            {col.hint && <div className="px-3 pb-2 text-xs text-muted">{col.hint}</div>}
            <div className="flex min-h-24 flex-col gap-2 px-2 pb-2">
              {list.map((t) =>
                renderCard(t, {
                  draggable: !!onMove,
                  onDragStart: (e) => {
                    e.dataTransfer.effectAllowed = "move";
                    setDragging(t);
                  },
                }),
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
}
