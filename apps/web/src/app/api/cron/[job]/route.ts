import { NextResponse } from "next/server";
import { HANDLERS, JOBS, type JobName } from "@gw/services";

export const maxDuration = 300;
export const dynamic = "force-dynamic";

const MAP: Record<string, JobName> = {
  ingest: JOBS.ingestPoll,
  sweep: JOBS.followupSweep,
  digest: JOBS.digest,
  sfpull: JOBS.sfPull,
};

/** Vercel Cron entry point (the pg-boss worker does this on Docker hosts). Auth: Bearer CRON_SECRET. */
export async function GET(req: Request, { params }: { params: Promise<{ job: string }> }) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const name = MAP[(await params).job];
  if (!name) return NextResponse.json({ error: "unknown job" }, { status: 404 });
  const started = Date.now();
  const result = await HANDLERS[name]({});
  return NextResponse.json({ ok: true, job: name, ms: Date.now() - started, result });
}
