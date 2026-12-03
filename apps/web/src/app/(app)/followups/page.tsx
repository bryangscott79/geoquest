import Link from "next/link";
import { MailCheck } from "lucide-react";
import { EmptyState, cn } from "@gw/ui";
import { requireActor, can } from "@/lib/session";
import { followupList, userMap } from "@/lib/queries";
import { PageHeader } from "@/components/page-header";
import { FollowupBoard, type FollowupItem } from "@/components/followups/board";

export const metadata = { title: "Follow-ups" };

export default async function FollowupsPage({ searchParams }: { searchParams: Promise<{ who?: string; status?: string }> }) {
  const a = await requireActor();
  const sp = await searchParams;
  const status = (["open", "snoozed", "sent", "dismissed"] as const).find((s) => s === sp.status) ?? "open";
  const mineOnly = sp.who !== "all";
  const [rows, um] = await Promise.all([followupList({ userId: mineOnly ? a.id! : undefined, status }), userMap()]);
  const items: FollowupItem[] = rows.map(({ f, projectName, projectNumber, stage }) => ({
    id: f.id, projectId: f.projectId, projectName, projectNumber, stage, target: f.target, reason: f.reason, summary: f.summary, dueAt: f.dueAt.toISOString(),
    channel: f.channel, toEmail: f.toEmail, subject: f.draftSubject, body: f.draftBody, model: f.draftModel, status: f.status,
    assignee: f.assignee ? (um.byId.get(f.assignee)?.name ?? null) : null, sentAt: f.sentAt?.toISOString() ?? null, snoozedUntil: f.snoozedUntil?.toISOString() ?? null,
  }));
  const link = (o: { who?: string; status?: string }) => {
    const u = new URLSearchParams();
    const who = o.who ?? (mineOnly ? undefined : "all");
    const st = o.status ?? status;
    if (who === "all") u.set("who", "all");
    if (st !== "open") u.set("status", st);
    return `/followups${u.size ? `?${u}` : ""}`;
  };
  return (
    <>
      <PageHeader
        title="Follow-ups"
        description="Quotes quiet for 14 or 28 days get an AI-drafted email in your voice. Nothing is sent until you click Send. Internal nudges go to whoever is blocking."
      />
      <div className="mb-4 flex flex-wrap items-center gap-4 text-sm">
        <div className="flex rounded-md border border-border-strong p-0.5">
          {[{ k: "mine", l: "Mine" }, { k: "all", l: "Everyone" }].map((t) => (
            <Link key={t.k} href={link({ who: t.k === "all" ? "all" : "mine" })} className={cn("rounded px-3 py-1", (t.k === "all") === !mineOnly ? "bg-primary text-primary-fg" : "text-muted hover:text-fg")}>{t.l}</Link>
          ))}
        </div>
        <nav className="flex gap-3" aria-label="Status">
          {(["open", "snoozed", "sent", "dismissed"] as const).map((s) => (
            <Link key={s} href={link({ status: s })} aria-current={s === status ? "page" : undefined} className={cn("capitalize", s === status ? "font-semibold text-fg underline underline-offset-4" : "text-muted hover:text-fg")}>{s}</Link>
          ))}
        </nav>
      </div>
      {items.length === 0 ? (
        <EmptyState icon={<MailCheck />} title={status === "open" ? "Nothing to follow up on" : `No ${status} follow-ups`}>The sweep runs hourly; quotes with no reply after 14 days show up here.</EmptyState>
      ) : (
        <FollowupBoard items={items} canSend={can.send(a)} />
      )}
    </>
  );
}
