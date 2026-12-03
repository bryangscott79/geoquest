import { TrendingUp, Wallet, Trophy, Layers } from "lucide-react";
import { StatTile, Card, CardHeader, fmtUsd } from "@gw/ui";
import { weightedForecast, PRODUCT_LABEL, PRODUCT_TYPES, monthKey, type ProductType, type Stage } from "@gw/core";
import { requireActor } from "@/lib/session";
import { forecastInputs } from "@/lib/queries";
import { PageHeader } from "@/components/page-header";
import { ForecastView } from "@/components/forecast-view";

export const metadata = { title: "Forecast" };
const WON: Stage[] = ["WON", "SHOP_DRAWINGS", "DRAWINGS_APPROVED", "SENT_TO_PLANT", "IN_PRODUCTION", "READY_TO_SHIP", "SHIPPED", "CLOSED"];

export default async function ForecastPage() {
  await requireActor();
  const { rows, lastQuote, probs } = await forecastInputs();
  const now = new Date();
  const cells = weightedForecast(
    rows.map((p) => {
      const q = lastQuote.get(p.id);
      const expected = WON.includes(p.stage) ? p.stageEnteredAt : p.bidDate ?? (q ? new Date(q.getTime() + 30 * 86_400_000) : null);
      return { id: p.id, stage: p.stage, valueUsd: p.estValueUsd, sqFt: p.estSqFt, productType: (p.productTypes[0] as ProductType) ?? null, expectedDate: expected };
    }),
    probs,
  );
  const start = monthKey(new Date(now.getFullYear(), now.getMonth() - 2, 15));
  const end = monthKey(new Date(now.getFullYear(), now.getMonth() + 10, 15));
  const months: string[] = [];
  for (let d = new Date(now.getFullYear(), now.getMonth() - 2, 15); monthKey(d) <= end; d = new Date(d.getFullYear(), d.getMonth() + 1, 15)) months.push(monthKey(d));
  const inWin = cells.filter((c) => c.month >= start && c.month <= end);
  const series = [...PRODUCT_TYPES.map((p) => ({ key: p as string, label: PRODUCT_LABEL[p] })), { key: "unspecified", label: "Unspecified" }];
  const data = months.map((m) => ({ x: m, values: Object.fromEntries(series.map((s) => [s.key, inWin.filter((c) => c.month === m && c.productType === s.key).reduce((n, c) => n + c.weightedUsd, 0)])) }));
  const sqft = months.map((m) => ({ x: m, values: Object.fromEntries(series.map((s) => [s.key, inWin.filter((c) => c.month === m && c.productType === s.key).reduce((n, c) => n + c.weightedSqFt, 0)])) }));
  const weighted = inWin.reduce((n, c) => n + c.weightedUsd, 0);
  const pipeline = inWin.reduce((n, c) => n + c.pipelineUsd, 0);
  const ytd = rows.filter((p) => WON.includes(p.stage) && p.stageEnteredAt.getFullYear() === now.getFullYear()).reduce((n, p) => n + (p.estValueUsd ?? 0), 0);
  const thisQ = inWin.filter((c) => { const [y, mm] = c.month.split("-").map(Number); return y === now.getFullYear() && Math.floor((mm! - 1) / 3) === Math.floor(now.getMonth() / 3); }).reduce((n, c) => n + c.weightedUsd, 0);

  return (
    <>
      <PageHeader title="Forecast" description="Weighted pipeline by month: stage probability × value, split by product type. Won work counts at 100% in the month it was won. Probabilities are editable in Settings." />
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Weighted, next 12 mo" value={fmtUsd(weighted, { compact: true })} icon={<TrendingUp />} />
        <StatTile label="Unweighted pipeline" value={fmtUsd(pipeline, { compact: true })} icon={<Layers />} />
        <StatTile label="This quarter (weighted)" value={fmtUsd(thisQ, { compact: true })} icon={<Wallet />} />
        <StatTile label="Won this year" value={fmtUsd(ytd, { compact: true })} icon={<Trophy />} />
      </div>
      <Card>
        <CardHeader title="Weighted forecast by product type" description="Hover a month for the split. Switch to the table for exact figures." />
        <div className="p-4"><ForecastView data={data} sqft={sqft} series={series} /></div>
      </Card>
    </>
  );
}
