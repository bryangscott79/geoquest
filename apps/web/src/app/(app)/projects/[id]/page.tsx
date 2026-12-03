import { notFound } from "next/navigation";
import Link from "next/link";
import { ExternalLink, FolderOpen, MapPin, CalendarDays, User, Building2, AlertTriangle } from "lucide-react";
import { getAdapters } from "@gw/adapters";
import { ScoreBadge, SpecChip, StageBadge, UrgencyFlag, Card, CardHeader, Timeline, Tabs, TabsList, TabsTrigger, TabsContent, fmtUsd, fmtDate, fmtNum, Badge } from "@gw/ui";
import { TRANSITIONS, STAGE_LABEL, canTransition, type Stage } from "@gw/core";
import { guardContext, makeCtx } from "@gw/services";
import { requireActor, can } from "@/lib/session";
import { projectDetail, userMap } from "@/lib/queries";
import { StageControl } from "@/components/project/stage-control";
import { OverviewForm, NoteComposer } from "@/components/project/overview";
import { EvidencePanel } from "@/components/project/evidence";
import { ExtractionReview } from "@/components/project/extraction-review";
import { QuotesPanel } from "@/components/project/quotes";
import { EngineeringPanel } from "@/components/project/engineering";
import { ProductionPanel } from "@/components/project/production";
import { ProjectTabs } from "@/components/project/tabs";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const d = await projectDetail((await params).id).catch(() => null);
  return { title: d?.p.name ?? "Project" };
}

