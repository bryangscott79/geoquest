"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { Button, toast } from "@gw/ui";
import { setEngStatus } from "@/app/actions";

export function EngRowActions({ id, status }: { id: string; status: string }) {
  const [pending, start] = React.useTransition();
  const router = useRouter();
  const go = (s: "in_progress" | "done") => start(async () => { const r = await setEngStatus(id, s); if (r.ok) { toast.success(s === "done" ? "Marked done" : "Started"); router.refresh(); } else toast.error(r.error); });
  return (
    <div className="flex justify-end gap-1">
      {status === "open" && <Button size="sm" variant="ghost" disabled={pending} onClick={() => go("in_progress")}>Start</Button>}
      <Button size="sm" variant="secondary" loading={pending} onClick={() => go("done")}>Done</Button>
    </div>
  );
}
