import { notFound } from "next/navigation";
import { palette, lightRoles, darkRoles, CONTRAST_PAIRS, contrast, scale } from "@gw/ui/tokens";
import { Card, CardHeader } from "@gw/ui";
import { requireActor } from "@/lib/session";
import { PageHeader } from "@/components/page-header";
import { DesignShowcase } from "@/components/design-showcase";

export const metadata = { title: "Design system" };

export default async function DesignPage() {
  const a = await requireActor();
  if (process.env.NODE_ENV === "production" && a.role !== "admin" && process.env.SHOW_DESIGN !== "true") notFound();
  const pairs = CONTRAST_PAIRS.map((p) => ({
    ...p,
    light: contrast(lightRoles[p.fg]!, lightRoles[p.bg]!),
    dark: contrast(darkRoles[p.fg]!, darkRoles[p.bg]!),
  }));
  const groups: Array<[string, string[]]> = [
    ["Concrete (neutrals)", Object.keys(palette).filter((k) => k.startsWith("concrete"))],
    ["GeoQuest blue → navy", Object.keys(palette).filter((k) => k.startsWith("gq-blue") || k.startsWith("gq-navy"))],
    ["Sky & signal", Object.keys(palette).filter((k) => k.startsWith("gq-sky") || k.startsWith("gq-red"))],
    ["Semantic", Object.keys(palette).filter((k) => /^(success|warning|danger)/.test(k))],
  ];
  return (
    <>
      <PageHeader
        eyebrow="Groundwork Design System"
        title="Living style guide"
        description="Tokens and components themed to the GeoQuest brand: GeoQuest blue #004489, navy #031247, the red signal #E20025 (urgency only, never a full surface), sky #0098DB for focus and data, and warm “concrete” greys. Inter stands in for the licensed brand face. Toggle the theme in the top bar to check dark mode."
      />
      <div className="flex flex-col gap-6">
        <Card>
          <CardHeader title="Palette" description="Raw values — components never use these directly, only role tokens." />
          <div className="grid gap-6 p-4 md:grid-cols-2">
            {groups.map(([name, keys]) => (
              <div key={name}>
                <p className="mb-2 text-sm font-semibold">{name}</p>
                <div className="grid grid-cols-4 gap-2 sm:grid-cols-5">
                  {keys.map((k) => (
                    <div key={k} className="text-xs">
                      <div className="h-12 rounded-md border border-border" style={{ background: palette[k as keyof typeof palette] }} />
                      <p className="mt-1 truncate font-medium">{k}</p>
                      <p className="num text-muted">{palette[k as keyof typeof palette]}</p>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <CardHeader title="Role tokens" description="What components use. Each has a light and a dark value; dark values are chosen, not inverted." />
          <div className="grid grid-cols-2 gap-2 p-4 sm:grid-cols-4 lg:grid-cols-6">
            {Object.keys(lightRoles).map((k) => (
              <div key={k} className="rounded-md border border-border p-2 text-xs">
                <div className="flex h-8 overflow-hidden rounded-sm border border-border">
                  <span className="flex-1" style={{ background: lightRoles[k] }} title={`light ${lightRoles[k]}`} />
                  <span className="flex-1" style={{ background: darkRoles[k] }} title={`dark ${darkRoles[k]}`} />
                </div>
                <p className="num mt-1 truncate">{k}</p>
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <CardHeader title="Contrast (WCAG 2.2 AA)" description="Computed from the tokens; the same check runs as a unit test (packages/ui/test/tokens.test.ts)." />
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-surface-sunk text-left text-xs text-muted"><tr><th className="px-4 py-2">Pair</th><th className="px-4 py-2">Tokens</th><th className="px-4 py-2 text-right">Min</th><th className="px-4 py-2 text-right">Light</th><th className="px-4 py-2 text-right">Dark</th></tr></thead>
              <tbody>
                {pairs.map((p) => (
                  <tr key={p.label} className="border-t border-border">
                    <td className="px-4 py-1.5">{p.label}</td>
                    <td className="num px-4 py-1.5 text-xs text-muted">{p.fg} on {p.bg}</td>
                    <td className="num px-4 py-1.5 text-right">{p.min}:1</td>
                    <td className={`num px-4 py-1.5 text-right ${p.light >= p.min ? "text-success" : "text-danger"}`}>{p.light.toFixed(2)} {p.light >= p.min ? "✓" : "✗"}</td>
                    <td className={`num px-4 py-1.5 text-right ${p.dark >= p.min ? "text-success" : "text-danger"}`}>{p.dark.toFixed(2)} {p.dark >= p.min ? "✓" : "✗"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <Card>
          <CardHeader title="Type, space, radius, elevation" />
          <div className="grid gap-6 p-4 lg:grid-cols-2">
            <div className="flex flex-col gap-2">
              {(["3xl", "2xl", "xl", "lg", "md", "base", "sm", "xs"] as const).map((s) => (
                <p key={s} style={{ fontSize: scale[`--text-${s}`] }} className="truncate">
                  <span className="num mr-3 inline-block w-16 text-xs text-muted">{s} {scale[`--text-${s}`]}</span>Fabric-formed concrete revetment
                </p>
              ))}
              <p className="num mt-2 text-md">$1,284,500 · 48,000 sq ft · GQ-26-0042 <span className="text-xs text-muted">(mono, tabular)</span></p>
            </div>
            <div className="flex flex-col gap-4">
              <div className="flex flex-wrap items-end gap-2">
                {[1, 2, 3, 4, 5, 6, 8, 10, 12].map((n) => (
                  <div key={n} className="text-center text-xs"><div className="bg-primary" style={{ width: scale[`--space-${n}` as keyof typeof scale], height: scale[`--space-${n}` as keyof typeof scale] }} /><span className="num text-muted">{n}</span></div>
                ))}
              </div>
              <div className="flex gap-3">
                {(["sm", "md", "lg", "pill"] as const).map((r) => <div key={r} className="grid size-16 place-items-center border border-border-strong bg-surface-sunk text-xs" style={{ borderRadius: scale[`--radius-${r}`] }}>{r}</div>)}
              </div>
              <div className="flex gap-4">
                {[1, 2, 3].map((n) => <div key={n} className="grid size-20 place-items-center rounded-lg bg-surface text-xs" style={{ boxShadow: `var(--shadow-${n})` }}>shadow-{n}</div>)}
              </div>
            </div>
          </div>
        </Card>

        <DesignShowcase />
      </div>
    </>
  );
}
