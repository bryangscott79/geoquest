import { adapterStatus } from "@gw/adapters";
import { digestItems, digestHtml, makeCtx, appUrl } from "@gw/services";
import { Card, CardHeader, AdapterStatus, Badge, TabsContent, fmtRelative, fmtUsd, cn } from "@gw/ui";
import { STAGES, STAGE_LABEL, type Criteria } from "@gw/core";
import { requireActor, can } from "@/lib/session";
import { settingsData, userMap } from "@/lib/queries";
import { PageHeader } from "@/components/page-header";
import { SettingsTabs } from "@/components/settings/tabs";
import { KeywordsEditor } from "@/components/settings/keywords";
import { CriteriaEditor } from "@/components/settings/criteria";
import { StageTable, TerritoriesEditor } from "@/components/settings/stages";
import { RunNow, SyncActions, UserRow } from "@/components/settings/misc";

export const metadata = { title: "Settings" };

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const a = await requireActor();
  const sp = await searchParams;
  const admin = can.admin(a);
  const [s, um] = await Promise.all([settingsData(), userMap()]);
  const ctx = makeCtx(a);
  let items = await digestItems(ctx, { userId: a.role === "sales" ? a.id : null });
  let window = "last 24 hours";
  if (!items.length) {
    items = await digestItems(ctx, { userId: a.role === "sales" ? a.id : null, since: new Date(Date.now() - 14 * 86_400_000) });
    window = "last 14 days (nothing new in 24h)";
  }
  const html = digestHtml({ recipientName: a.name, date: new Date(Date.now() + 86_400_000).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" }), items, appUrl: appUrl() });
  const status = adapterStatus();
  const lastRun = new Map<string, (typeof s.runs)[number]>();
  for (const r of s.runs) if (!lastRun.has(r.adapter)) lastRun.set(r.adapter, r);
  const activeCrit = s.crit.find((c) => c.active) ?? s.crit[0];
  const pendingSync = s.sync.filter((x) => x.status === "pending");

  return (
    <>
      <PageHeader title="Settings" description={admin ? "Changes here are audited. Criteria are versioned — old versions are kept." : "Read-only for your role. Ask an admin to change rules."} />
      <SettingsTabs initial={sp.tab ?? "rules"} pendingSync={pendingSync.length}>
        <TabsContent value="rules">
          <div className="grid gap-5 xl:grid-cols-2">
            <Card>
              <CardHeader title="Keyword rules" description="The deterministic keyword pass counts these on every page. Weights drive the keyword score; competitor terms flag displacement." />
              <KeywordsEditor rows={s.kw.map((k) => ({ id: k.id, term: k.term, kind: k.kind, weight: k.weight, active: k.active }))} readOnly={!admin} />
            </Card>
            <Card>
              <CardHeader title="Qualification criteria" description={activeCrit ? `Active: v${activeCrit.version} · ${s.crit.length} version${s.crit.length === 1 ? "" : "s"} on file` : "Defaults"} />
              <CriteriaEditor initial={(activeCrit?.rule as Criteria) ?? null} readOnly={!admin} />
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="pipeline">
          <div className="grid gap-5 xl:grid-cols-[1fr_1fr]">
            <Card>
              <CardHeader title="Stage SLAs & win probabilities" description="SLAs drive internal nudges; probabilities drive the weighted forecast." />
              <StageTable stages={STAGES.map((st) => ({ stage: st, label: STAGE_LABEL[st] }))} sla={s.stageSla as Record<string, number>} prob={s.stageProb as Record<string, number>} readOnly={!admin} />
            </Card>
            <Card>
              <CardHeader title="Territories" description="New opportunities route to the territory owner by state. Megas also notify leadership." />
              <TerritoriesEditor initial={s.territories.map((t) => ({ ...t, ownerId: t.ownerId ?? "" }))} users={um.list.filter((u) => ["sales", "leadership", "admin"].includes(u.role)).map((u) => ({ id: u.id, name: u.name }))} readOnly={!admin} />
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="integrations">
          <div className="flex flex-col gap-5">
            <Card>
              <CardHeader title="Adapters" description="Every external system sits behind an adapter. Switching to live needs only credentials + the env flag shown." actions={<RunNow />} />
              <div className="p-4">
                <AdapterStatus
                  adapters={status.map((x) => {
                    const r = lastRun.get(x.key) ?? lastRun.get(x.key === "mail" ? "graph" : x.key);
                    const live = !["mock", "local", "off", "disabled"].includes(x.mode);
                    return {
                      name: x.label,
                      mode: x.mode,
                      live,
                      ok: x.configured && r?.status !== "error",
                      detail: [`${x.envFlag}=${x.mode}`, x.missing.length ? `missing: ${x.missing.join(", ")}` : null, r ? `last run ${fmtRelative(r.startedAt)} · ${r.status}${r.counts ? ` · ${JSON.stringify(r.counts)}` : ""}${r.error ? ` · ${r.error}` : ""}` : null].filter(Boolean).join(" · "),
                    };
                  })}
                />
              </div>
            </Card>
            <Card>
              <CardHeader title="Recent integration runs" />
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-surface-sunk text-left text-xs text-muted"><tr><th className="px-4 py-2">When</th><th className="px-4 py-2">Adapter</th><th className="px-4 py-2">Mode</th><th className="px-4 py-2">Dir</th><th className="px-4 py-2">Status</th><th className="px-4 py-2">Counts</th></tr></thead>
                  <tbody>
                    {s.runs.slice(0, 15).map((r) => (
                      <tr key={r.id} className="border-t border-border">
                        <td className="px-4 py-2 text-xs text-muted">{fmtRelative(r.startedAt)}</td>
                        <td className="px-4 py-2">{r.adapter}</td>
                        <td className="px-4 py-2">{r.mode}</td>
                        <td className="px-4 py-2">{r.direction}</td>
                        <td className={cn("px-4 py-2", r.status === "error" && "text-danger")}>{r.status}{r.error ? ` — ${r.error}` : ""}</td>
                        <td className="num px-4 py-2 text-xs">{r.counts ? JSON.stringify(r.counts) : "—"}</td>
                      </tr>
                    ))}
                    {s.runs.length === 0 && <tr><td colSpan={6} className="px-4 py-6 text-center text-muted">No runs yet.</td></tr>}
                  </tbody>
                </table>
              </div>
            </Card>
            <Card>
              <CardHeader title="AI calls" description="Every LLM call is logged with model and prompt version. AI only drafts extractions and emails — never scores, routes or sends." />
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-surface-sunk text-left text-xs text-muted"><tr><th className="px-4 py-2">When</th><th className="px-4 py-2">Purpose</th><th className="px-4 py-2">Model</th><th className="px-4 py-2">Prompt</th><th className="px-4 py-2">Mode</th><th className="px-4 py-2 text-right">Tokens in/out</th><th className="px-4 py-2">OK</th></tr></thead>
                  <tbody>
                    {s.llm.map((c) => (
                      <tr key={c.id} className="border-t border-border">
                        <td className="px-4 py-2 text-xs text-muted">{fmtRelative(c.createdAt)}</td>
                        <td className="px-4 py-2">{c.purpose}</td>
                        <td className="num px-4 py-2 text-xs">{c.model}</td>
                        <td className="px-4 py-2 text-xs">{c.promptVersion}</td>
                        <td className="px-4 py-2">{c.mode}</td>
                        <td className="num px-4 py-2 text-right text-xs">{c.inputTokens ?? "—"} / {c.outputTokens ?? "—"}</td>
                        <td className={cn("px-4 py-2", !c.ok && "text-danger")}>{c.ok ? "✓" : `✗ ${c.error ?? ""}`}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="sync">
          <Card>
            <CardHeader title="Salesforce sync queue" description="Phase 1: nothing is written to Salesforce until someone approves it here." />
            <ul className="divide-y divide-border">
              {s.sync.map((x) => (
                <li key={x.id} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm" data-testid="sync-row">
                  <Badge className={x.status === "pending" ? "bg-quoting text-quoting-fg" : x.status === "sent" ? "bg-delivery text-delivery-fg" : x.status === "failed" ? "bg-negative text-negative-fg" : undefined}>{x.status}</Badge>
                  <span className="font-medium">{x.operation}</span>
                  <span className="text-muted">{x.entity}</span>
                  <code className="num max-w-xl truncate rounded-sm bg-surface-sunk px-1.5 py-0.5 text-xs">{JSON.stringify(x.payload)}</code>
                  <span className="text-xs text-muted">{fmtRelative(x.createdAt)}</span>
                  {x.status === "pending" && can.send(a) && <span className="ml-auto"><SyncActions id={x.id} /></span>}
                  {x.error && <span className="basis-full text-xs text-danger">{x.error}</span>}
                </li>
              ))}
              {s.sync.length === 0 && <li className="px-4 py-8 text-center text-sm text-muted">Queue is empty.</li>}
            </ul>
          </Card>
        </TabsContent>

        <TabsContent value="digest">
          <Card>
            <CardHeader title="Digest preview" description={`What tomorrow's 7:00 AM email will contain for you — ${items.length} item${items.length === 1 ? "" : "s"} from the ${window}. Total ${fmtUsd(items.reduce((n, i) => n + (i.valueUsd ?? 0), 0), { compact: true })}.`} />
            <div className="bg-surface-sunk p-4">
              <iframe title="Digest email preview" srcDoc={html} sandbox="" className="h-[720px] w-full rounded-md border border-border bg-white" />
            </div>
          </Card>
        </TabsContent>

        <TabsContent value="users">
          <Card>
            <CardHeader title="Users & roles" description="SSO users must be provisioned here; the role comes from Groundwork, not the identity provider." />
            <table className="w-full text-sm">
              <thead className="bg-surface-sunk text-left text-xs text-muted"><tr><th className="px-4 py-2">Name</th><th className="px-4 py-2">Email</th><th className="px-4 py-2">Territory</th><th className="px-4 py-2">Role</th><th className="px-4 py-2">Active</th></tr></thead>
              <tbody>{um.list.map((u) => <UserRow key={u.id} u={{ id: u.id, name: u.name, email: u.email, territory: u.territory, role: u.role, active: u.active }} readOnly={!admin || u.id === a.id} />)}</tbody>
            </table>
          </Card>
        </TabsContent>
      </SettingsTabs>
    </>
  );
}
