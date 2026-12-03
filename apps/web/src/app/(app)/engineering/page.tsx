import Link from "next/link";
import { Ruler } from "lucide-react";
import { Card, CardHeader, StageBadge, Badge, EmptyState, fmtDate, fmtRelative } from "@gw/ui";
import { requireActor } from "@/lib/session";
import { engineeringQueue, recentlyDoneEngineering, userMap } from "@/lib/queries";
import { PageHeader } from "@/components/page-header";
import { EngRowActions } from "@/components/eng-row-actions";

export const metadata = { title: "Engineering queue" };
const TYPE: Record<string, string> = { takeoff: "Takeoff", drawings: "Shop drawings", info: "Info request", calc: "Calcs" };

export default async function EngineeringPage({ searchParams }: { searchParams: Promise<{ who?: string }> }) {
  const a = await requireActor();
  const sp = await searchParams;
  const [rows, done, um] = await Promise.all([engineeringQueue(), recentlyDoneEngineering(), userMap()]);
  const mine = sp.who === "me" || (sp.who == null && a.role === "engineering");
  const list = mine ? rows.filter((r) => r.r.assignee === a.id) : rows;
  const now = Date.now();
  return (
    <>
      <PageHeader
        title="Engineering queue"
        description="Takeoffs, shop drawings and info requests, ordered by due date. Mirrors the Salesforce engineering queue."
        actions={
          <div className="flex gap-3 text-sm">
            <Link href="/engineering?who=me" className={mine ? "font-semibold underline underline-offset-4" : "text-muted"}>Assigned to me</Link>
            <Link href="/engineering?who=all" className={!mine ? "font-semibold underline underline-offset-4" : "text-muted"}>Everyone</Link>
          </div>
        }
      />
      <div className="grid gap-5 xl:grid-cols-[1fr_340px]">
        <Card>
          {list.length === 0 ? (
            <div className="p-4"><EmptyState icon={<Ruler />} title="Queue is clear">Nothing open{mine ? " for you" : ""}.</EmptyState></div>
          ) : (
            <table className="w-full text-sm">
              <thead className="sticky top-14 bg-surface-sunk text-left text-xs text-muted">
                <tr><th className="px-4 py-2">Due</th><th className="px-4 py-2">Request</th><th className="px-4 py-2">Project</th><th className="px-4 py-2">Assignee</th><th className="px-4 py-2">Requested</th><th className="px-4 py-2" /></tr>
              </thead>
              <tbody>
                {list.map(({ r, projectName, stage, bidDate }) => {
                  const overdue = r.due && r.due.getTime() < now;
                  return (
                    <tr key={r.id} className="border-t border-border align-top">
                      <td className={`whitespace-nowrap px-4 py-3 ${overdue ? "font-semibold text-danger" : ""}`}>{r.due ? fmtDate(r.due) : "—"}{overdue && <span className="block text-xs font-normal">overdue</span>}</td>
                      <td className="px-4 py-3"><span className="font-medium">{TYPE[r.type]}</span> <Badge className={r.status === "in_progress" ? "bg-quoting text-quoting-fg" : "bg-chasing text-chasing-fg"}>{r.status.replace("_", " ")}</Badge>{r.note && <span className="mt-1 block text-xs text-muted">{r.note}</span>}</td>
                      <td className="px-4 py-3"><Link href={`/projects/${r.projectId}?tab=engineering`} className="font-medium hover:text-link hover:underline">{projectName}</Link><span className="mt-1 flex items-center gap-2 text-xs text-muted"><StageBadge stage={stage} /> bid {fmtDate(bidDate)}</span></td>
                      <td className="px-4 py-3">{r.assignee ? um.byId.get(r.assignee)?.name : "—"}</td>
                      <td className="px-4 py-3 text-xs text-muted">{r.requestedBy ? um.byId.get(r.requestedBy)?.name : "—"}<br />{fmtRelative(r.createdAt)}</td>
                      <td className="px-4 py-3"><EngRowActions id={r.id} status={r.status} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </Card>
        <Card>
          <CardHeader title="Recently completed" />
          <ul className="divide-y divide-border">
            {done.map(({ r, projectName }) => (
              <li key={r.id} className="px-4 py-2.5 text-sm"><span className="font-medium">{TYPE[r.type]}</span> · {projectName}<span className="block text-xs text-muted">done {fmtRelative(r.completedAt)}</span></li>
            ))}
            {done.length === 0 && <li className="px-4 py-6 text-sm text-muted">None yet.</li>}
          </ul>
        </Card>
      </div>
    </>
  );
}
