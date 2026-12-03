"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { FileText, Upload, ExternalLink, ScanSearch, Loader2, AlertTriangle } from "lucide-react";
import { Card, CardHeader, Button, EvidenceSnippet, Select, toast, fmtRelative, Badge, cn } from "@gw/ui";
import { uploadDocuments } from "@/app/actions";

type Doc = { id: string; filename: string; kind: string; pages: number | null; textStatus: string; sizeBytes: number | null; createdAt: string; url: string };
type Hit = { id: string; documentId: string; page: number; term: string; kind: string; snippet: string; weight: number };

const KIND_LABEL: Record<string, string> = { plans: "Plans", specs: "Specs", addendum: "Addendum", takeoff: "Takeoff", quote: "Quote", po: "PO", shop_drawing: "Shop drawing", pds: "Project Data Sheet", other: "Other" };

/** EvidenceViewer: documents + page-level keyword hits. "Open p.112" jumps to the PDF page. */
export function EvidencePanel({ projectId, docs, hits, canUpload }: { projectId: string; docs: Doc[]; hits: Hit[]; canUpload: boolean }) {
  const [docId, setDocId] = React.useState<string | "all">("all");
  const [kind, setKind] = React.useState<string>("all");
  const router = useRouter();
  const scanning = docs.some((d) => d.textStatus === "pending");
  React.useEffect(() => {
    if (!scanning) return;
    const t = setInterval(() => router.refresh(), 3000);
    return () => clearInterval(t);
  }, [scanning, router]);

  const filtered = hits.filter((h) => (docId === "all" || h.documentId === docId) && (kind === "all" || h.kind === kind));
  const byPage = new Map<string, { doc: Doc; page: number; hits: Hit[]; weight: number }>();
  for (const h of filtered) {
    const doc = docs.find((d) => d.id === h.documentId);
    if (!doc) continue;
    const k = `${h.documentId}:${h.page}`;
    const e = byPage.get(k) ?? { doc, page: h.page, hits: [], weight: 0 };
    e.hits.push(h);
    e.weight += h.weight;
    byPage.set(k, e);
  }
  const pages = [...byPage.values()].sort((a, b) => b.weight - a.weight);
  const terms = new Map<string, number>();
  for (const h of filtered) terms.set(h.term, (terms.get(h.term) ?? 0) + 1);

  return (
    <div className="grid gap-5 xl:grid-cols-[340px_1fr]">
      <div className="flex flex-col gap-5">
        <Card>
          <CardHeader title="Documents" description={`${docs.length} file${docs.length === 1 ? "" : "s"}`} />
          <ul className="divide-y divide-border">
            {docs.map((d) => (
              <li key={d.id} className={cn("flex items-start gap-3 px-4 py-3", docId === d.id && "bg-primary-soft")}>
                <FileText className="mt-0.5 size-4 shrink-0 text-muted" />
                <div className="min-w-0 flex-1">
                  <button type="button" className="block max-w-full truncate text-left text-sm font-medium hover:text-link" onClick={() => setDocId(docId === d.id ? "all" : d.id)} title="Filter evidence to this file">
                    {d.filename}
                  </button>
                  <p className="flex flex-wrap items-center gap-2 text-xs text-muted">
                    <Badge className="h-5">{KIND_LABEL[d.kind] ?? d.kind}</Badge>
                    {d.pages ? <span className="num">{d.pages} pp</span> : null}
                    {d.textStatus === "pending" && <span className="flex items-center gap-1"><Loader2 className="size-3 animate-spin" /> scanning</span>}
                    {d.textStatus === "failed" && <span className="flex items-center gap-1 text-danger"><AlertTriangle className="size-3" /> text failed</span>}
                    {d.textStatus === "ocr" && <span>OCR</span>}
                    <span>{fmtRelative(d.createdAt)}</span>
                  </p>
                </div>
                <a href={d.url} target="_blank" rel="noreferrer" className="text-muted hover:text-link" aria-label={`Open ${d.filename}`}><ExternalLink className="size-4" /></a>
              </li>
            ))}
            {docs.length === 0 && <li className="px-4 py-6 text-sm text-muted">No documents yet.</li>}
          </ul>
          {canUpload && <UploadForm projectId={projectId} />}
        </Card>
        {terms.size > 0 && (
          <Card>
            <CardHeader title="Keyword hits" description="Your weighted keyword list, counted page by page." />
            <ul className="flex flex-wrap gap-1.5 p-4">
              {[...terms.entries()].sort((a, b) => b[1] - a[1]).map(([t, n]) => (
                <li key={t}><Badge className="bg-primary-soft text-primary-soft-fg">{t} <span className="num ml-1 opacity-80">{n}</span></Badge></li>
              ))}
            </ul>
          </Card>
        )}
      </div>

      <Card>
        <CardHeader
          title={<span className="flex items-center gap-2"><ScanSearch className="size-4 text-muted" /> Evidence by page</span>}
          description="Pages ranked by hit density — these are the pages sent to AI extraction."
          actions={
            <Select aria-label="Hit kind" className="h-8 w-40 text-sm" value={kind} onChange={(e) => setKind(e.target.value)}>
              <option value="all">All hit kinds</option>
              <option value="include">Include</option>
              <option value="product">Product</option>
              <option value="competitor">Competitor</option>
              <option value="exclude">Exclude</option>
            </Select>
          }
        />
        <ol className="divide-y divide-border">
          {pages.slice(0, 40).map((pg) => (
            <li key={`${pg.doc.id}:${pg.page}`} className="px-4 py-3">
              <div className="mb-1 flex items-center justify-between gap-2">
                <p className="text-sm">
                  <span className="font-medium">Page {pg.page}</span> <span className="text-muted">· {pg.doc.filename}</span>
                </p>
                <a href={`${pg.doc.url}#page=${pg.page}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-link hover:underline" data-testid="open-page">
                  Open p.{pg.page} <ExternalLink className="size-3" />
                </a>
              </div>
              <div className="flex flex-col">
                {pg.hits.slice(0, 4).map((h) => (
                  <EvidenceSnippet key={h.id} page={h.page} snippet={h.snippet} term={h.term} className={h.kind === "competitor" ? "border-l-2 border-quoting-fg" : h.kind === "exclude" ? "border-l-2 border-border-strong opacity-70" : undefined} />
                ))}
                {pg.hits.length > 4 && <p className="px-2 text-xs text-muted">+{pg.hits.length - 4} more on this page</p>}
              </div>
            </li>
          ))}
          {pages.length === 0 && <li className="px-4 py-10 text-center text-sm text-muted">{scanning ? "Scanning… evidence will appear here." : "No keyword hits."}</li>}
        </ol>
      </Card>
    </div>
  );
}

function UploadForm({ projectId }: { projectId: string }) {
  const [pending, start] = React.useTransition();
  const router = useRouter();
  const ref = React.useRef<HTMLFormElement>(null);
  return (
    <form
      ref={ref}
      className="flex flex-col gap-2 border-t border-border p-4"
      action={(fd) =>
        start(async () => {
          const r = await uploadDocuments(projectId, fd);
          if (r.ok) {
            toast.success(r.message ?? "Uploaded");
            ref.current?.reset();
            router.refresh();
          } else toast.error(r.error);
        })
      }
    >
      <div className="flex gap-2">
        <Select name="kind" aria-label="Document kind" className="h-8 text-sm" defaultValue="">
          <option value="">Detect kind</option>
          {Object.entries(KIND_LABEL).filter(([k]) => k !== "pds").map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </Select>
        <Button type="submit" size="sm" loading={pending}><Upload /> Upload</Button>
      </div>
      <input name="files" type="file" multiple accept="application/pdf,.pdf" aria-label="Files" className="text-xs" required />
    </form>
  );
}
