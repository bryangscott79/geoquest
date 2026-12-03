"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { Lock, ArrowRight } from "lucide-react";
import { StageStepper, Button, Tooltip, Dialog, DialogContent, Textarea, toast, Field } from "@gw/ui";
import type { Stage } from "@gw/core";
import { moveStage } from "@/app/actions";

type Opt = { to: Stage; label: string; ok: boolean; reason: string | null };

export function StageControl({ projectId, stage, options, readOnly }: { projectId: string; stage: Stage; options: Opt[]; readOnly?: boolean }) {
  const router = useRouter();
  const [pending, start] = React.useTransition();
  const [confirm, setConfirm] = React.useState<Opt | null>(null);
  const [note, setNote] = React.useState("");
  const go = (o: Opt, n?: string) =>
    start(async () => {
      const r = await moveStage(projectId, o.to, n);
      if (r.ok) {
        toast.success(`Moved to ${o.label}`);
        setConfirm(null);
        setNote("");
        router.refresh();
      } else toast.error(r.error);
    });
  const needsNote = (s: Stage) => s === "LOST" || s === "DISMISSED";

  return (
    <div className="flex flex-col gap-3">
      <StageStepper stage={stage} allowed={readOnly ? [] : options.filter((o) => o.ok).map((o) => o.to)} onSelect={(s) => { const o = options.find((x) => x.to === s); if (o) needsNote(s) ? setConfirm(o) : go(o); }} />
      {!readOnly && options.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
          <span className="text-xs font-medium uppercase tracking-wide text-muted">Next</span>
          {options.map((o) =>
            o.ok ? (
              <Button key={o.to} size="sm" variant={needsNote(o.to) ? "ghost" : "secondary"} loading={pending && confirm?.to === o.to} onClick={() => (needsNote(o.to) ? setConfirm(o) : go(o))} data-testid={`stage-${o.to}`}>
                {!needsNote(o.to) && <ArrowRight />} {o.label}
              </Button>
            ) : (
              <Tooltip key={o.to} content={o.reason}>
                <span>
                  <Button size="sm" variant="ghost" disabled aria-label={`${o.label} — locked: ${o.reason}`}>
                    <Lock /> {o.label}
                  </Button>
                </span>
              </Tooltip>
            ),
          )}
          {options.some((o) => !o.ok) && <span className="text-xs text-muted">Locked steps show what's missing on hover.</span>}
        </div>
      )}
      <Dialog open={!!confirm} onOpenChange={(o) => !o && setConfirm(null)}>
        {confirm && (
          <DialogContent
            title={`Mark as ${confirm.label}?`}
            description="Add a short reason — it helps tune scoring later."
            footer={
              <>
                <Button variant="ghost" onClick={() => setConfirm(null)}>Cancel</Button>
                <Button variant="danger" loading={pending} onClick={() => go(confirm, note)}>Mark {confirm.label}</Button>
              </>
            }
          >
            <Field label="Reason" htmlFor="stage-note"><Textarea id="stage-note" value={note} onChange={(e) => setNote(e.target.value)} rows={3} /></Field>
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}
