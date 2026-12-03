"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Send, RefreshCw, AlarmClock, X, Save, Sparkles, Users, Mail } from "lucide-react";
import { Card, Button, Input, Textarea, Field, StageBadge, Badge, DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, toast, fmtDate, fmtRelative, cn, ChannelIcon } from "@gw/ui";
import type { Stage } from "@gw/core";
import { followupRegenerate, followupSave, followupSend, followupSnooze, followupDismiss } from "@/app/actions";

export interface FollowupItem {
  id: string; projectId: string; projectName: string; projectNumber: string; stage: Stage; target: string; reason: string; summary: string; dueAt: string;
  channel: string; toEmail: string | null; subject: string | null; body: string | null; model: string | null; status: string; assignee: string | null; sentAt: string | null; snoozedUntil: string | null;
}

const REASON: Record<string, string> = { quote_14: "Quote · day 14", quote_28: "Quote · day 28", stage_sla: "Stage SLA", waiting_on_you: "Waiting on you", pre_bid: "Pre-bid" };

export function FollowupBoard({ items, canSend }: { items: FollowupItem[]; canSend: boolean }) {
  const [sel, setSel] = React.useState(items[0]?.id ?? null);
  React.useEffect(() => { if (!items.some((i) => i.id === sel)) setSel(items[0]?.id ?? null); }, [items, sel]);
  const cur = items.find((i) => i.id === sel) ?? null;
  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(280px,380px)_1fr]">
      <ul className="flex flex-col gap-2" aria-label="Follow-up list">
        {items.map((i) => {
          const overdue = new Date(i.dueAt) < new Date() && i.status === "open";
          return (
            <li key={i.id}>
              <button type="button" onClick={() => setSel(i.id)} aria-pressed={i.id === sel} className={cn("w-full rounded-lg border bg-surface p-3 text-left shadow-1 transition-colors", i.id === sel ? "border-primary ring-1 ring-primary" : "border-border hover:border-border-strong")} data-testid="followup-item">
                <div className="flex items-center gap-2">
                  {i.target === "customer" ? <Mail className="size-4 text-primary" aria-label="Customer email" /> : <Users className="size-4 text-muted" aria-label="Internal nudge" />}
                  <span className="truncate font-medium">{i.projectName}</span>
                </div>
                <p className="mt-1 line-clamp-2 text-xs text-muted">{i.summary}</p>
                <div className="mt-2 flex items-center gap-2 text-xs">
                  <Badge className={i.target === "customer" ? "bg-primary-soft text-primary-soft-fg" : undefined}>{REASON[i.reason] ?? i.reason}</Badge>
                  <span className={overdue ? "font-medium text-danger" : "text-muted"}>{overdue ? "Due " : ""}{fmtRelative(i.dueAt)}</span>
                  {i.assignee && <span className="ml-auto text-muted">{i.assignee}</span>}
                </div>
              </button>
            </li>
          );
        })}
      </ul>
      {cur && <Composer key={cur.id + (cur.body ?? "")} f={cur} canSend={canSend} />}
    </div>
  );
}

/** FollowUpComposer: Send · Edit · Regenerate · Snooze · Dismiss. Send requires a human click. */
function Composer({ f, canSend }: { f: FollowupItem; canSend: boolean }) {
  const router = useRouter();
  const [to, setTo] = React.useState(f.toEmail ?? "");
  const [subject, setSubject] = React.useState(f.subject ?? "");
  const [body, setBody] = React.useState(f.body ?? "");
  const [busy, setBusy] = React.useState<string | null>(null);
  const dirty = to !== (f.toEmail ?? "") || subject !== (f.subject ?? "") || body !== (f.body ?? "");
  const act = async (k: string, fn: () => Promise<{ ok: boolean; error?: string; message?: string }>) => {
    setBusy(k);
    const r = await fn();
    setBusy(null);
    if (r.ok) { toast.success(r.message ?? "Done"); router.refresh(); } else toast.error(r.error ?? "Failed");
  };
  const isCustomer = f.target === "customer";
  const readOnly = f.status !== "open";

  return (
    <Card className="flex flex-col">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border px-5 py-4">
        <div>
          <Link href={`/projects/${f.projectId}?tab=quotes`} className="text-md font-semibold hover:text-link hover:underline">{f.projectName}</Link>
          <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted"><span className="num">{f.projectNumber}</span><StageBadge stage={f.stage} /><span>{REASON[f.reason]}</span><span>due {fmtDate(f.dueAt)}</span></p>
        </div>
        {f.model && (
          <span className="inline-flex items-center gap-1 rounded-pill bg-surface-sunk px-2 py-1 text-xs text-muted" title="Model that drafted this email">
            <Sparkles className="size-3.5" /> Drafted by <span className="num">{f.model}</span>
          </span>
        )}
      </div>
      <div className="flex flex-col gap-4 px-5 py-4">
        <p className="rounded-md bg-surface-sunk px-3 py-2 text-sm">{f.summary}</p>
        {isCustomer ? (
          <>
            <Field label="To" htmlFor="fu-to" hint={!to ? "No customer email on file — add a GC or EOR contact, or type one." : undefined}>
              <Input id="fu-to" type="email" value={to} onChange={(e) => setTo(e.target.value)} disabled={readOnly} />
            </Field>
            <Field label="Subject" htmlFor="fu-sub"><Input id="fu-sub" value={subject} onChange={(e) => setSubject(e.target.value)} disabled={readOnly} /></Field>
            <Field label="Message" htmlFor="fu-body"><Textarea id="fu-body" value={body} onChange={(e) => setBody(e.target.value)} rows={12} className="font-sans leading-relaxed" disabled={readOnly} /></Field>
          </>
        ) : (
          <p className="flex items-center gap-2 text-sm text-muted"><ChannelIcon channel={f.channel} /> Internal nudge — {f.channel === "teams" ? "posted to Teams" : "emailed"} to {f.assignee ?? "the owner"} by the sweep. Dismiss when it's handled.</p>
        )}
        {f.status === "sent" && <p className="text-sm text-success">Sent {fmtRelative(f.sentAt)}.</p>}
        {f.status === "snoozed" && <p className="text-sm text-muted">Snoozed until {fmtDate(f.snoozedUntil)}.</p>}
      </div>
      {!readOnly && (
        <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-border px-5 py-3">
          {isCustomer && (
            <>
              <Button variant="primary" disabled={!canSend || !to || !subject || !body} loading={busy === "send"} onClick={() => act("send", () => followupSend(f.id, { to, subject, body }))} data-testid="send-followup">
                <Send /> Send
              </Button>
              <Button variant="secondary" disabled={!dirty} loading={busy === "save"} onClick={() => act("save", () => followupSave(f.id, { toEmail: to, subject, body }))}><Save /> Save edits</Button>
              <Button variant="ghost" loading={busy === "regen"} onClick={() => act("regen", () => followupRegenerate(f.id))}><RefreshCw /> Regenerate</Button>
            </>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger asChild><Button variant="ghost" loading={busy === "snooze"}><AlarmClock /> Snooze</Button></DropdownMenuTrigger>
            <DropdownMenuContent>
              {[2, 7, 14].map((d) => <DropdownMenuItem key={d} onSelect={() => act("snooze", () => followupSnooze(f.id, d))}>{d} days</DropdownMenuItem>)}
            </DropdownMenuContent>
          </DropdownMenu>
          <Button variant="ghost" className="ml-auto" loading={busy === "dismiss"} onClick={() => act("dismiss", () => followupDismiss(f.id))}><X /> Dismiss</Button>
        </div>
      )}
    </Card>
  );
}
