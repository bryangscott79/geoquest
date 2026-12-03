"use client";
import * as React from "react";
import { BarChart3, Table2 } from "lucide-react";
import { StackedBarChart, Button, fmtUsd, fmtNum } from "@gw/ui";

type Row = { x: string; values: Record<string, number> };
const monthLabel = (m: string) => new Date(`${m}-15T12:00:00Z`).toLocaleDateString("en-US", { month: "short", year: "2-digit", timeZone: "UTC" });

export function ForecastView({ data, sqft, series }: { data: Row[]; sqft: Row[]; series: Array<{ key: string; label: string }> }) {
  const [mode, setMode] = React.useState<"chart" | "table">("chart");
  const [metric, setMetric] = React.useState<"usd" | "sqft">("usd");
  const rows = (metric === "usd" ? data : sqft).map((r) => ({ ...r, x: monthLabel(r.x) }));
  const fmt = metric === "usd" ? (n: number) => fmtUsd(n, { compact: true }) : (n: number) => fmtNum(n);
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="flex rounded-md border border-border-strong p-0.5" role="group" aria-label="View">
          <Button size="sm" variant={mode === "chart" ? "primary" : "ghost"} aria-pressed={mode === "chart"} onClick={() => setMode("chart")}><BarChart3 /> Chart</Button>
          <Button size="sm" variant={mode === "table" ? "primary" : "ghost"} aria-pressed={mode === "table"} onClick={() => setMode("table")}><Table2 /> Table</Button>
        </div>
        <div className="flex rounded-md border border-border-strong p-0.5" role="group" aria-label="Measure">
          <Button size="sm" variant={metric === "usd" ? "primary" : "ghost"} aria-pressed={metric === "usd"} onClick={() => setMetric("usd")}>Value</Button>
          <Button size="sm" variant={metric === "sqft" ? "primary" : "ghost"} aria-pressed={metric === "sqft"} onClick={() => setMetric("sqft")}>Quantity (sq ft)</Button>
        </div>
      </div>
      {mode === "chart" ? (
        <StackedBarChart data={rows} series={series} format={fmt} label={`Weighted forecast by month, ${metric === "usd" ? "US dollars" : "square feet"}, stacked by product type`} />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-surface-sunk text-xs text-muted">
              <tr><th className="px-3 py-2 text-left">Month</th>{series.map((s) => <th key={s.key} className="px-3 py-2 text-right">{s.label}</th>)}<th className="px-3 py-2 text-right">Total</th></tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const t = series.reduce((n, s) => n + (r.values[s.key] ?? 0), 0);
                return (
                  <tr key={r.x} className="border-t border-border">
                    <td className="px-3 py-2 font-medium">{r.x}</td>
                    {series.map((s) => <td key={s.key} className="num px-3 py-2 text-right">{r.values[s.key] ? (metric === "usd" ? fmtUsd(r.values[s.key]) : fmtNum(r.values[s.key])) : "—"}</td>)}
                    <td className="num px-3 py-2 text-right font-semibold">{metric === "usd" ? fmtUsd(t) : fmtNum(t)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