export default async function ProjectPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string; duplicate?: string }> }) {
  const a = await requireActor();
  const { id } = await params;
  const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [d, um] = await Promise.all([projectDetail(id), userMap()]);
  if (!d) notFound();
  const { p } = d;
  const gctx = await guardContext(makeCtx(a), id);
  const options = TRANSITIONS[p.stage].map((to) => {
    const r = canTransition(p.stage, to, gctx);
    return { to, label: STAGE_LABEL[to], ok: r.ok, reason: r.ok ? null : r.reasons.join(" ") };
  });
  const q = (p.qualification ?? {}) as { qualified?: boolean; tier?: string; urgency?: string; reasons?: string[]; valueUsd?: number | null; daysToBid?: number | null; criteriaVersion?: number };
  const factors = (Array.isArray(p.scoreBreakdown) ? p.scoreBreakdown : []) as Array<{ key: string; label: string; points: number; max: number; detail: string }>;
  const files = getAdapters().files;
  const docLinks = Object.fromEntries(d.docs.map((doc) => [doc.id, files.link(doc.fileRef)]));
  const draft = d.extractions.find((e) => e.e.status === "draft") ?? null;
  const owner = p.assignedTo ? um.byId.get(p.assignedTo) : null;
  const eor = d.contacts.find((c) => c.relation === "eor");
  const users = um.list.filter((u) => u.active).map((u) => ({ id: u.id, name: u.name, role: u.role }));
  const pds = d.docs.find((x) => x.kind === "pds");

  return (
    <>
      {sp.duplicate && (
        <p role="status" className="mb-4 flex items-center gap-2 rounded-md bg-quoting px-3 py-2 text-sm text-quoting-fg">
          <AlertTriangle className="size-4" /> This looks like a project we already track — your files were added here instead of creating a duplicate.
        </p>
      )}
      <nav aria-label="Breadcrumb" className="mb-2 text-xs text-muted">
        <Link href="/pipeline" className="hover:underline">Pipeline</Link> / <span className="num">{p.number}</span>
      </nav>

      <header className="mb-5 flex flex-wrap items-start gap-4">
        <ScoreBadge score={p.score} size="lg" breakdown={Object.fromEntries(factors.map((f) => [f.label, f.points]))} />
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-semibold tracking-tight">{p.name}</h1>
          <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted">
            <span className="flex items-center gap-1"><MapPin className="size-3.5" />{[p.city, p.state].filter(Boolean).join(", ") || "Location —"}</span>
            <span className="flex items-center gap-1"><CalendarDays className="size-3.5" />Bid {fmtDate(p.bidDate)}</span>
            <UrgencyFlag urgency={q.urgency} />
            <span className="flex items-center gap-1"><User className="size-3.5" />{owner?.name ?? "Unassigned"}</span>
            {p.ownerAgency && <span className="flex items-center gap-1"><Building2 className="size-3.5" />{p.ownerAgency}</span>}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <StageBadge stage={p.stage} />
            <SpecChip status={p.specStatus} />
            {q.tier && q.tier !== "unknown" && <Badge>{q.tier} tier</Badge>}
            {p.sharepointFolderUrl && (
              <a href={p.sharepointFolderUrl} className="inline-flex items-center gap-1 text-xs text-link hover:underline" target="_blank" rel="noreferrer">
                <FolderOpen className="size-3.5" /> Project folder <ExternalLink className="size-3" />
              </a>
            )}
          </div>
        </div>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-1 text-right">
          <dt className="text-xs text-muted">Est. value</dt>
          <dt className="text-xs text-muted">Est. area</dt>
          <dd className="num text-xl font-semibold">{fmtUsd(p.estValueUsd ?? q.valueUsd ?? null, { compact: true })}</dd>
          <dd className="num text-xl font-semibold">{p.estSqFt ? `${fmtNum(p.estSqFt)}` : "—"}<span className="ml-1 text-xs font-normal text-muted">sq ft</span></dd>
        </dl>
      </header>

      <Card className="mb-5 p-3">
        <StageControl projectId={p.id} stage={p.stage} options={options} readOnly={a.role === "plant_viewer" && !["SENT_TO_PLANT", "IN_PRODUCTION", "READY_TO_SHIP"].includes(p.stage)} />
      </Card>

      <ProjectTabs initial={sp.tab ?? "overview"} counts={{ evidence: d.hits.length, contacts: d.contacts.length, quotes: d.quotes.length, engineering: d.eng.filter((e) => e.status !== "done" && e.status !== "cancelled").length, activity: d.activities.length }} draftReview={!!draft}>
        <TabsContent value="overview">
          <div className="grid gap-5 xl:grid-cols-[1fr_360px]">
            <div className="flex flex-col gap-5">
              <Card>
                <CardHeader title="Details" description="Edits rescore the project immediately." />
                <div className="p-4">
                  <OverviewForm
                    projectId={p.id}
                    readOnly={!can.edit(a)}
                    users={users.filter((u) => ["sales", "leadership", "admin"].includes(u.role))}
                    initial={{ name: p.name, city: p.city, state: p.state, bidDate: p.bidDate, ownerAgency: p.ownerAgency, estSqFt: p.estSqFt, estValueUsd: p.estValueUsd, assignedTo: p.assignedTo, specStatus: p.specStatus, description: p.description }}
                  />
                </div>
              </Card>
              <Card>
                <CardHeader title="Log a note" description="Tick “customer contact” when you spoke to the customer — it pauses quote follow-ups." />
                <div className="p-4"><NoteComposer projectId={p.id} /></div>
              </Card>
            </div>
            <div className="flex flex-col gap-5">
              <Card>
                <CardHeader title="Why it scored" description={q.criteriaVersion ? `Criteria v${q.criteriaVersion}` : undefined} />
                <ul className="divide-y divide-border">
                  {factors.map((f) => (
                    <li key={f.key} className="px-4 py-2.5">
                      <div className="flex items-center justify-between text-sm">
                        <span className="font-medium">{f.label}</span>
                        <span className="num">{Math.round(f.points)}<span className="text-muted">/{f.max}</span></span>
                      </div>
                      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-surface-sunk" aria-hidden>
                        <div className="h-full rounded-full bg-primary" style={{ width: `${Math.max(2, (f.points / f.max) * 100)}%` }} />
                      </div>
                      <p className="mt-1 text-xs text-muted">{f.detail}</p>
                    </li>
                  ))}
                  {factors.length === 0 && <li className="px-4 py-6 text-sm text-muted">Not scored yet.</li>}
                </ul>
              </Card>
              <Card>
                <CardHeader title="Qualification" />
                <div className="p-4 text-sm">
                  <p className={q.qualified ? "font-medium text-success" : "font-medium text-muted"}>{q.qualified ? "✓ Qualified" : "Not qualified"}</p>
                  <ul className="mt-2 list-disc pl-5 text-muted">{(q.reasons ?? []).map((r, i) => <li key={i}>{r}</li>)}</ul>
                </div>
              </Card>
              {eor && (
                <Card>
                  <CardHeader title="Engineer of record" />
                  <div className="p-4 text-sm">
                    <p className="font-medium">{eor.name}</p>
                    <p className="text-muted">{eor.org}</p>
                    {eor.email && <a className="text-link hover:underline" href={`mailto:${eor.email}`}>{eor.email}</a>}
                    {eor.phone && <p className="num text-muted">{eor.phone}</p>}
                  </div>
                </Card>
              )}
            </div>
          </div>
        </TabsContent>

        <TabsContent value="evidence">
          <div className="flex flex-col gap-5">
            {draft ? (
              <div id="review">
                <ExtractionReview
                  projectId={p.id}
                  extractionId={draft.e.id}
                  model={draft.e.model}
                  promptVersion={draft.e.promptVersion}
                  filename={draft.filename}
                  docUrl={docLinks[draft.e.documentId] ?? null}
                  output={draft.e.output as never}
                  readOnly={!can.edit(a)}
                />
              </div>
            ) : (
              d.extractions[0] && (
                <p className="rounded-md bg-surface-sunk px-3 py-2 text-sm text-muted">
                  Latest extraction ({d.extractions[0].filename}) was <strong className="text-fg">{d.extractions[0].e.status}</strong>
                  {d.extractions[0].e.reviewedAt ? ` on ${fmtDate(d.extractions[0].e.reviewedAt)}` : ""}. Accepted fields are now project facts.
                </p>
              )
            )}
            <EvidencePanel
              projectId={p.id}
              docs={d.docs.map((x) => ({ id: x.id, filename: x.filename, kind: x.kind, pages: x.pages, textStatus: x.textStatus, sizeBytes: x.sizeBytes, createdAt: x.createdAt.toISOString(), url: docLinks[x.id]! }))}
              hits={d.hits}
              canUpload={a.role !== "plant_viewer"}
            />
          </div>
        </TabsContent>

        <TabsContent value="contacts">
          <Card>
            <CardHeader title="Contacts" description="Engineer of record is captured from the plans when you accept it in review." />
            <table className="w-full text-sm">
              <thead className="bg-surface-sunk text-left text-xs text-muted"><tr><th className="px-4 py-2">Name</th><th className="px-4 py-2">Role</th><th className="px-4 py-2">Firm</th><th className="px-4 py-2">Email</th><th className="px-4 py-2">Phone</th></tr></thead>
              <tbody>
                {d.contacts.map((c) => (
                  <tr key={c.id} className="border-t border-border">
                    <td className="px-4 py-2 font-medium">{c.name}{c.title ? <span className="block text-xs font-normal text-muted">{c.title}</span> : null}</td>
                    <td className="px-4 py-2 uppercase text-xs">{c.relation}</td>
                    <td className="px-4 py-2">{c.org ?? "—"}</td>
                    <td className="px-4 py-2">{c.email ? <a className="text-link hover:underline" href={`mailto:${c.email}`}>{c.email}</a> : "—"}</td>
                    <td className="num px-4 py-2">{c.phone ?? "—"}</td>
                  </tr>
                ))}
                {d.contacts.length === 0 && <tr><td colSpan={5} className="px-4 py-8 text-center text-muted">No contacts yet.</td></tr>}
              </tbody>
            </table>
          </Card>
        </TabsContent>

        <TabsContent value="quotes">
          <QuotesPanel
            projectId={p.id}
            readOnly={!can.edit(a)}
            stage={p.stage}
            quotes={d.quotes.map((x) => ({ id: x.id, number: x.number, amountUsd: x.amountUsd, sqFt: x.sqFt, productType: x.productType, sentAt: x.sentAt?.toISOString() ?? null, sentBy: x.sentBy ? (um.byId.get(x.sentBy)?.name ?? null) : null }))}
            pos={d.pos.map((x) => ({ id: x.id, poNumber: x.poNumber, receivedAt: x.receivedAt.toISOString(), billTo: x.billTo as never, shipTo: x.shipTo as never }))}
            pds={pds ? { url: docLinks[pds.id]!, createdAt: pds.createdAt.toISOString(), filename: pds.filename } : null}
            followups={d.followups.map((f) => ({ id: f.id, reason: f.reason, status: f.status, dueAt: f.dueAt.toISOString(), summary: f.summary }))}
          />
        </TabsContent>

        <TabsContent value="engineering">
          <EngineeringPanel
            projectId={p.id}
            users={users.filter((u) => u.role === "engineering" || u.role === "admin")}
            requests={d.eng.map((r) => ({ id: r.id, type: r.type, status: r.status, due: r.due?.toISOString() ?? null, note: r.note, assignee: r.assignee ? (um.byId.get(r.assignee)?.name ?? null) : null, requestedBy: r.requestedBy ? (um.byId.get(r.requestedBy)?.name ?? null) : null, createdAt: r.createdAt.toISOString() }))}
          />
        </TabsContent>

        <TabsContent value="production">
          <ProductionPanel projectId={p.id} canEdit={can.production(a)} stage={p.stage} current={d.production ? { status: d.production.status, pct: d.production.pct, estComplete: d.production.estComplete, note: d.production.note, updatedAt: d.production.updatedAt.toISOString() } : null} />
        </TabsContent>

        <TabsContent value="activity">
          <Card className="p-5">
            {d.activities.length === 0 ? (
              <p className="text-sm text-muted">No activity yet.</p>
            ) : (
              <Timeline
                items={d.activities.map((x) => ({
                  id: x.id,
                  at: x.createdAt,
                  actor: x.actorId ? (um.byId.get(x.actorId)?.name ?? null) : "Groundwork",
                  title: x.kind === "stage" && x.toStage ? `${x.fromStage ? STAGE_LABEL[x.fromStage as Stage] : "—"} → ${STAGE_LABEL[x.toStage as Stage]}` : x.kind.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase()),
                  body: x.note,
                }))}
              />
            )}
          </Card>
        </TabsContent>
      </ProjectTabs>
    </>
  );
}

export const dynamic = "force-dynamic";

