"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { FileText, Plus, FileCheck2, RefreshCw, Receipt } from "lucide-react";
import { Card, CardHeader, Button, Field, Input, Select, Dialog, DialogTrigger, DialogContent, toast, fmtUsd, fmtDate, fmtNum, fmtRelative, Badge, EmptyState } from "@gw/ui";
import { PRODUCT_LABEL, PRODUCT_TYPES, type Stage } from "@gw/core";
import { addQuote, addPo, regeneratePds } from "@/app/actions";

type Q = { id: string; number: string; amountUsd: number | null; sqFt: number | null; productType: string | null; sentAt: string | null; sentBy: string | null };
type Addr = { name?: string; attn?: string; line1?: string; line2?: string; city?: string; state?: string; zip?: string; phone?: string } | null;
type P = { id: string; poNumber: string; receivedAt: string; billTo: Addr; shipTo: Addr };
type F = { id: string; reason: string; status: string; dueAt: string; summary: string };

export function QuotesPanel({ projectId, quotes, pos, pds, followups, readOnly, stage }: { projectId: string; quotes: Q[]; pos: P[]; pds: { url: string; createdAt: string; filename: string } | null; followups: F[]; readOnly: boolean; stage: Stage }) {
  const router = useRouter();
  const [pending, start] = React.useTransition();
  return (
    <div className="grid gap-5 xl:grid-cols-[1fr_380px]">
      <div className="flex flex-col gap-5">
        <Card>
          <CardHeader title="Quotes" description="Recording a quote moves the project to Quoted and queues the Salesforce write for approval." actions={!readOnly && <QuoteDialog projectId={projectId} />} />
          {quotes.length === 0 ? (
            <div className="p-4"><EmptyState icon={<FileText />} title="No quotes yet">Record the quote you sent so follow-ups start counting.</EmptyState></div>
          ) : (
            <table className="w-full text-sm">
              <thead className="bg-surface-sunk text-left text-xs text-muted"><tr><th className="px-4 py-2">Quote</th><th className="px-4 py-2 text-right">Amount</th><th className="px-4 py-2 text-right">Sq ft</th><th className="px-4 py-2">Product</th><th className="px-4 py-2">Sent</th><th className="px-4 py-2">By</th></tr></thead>
              <tbody>
                {quotes.map((q) => (
                  <tr key={q.id} className="border-t border-border">
                    <td className="num px-4 py-2 font-medium">{q.number}</td>
                    <td className="num px-4 py-2 text-right">{fmtUsd(q.amountUsd)}</td>
                    <td className="num px-4 py-2 text-right">{fmtNum(q.sqFt)}</td>
                    <td className="px-4 py-2">{q.productType ? (PRODUCT_LABEL[q.productType as keyof typeof PRODUCT_LABEL] ?? q.productType) : "—"}</td>
                    <td className="px-4 py-2">{fmtDate(q.sentAt)} <span className="text-xs text-muted">({fmtRelative(q.sentAt)})</span></td>
                    <td className="px-4 py-2">{q.sentBy ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
        <Card>
          <CardHeader title="Purchase orders" description="Recording a PO marks the project Won and auto-fills the Project Data Sheet — no re-keying." actions={!readOnly && quotes.length > 0 && <PoDialog projectId={projectId} />} />
          {pos.length === 0 ? (
            <p className="px-4 py-6 text-sm text-muted">{quotes.length ? "No PO yet." : "Record a quote first."}</p>
          ) : (
            <ul className="divide-y divide-border">
              {pos.map((p) => (
                <li key={p.id} className="grid gap-3 px-4 py-3 text-sm sm:grid-cols-3">
                  <div><p className="text-xs text-muted">PO</p><p className="num font-medium">{p.poNumber}</p><p className="text-xs text-muted">{fmtDate(p.receivedAt)}</p></div>
                  <AddrBlock label="Bill to" a={p.billTo} />
                  <AddrBlock label="Ship to" a={p.shipTo} />
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
      <div className="flex flex-col gap-5">
        <Card>
          <CardHeader title="Project Data Sheet" description="Filed to the project folder · 08 PDS" />
          <div className="p-4">
            {pds ? (
              <div className="flex flex-col gap-3">
                <a href={pds.url} target="_blank" rel="noreferrer" className="flex items-center gap-3 rounded-md border border-border p-3 hover:border-primary" data-testid="pds-link">
                  <FileCheck2 className="size-6 text-success" />
                  <span className="min-w-0"><span className="block truncate text-sm font-medium">{pds.filename}</span><span className="text-xs text-muted">Generated {fmtRelative(pds.createdAt)}</span></span>
                </a>
                {!readOnly && (
                  <Button size="sm" variant="ghost" loading={pending} onClick={() => start(async () => { const r = await regeneratePds(projectId); if (r.ok) { toast.success("Regenerated"); router.refresh(); } else toast.error(r.error); })}>
                    <RefreshCw /> Regenerate
                  </Button>
                )}
              </div>
            ) : (
              <p className="text-sm text-muted">Generated automatically when a PO is recorded{stage === "WON" ? "." : " (project must be won)."}</p>
            )}
          </div>
        </Card>
        <Card>
          <CardHeader title="Follow-ups" description="14 and 28 days after a quote with no reply." />
          <ul className="divide-y divide-border">
            {followups.map((f) => (
              <li key={f.id} className="px-4 py-2.5 text-sm">
                <div className="flex items-center justify-between gap-2"><span className="font-medium">{f.reason.replace(/_/g, " ")}</span><Badge>{f.status}</Badge></div>
                <p className="text-xs text-muted">{f.summary} · due {fmtDate(f.dueAt)}</p>
              </li>
            ))}
            {followups.length === 0 && <li className="px-4 py-6 text-sm text-muted">None.</li>}
          </ul>
        </Card>
      </div>
    </div>
  );
}

function AddrBlock({ label, a }: { label: string; a: Addr }) {
  return (
    <div>
      <p className="text-xs text-muted">{label}</p>
      {a ? (
        <p className="leading-snug">{[a.name, a.attn && `Attn: ${a.attn}`, a.line1, a.line2, [a.city, a.state, a.zip].filter(Boolean).join(", "), a.phone].filter(Boolean).map((l, i) => <span key={i} className="block">{l}</span>)}</p>
      ) : "—"}
    </div>
  );
}

function QuoteDialog({ projectId }: { projectId: string }) {
  const [open, setOpen] = React.useState(false);
  const [pending, start] = React.useTransition();
  const router = useRouter();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button size="sm" variant="primary" data-testid="add-quote"><Plus /> Record quote</Button></DialogTrigger>
      <DialogContent title="Record a quote" description="Use the number from the quote you sent (Salesforce CPQ or PDF).">
        <form
          className="grid gap-4 sm:grid-cols-2"
          action={(fd) =>
            start(async () => {
              const r = await addQuote(projectId, {
                number: String(fd.get("number")),
                amountUsd: fd.get("amount") ? Number(String(fd.get("amount")).replace(/[^\d.]/g, "")) : null,
                sqFt: fd.get("sqft") ? Number(String(fd.get("sqft")).replace(/[^\d]/g, "")) : null,
                productType: String(fd.get("product") || "") || null,
                sentAt: String(fd.get("sentAt") || "") || undefined,
              });
              if (r.ok) { toast.success(r.message ?? "Recorded"); setOpen(false); router.refresh(); } else toast.error(r.error);
            })
          }
        >
          <Field label="Quote number" htmlFor="q-num"><Input id="q-num" name="number" required placeholder="Q-2026-0142" /></Field>
          <Field label="Sent on" htmlFor="q-sent"><Input id="q-sent" name="sentAt" type="date" defaultValue={new Date().toISOString().slice(0, 10)} /></Field>
          <Field label="Amount (USD)" htmlFor="q-amt"><Input id="q-amt" name="amount" inputMode="decimal" className="num" required /></Field>
          <Field label="Area (sq ft)" htmlFor="q-sqft"><Input id="q-sqft" name="sqft" inputMode="numeric" className="num" /></Field>
          <Field label="Product" htmlFor="q-prod" className="sm:col-span-2">
            <Select id="q-prod" name="product" defaultValue="fabric_formed_concrete">{PRODUCT_TYPES.map((p) => <option key={p} value={p}>{PRODUCT_LABEL[p]}</option>)}</Select>
          </Field>
          <div className="flex justify-end gap-2 sm:col-span-2"><Button type="submit" variant="primary" loading={pending} data-testid="save-quote">Record quote</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function PoDialog({ projectId }: { projectId: string }) {
  const [open, setOpen] = React.useState(false);
  const [pending, start] = React.useTransition();
  const router = useRouter();
  const a = (fd: FormData, p: string) => ({ name: str(fd, `${p}name`), attn: str(fd, `${p}attn`), line1: str(fd, `${p}line1`), city: str(fd, `${p}city`), state: str(fd, `${p}state`), zip: str(fd, `${p}zip`), phone: str(fd, `${p}phone`) });
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button size="sm" variant="primary"><Receipt /> Record PO</Button></DialogTrigger>
      <DialogContent title="Record purchase order" description="This marks the project Won and generates the Project Data Sheet." className="w-[min(760px,calc(100vw-32px))]">
        <form
          className="flex flex-col gap-4"
          action={(fd) =>
            start(async () => {
              const r = await addPo(projectId, { poNumber: String(fd.get("po")), billTo: a(fd, "b_"), shipTo: a(fd, "s_") });
              if (r.ok) { toast.success(r.message ?? "Recorded"); setOpen(false); router.refresh(); } else toast.error(r.error);
            })
          }
        >
          <Field label="PO number" htmlFor="po-n"><Input id="po-n" name="po" required className="num max-w-xs" /></Field>
          <div className="grid gap-5 sm:grid-cols-2">
            {[["b_", "Bill to"], ["s_", "Ship to (jobsite)"]].map(([p, l]) => (
              <fieldset key={p} className="flex flex-col gap-2">
                <legend className="mb-1 text-sm font-semibold">{l}</legend>
                <Input name={`${p}name`} placeholder="Company" aria-label={`${l} company`} />
                <Input name={`${p}attn`} placeholder="Attention" aria-label={`${l} attention`} />
                <Input name={`${p}line1`} placeholder="Address" aria-label={`${l} address`} />
                <div className="grid grid-cols-[1fr_64px_88px] gap-2">
                  <Input name={`${p}city`} placeholder="City" aria-label={`${l} city`} />
                  <Input name={`${p}state`} placeholder="ST" maxLength={2} aria-label={`${l} state`} />
                  <Input name={`${p}zip`} placeholder="ZIP" aria-label={`${l} zip`} />
                </div>
                <Input name={`${p}phone`} placeholder="Phone" aria-label={`${l} phone`} />
              </fieldset>
            ))}
          </div>
          <div className="flex justify-end"><Button type="submit" variant="primary" loading={pending}>Record PO & generate PDS</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
const str = (fd: FormData, k: string) => (String(fd.get(k) ?? "").trim() || undefined);
